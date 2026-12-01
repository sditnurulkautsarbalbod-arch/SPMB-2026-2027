// POST /api/daftar — simpan pendaftaran ke Neon DULU, lalu teruskan
// payload yang sama ke GAS. Bila terusan gagal, baris tetap 'pending'/
// 'gagal' di Neon dan bisa diteruskan ulang via /api/sync-pending —
// pendaftaran tidak pernah hilang.
import { getSql, ensureTablesOnce, resetTablesReady, insertPendaftar } from './lib/db.js';
import { s3Siap, decodeGambar, uploadGambar, hapusGambar } from './lib/s3.js';
import { teruskanKeGas, ambilLinkDariGas } from './lib/gas.js';
import { payloadKeBaris } from './lib/map.js';
import { keTanggal } from './gelombang.js';
import { TEKS_DEFAULT, terapkanTemplateJadwal, bacaTeksJadwal } from './lib/teks.js';

// Tanggal hari ini di WITA (server jalan di UTC).
export function tanggalHariIniWita() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Format YYYY-MM-DD ke Indonesia, cth. '2027-02-15' -> '15 Februari 2027'.
const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export function formatTanggalID(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
}

// Status kunci pendaftaran mengikuti jadwal gelombang — pesan SAMA dengan
// pesan otomatis di frontend. Teksnya bisa diubah admin (tab Notifikasi);
// bila tidak ada simpanan, pakai teks bawaan. Daftar kosong = terbuka.
export function statusJadwalGelombang(waves, hariIni, templateBuka = TEKS_DEFAULT.jadwal_buka, teksTutup = TEKS_DEFAULT.jadwal_tutup) {
  const daftar = Array.isArray(waves) ? waves : [];
  if (daftar.length === 0) return { terbuka: true, pesan: '' };
  for (const w of daftar) {
    const mulaiOk = !w.tanggalMulai || hariIni >= w.tanggalMulai;
    const akhirOk = !w.tanggalAkhir || hariIni <= w.tanggalAkhir;
    if (mulaiOk && akhirOk) return { terbuka: true, pesan: '' };
  }
  const berikutnya = daftar
    .filter((w) => w.tanggalMulai && w.tanggalMulai > hariIni)
    .sort((a, b) => (a.tanggalMulai < b.tanggalMulai ? -1 : 1))[0];
  if (berikutnya) {
    return { terbuka: false, pesan: terapkanTemplateJadwal(templateBuka, berikutnya.nama, formatTanggalID(berikutnya.tanggalMulai)) };
  }
  return { terbuka: false, pesan: teksTutup };
}

const FILE_FIELDS = ['fileFoto', 'fileKK', 'fileAkta', 'fileTransfer'];
const S3_COL = { fileFoto: 's3_foto', fileKK: 's3_kk', fileAkta: 's3_akta', fileTransfer: 's3_transfer' };

