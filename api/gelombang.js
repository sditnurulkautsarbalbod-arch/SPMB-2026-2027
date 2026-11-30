// GET/POST /api/gelombang — daftar periode gelombang di Neon.
// POST mengganti SELURUH daftar sekaligus (hapus lalu insert ulang dalam
// satu transaksi) + validasi: nama tidak kosong, tanggal valid,
// mulai <= akhir, periode tidak tumpang tindih.
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { tanggalValid } from './notifikasi.js';

// Periode [mulai, akhir] tumpang tindih bila max(mulai) <= min(akhir);
// NULL = tak berbatas (-inf / +inf). Cek pasangan berurutan saja.
export function periodeTumpangTindih(waves) {
  const urut = [...waves].sort((a, b) =>
    (a.tanggalMulai || '') < (b.tanggalMulai || '') ? -1 : 1);
  for (let i = 1; i < urut.length; i++) {
    const prev = urut[i - 1], cur = urut[i];
    if (!prev.tanggalAkhir || !cur.tanggalMulai || prev.tanggalAkhir >= cur.tanggalMulai) return true;
  }
  return false;
}

// Kembalikan pesan error, atau null bila daftar valid.
export function validasiGelombang(waves) {
  if (!Array.isArray(waves)) return 'Daftar gelombang tidak valid.';
  for (const w of waves) {
    if (!w || typeof w.nama !== 'string' || !w.nama.trim()) {
      return 'Nama gelombang tidak boleh kosong.';
    }
    for (const k of ['tanggalMulai', 'tanggalAkhir']) {
      const v = w[k];
      if (v !== null && v !== undefined && v !== '' && !tanggalValid(v)) {
        return `Tanggal ${k} tidak valid (format YYYY-MM-DD).`;
      }
    }
    const mulai = w.tanggalMulai || null, akhir = w.tanggalAkhir || null;
    if (mulai && akhir && mulai > akhir) {
      return `Gelombang "${w.nama.trim()}": tanggal mulai melewati tanggal akhir.`;
    }
  }
  if (periodeTumpangTindih(waves.map((w) => ({
    tanggalMulai: w.tanggalMulai || null,
    tanggalAkhir: w.tanggalAkhir || null,
  })))) return 'Periode gelombang tumpang tindih.';
  return null;
}

// Driver Neon mengembalikan kolom DATE sebagai objek Date — formatkan
// ke YYYY-MM-DD (String(date).slice(0,10) salah: "Sat Feb 07").
export function keTanggal(v) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

const keJson = (r) => ({
  id: r.id,
  nama: r.nama,
  tanggalMulai: keTanggal(r.tanggal_mulai),
  tanggalAkhir: keTanggal(r.tanggal_akhir),
});

export default async (req, res) => {
  try {
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);

    if (req.method === 'GET') {
      const rows = await sql`SELECT id, nama, tanggal_mulai, tanggal_akhir FROM gelombang ORDER BY tanggal_mulai ASC NULLS FIRST, nama ASC`;
      return res.status(200).json({ result: 'success', gelombang: rows.map(keJson) });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const salah = validasiGelombang(body.gelombang);
      if (salah) return res.status(400).json({ error: salah });
      const bersih = body.gelombang.map((w) => ({
        nama: w.nama.trim(),
        tanggalMulai: w.tanggalMulai || null,
        tanggalAkhir: w.tanggalAkhir || null,
      }));
      await sql.transaction((txn) => [
        txn`DELETE FROM gelombang`,
        ...bersih.map((w) =>
          txn`INSERT INTO gelombang (nama, tanggal_mulai, tanggal_akhir) VALUES (${w.nama}, ${w.tanggalMulai}, ${w.tanggalAkhir})`),
      ]);
      const rows = await sql`SELECT id, nama, tanggal_mulai, tanggal_akhir FROM gelombang ORDER BY tanggal_mulai ASC NULLS FIRST, nama ASC`;
      return res.status(200).json({ result: 'success', gelombang: rows.map(keJson) });
    }

    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
