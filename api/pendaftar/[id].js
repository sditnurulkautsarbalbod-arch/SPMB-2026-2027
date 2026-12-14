// DELETE /api/pendaftar/[id] — hapus satu pendaftar dari Neon, Storage,
// lalu Sheet + Drive via GAS (aksi 'hapus').
//
// Hanya untuk admin: wajib membawa header x-admin-password berisi kata
// sandi login, diperiksa SERVER-SIDE seperti Hapus Semua. Tanpa kata
// sandi yang benar: 401, tidak ada baris yang disentuh.
//
// Urutan: baca baris dulu (butuh kunci S3 + tautan Drive), hapus Neon,
// hapus Storage (best-effort), lalu GAS. Neon + Storage TIDAK menunggu
// GAS: bila GAS gagal (mis. belum diperbarui ke versi yang punya aksi
// hapus), baris sudah hilang dari dashboard dan respons menandai
// gas:'gagal' beserta pesannya — Sheet/Drive bisa dibersihkan susulan
// setelah GAS diperbarui.
//
// JANGAN panggil GAS hapus membabi buta: GAS lama (tanpa aksi hapus)
// akan jatuh ke cabang simpan pendaftaran — bila id belum ada di Sheet,
// ia malah menulis baris sampah. Karena itu cek dulu lewat doGet
// (ambilLinkDariGas): bila baris tidak ada di Sheet, lewati GAS.
import { getSql, ensureTablesOnce, resetTablesReady } from '../lib/db.js';
import { hapusGambar } from '../lib/s3.js';
import { ambilLinkDariGas, hapusDariGas } from '../lib/gas.js';

export default async (req, res) => {
  try {
    if (req.method !== 'DELETE') {
      return res.status(405).json({ error: 'Method tidak diizinkan.' });
    }
    const adminPassword = process.env.VITE_ADMIN_PASSWORD || '';
    if (!adminPassword || req.headers['x-admin-password'] !== adminPassword) {
      return res.status(401).json({ error: 'Password login salah.' });
    }
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);
    const id = String((req.query && req.query.id) || '').trim();
    if (!id) return res.status(400).json({ error: 'ID pendaftar wajib diisi.' });

    const rows = await sql`SELECT * FROM pendaftar WHERE id = ${id}`;
    if (!rows.length) return res.status(404).json({ error: 'Pendaftar tidak ditemukan.' });
    const row = rows[0];

    await sql`DELETE FROM pendaftar WHERE id = ${id}`;
    await hapusGambar([row.s3_foto, row.s3_kk, row.s3_akta, row.s3_transfer]);

    // Sheet + Drive: hanya bila barisnya memang ada di Sheet.
    let gas = 'tidak-ada-baris';
    let gasError = '';
    let sheetRow = 0;
    let fileDihapus = 0;
    let buktiDihapus = 0;
    try {
      const diSheet = await ambilLinkDariGas(id);
      if (diSheet) {
        const hasil = await hapusDariGas(id, {
          linkFoto: row.link_foto,
          linkKK: row.link_kk,
          linkAkta: row.link_akta,
          linkTransfer: row.link_transfer,
        }, row.nama_lengkap, row.created_at);
        gas = 'ok';
        sheetRow = hasil.row || 0;
        fileDihapus = hasil.fileDihapus || 0;
        buktiDihapus = hasil.buktiDihapus || 0;
      }
    } catch (e) {
      gas = 'gagal';
      gasError = (e && e.message) || 'Gagal menghapus dari Sheet/Drive.';
    }
    return res.status(200).json({
      result: 'success',
      id,
      nama: row.nama_lengkap,
      gas,
      gas_error: gasError,
      sheetRow,
      fileDihapus,
      buktiDihapus,
    });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