export default async (req, res) => {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method tidak diizinkan.' });
    }
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);

    const body = req.body || {};
    const id = String(body.id || '').trim();
    const nama = String(body.namaLengkap || '').trim();
    if (!id) return res.status(400).json({ error: 'ID pendaftaran wajib diisi.' });
    if (!nama || nama.length > 200) {
      return res.status(400).json({ error: 'Nama lengkap wajib diisi (maks 200 karakter).' });
    }
    if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
      return res.status(400).json({ error: 'Format email tidak valid.' });
    }

    // Penjaga duplikat NIK — SEBELUM kunci gelombang, supaya orang tua
    // yang sudah mendaftar mendapat pesan yang berguna (bukan pesan
    // "pendaftaran ditutup") dan supaya penjaga ini bisa diuji saat form
    // terkunci. NIK kosong dilewati (validasi wajib-isi ada di form).
    const nik = String(body.nik || '').trim();
    if (nik) {
      const duplikat = await sql`SELECT id, nama_lengkap FROM pendaftar WHERE nik = ${nik} LIMIT 1`;
      if (duplikat.length) {
        return res.status(400).json({ error: 'NIK sudah terdaftar. Jika ingin edit bagian tertentu atau ingin hapus untuk mengisi ulang formulir, hubungi admin.' });
      }
    }

    // Kunci mengikuti jadwal gelombang (WITA): di luar semua periode,
    // tolak sebelum gambar diunggah. Daftar kosong = terbuka. Pesan
    // memakai teks yang diatur admin (bila ada), sama seperti di form.
    const rowsGelombang = await sql`SELECT nama, tanggal_mulai, tanggal_akhir FROM gelombang ORDER BY tanggal_mulai ASC NULLS FIRST, nama ASC`;
    const teksJadwal = await bacaTeksJadwal(sql);
    const jadwal = statusJadwalGelombang(
      rowsGelombang.map((r) => ({ nama: r.nama, tanggalMulai: keTanggal(r.tanggal_mulai), tanggalAkhir: keTanggal(r.tanggal_akhir) })),
      tanggalHariIniWita(),
      teksJadwal.buka,
      teksJadwal.tutup
    );
    if (!jadwal.terbuka) return res.status(400).json({ error: jadwal.pesan });

    const files = body.files || {};
    for (const f of FILE_FIELDS) {
      if (!files[f]) return res.status(400).json({ error: 'File ' + f + ' wajib diunggah.' });
    }
    let gambarSiap;
    try {
      gambarSiap = FILE_FIELDS.map((f) => ({ field: f, ...decodeGambar(files[f]) }));
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (!s3Siap()) {
      return res.status(500).json({ error: 'Penyimpanan gambar belum diatur.' });
    }

    // 1. Unggah ke Storage dulu; bila gagal, belum ada baris yang tertulis.
    const keys = {};
    try {
      for (const g of gambarSiap) keys[g.field] = await uploadGambar(g.buf, g.mime, g.ext);
    } catch (e) {
      console.error(e);
      await hapusGambar(Object.values(keys));
      return res.status(500).json({ error: 'Gagal mengunggah gambar.' });
    }

    // 2. Simpan ke Neon (pending).
    const baris = payloadKeBaris(body);
    baris.id = id;
    for (const f of FILE_FIELDS) baris[S3_COL[f]] = keys[f];
    try {
      await insertPendaftar(sql, baris);
    } catch (e) {
      await hapusGambar(Object.values(keys));
      // Kirim ganda (id sama): pendaftaran sudah tersimpan — kembalikan
      // status yang sudah ada, jangan 500.
      if (e && e.code === '23505') {
        const ada = await sql`SELECT sync_status, sync_error FROM pendaftar WHERE id = ${id}`;
        if (ada.length) {
          return res.status(201).json({
            result: 'success', id,
            sync_status: ada[0].sync_status,
            sync_error: ada[0].sync_error,
            duplicate: true,
          });
        }
      }
      throw e;
    }

    // 3. Teruskan payload YANG SAMA ke GAS.
    let syncStatus = 'terkirim';
    let syncError = '';
    try {
      await teruskanKeGas(body);
      const links = await ambilLinkDariGas(id);
      if (links) {
        const buruk = Object.values(links).filter((l) => String(l).startsWith('Error Upload'));
        if (buruk.length) {
          syncError = 'Sebagian berkas gagal diunggah GAS ke Drive; periksa link dokumen.';
        }
        await sql`UPDATE pendaftar SET link_foto = ${links.linkFoto}, link_kk = ${links.linkKK}, link_akta = ${links.linkAkta}, link_transfer = ${links.linkTransfer}, sync_status = 'terkirim', sync_error = ${syncError} WHERE id = ${id}`;
      } else {
        syncError = 'Baris sudah di Sheet, link Drive belum terbaca; dilengkapi sync-pending.';
        await sql`UPDATE pendaftar SET sync_status = 'terkirim', sync_error = ${syncError} WHERE id = ${id}`;
      }
    } catch (e) {
      syncStatus = 'gagal';
      syncError = (e && e.message) || 'Gagal meneruskan ke GAS.';
      await sql`UPDATE pendaftar SET sync_status = 'gagal', sync_error = ${syncError} WHERE id = ${id}`;
    }
    return res.status(201).json({ result: 'success', id, sync_status: syncStatus, sync_error: syncError });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
