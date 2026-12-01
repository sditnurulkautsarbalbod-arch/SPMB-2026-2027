// GET /api/pendaftar — daftar pendaftar dari Neon, terbaru dulu.
// Bentuk JSON sama seperti doGet GAS supaya dashboard tidak berubah.
// Tambahan: ?format=xlsx mengunduh seluruh pendaftar sebagai berkas
// Excel (.xlsx) — kolomnya mengikuti tabel dashboard, dari
// Nama Lengkap sampai Email (kolom berkas & Aksi tidak ikut).
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { barisKeDashboard } from './lib/map.js';
import * as XLSX from 'xlsx';

// Kolom Excel, urut seperti tabel dashboard (Nama Lengkap s.d. Email).
export const KOLOM_EXCEL = [
  ['namaLengkap', 'Nama Lengkap'],
  ['jenisKelamin', 'Jenis Kelamin'],
  ['namaAyah', 'Nama Ayah'],
  ['namaIbu', 'Nama Ibu'],
  ['noWhatsapp', 'Whatsapp'],
  ['email', 'Email'],
];

// Baris dashboard -> workbook .xlsx (murni, bisa diuji tanpa DB).
// Nomor WA tetap teks (bukan angka) supaya angka 0 di depan tidak hilang.
export function buatWorkbookPendaftar(barisDashboard) {
  const data = barisDashboard.map((r) => {
    const o = {};
    for (const [k, label] of KOLOM_EXCEL) o[label] = r[k] ?? '';
    return o;
  });
  const ws = XLSX.utils.json_to_sheet(data, { header: KOLOM_EXCEL.map(([, l]) => l) });
  ws['!cols'] = [
    { wch: 30 }, { wch: 13 }, { wch: 25 }, { wch: 25 }, { wch: 16 }, { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pendaftar');
  return wb;
}

export default async (req, res) => {
  try {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method tidak diizinkan.' });
    }
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);
    const rows = await sql`SELECT * FROM pendaftar ORDER BY created_at DESC, id DESC`;
    const data = rows.map(barisKeDashboard);

    if (req.query.format === 'xlsx') {
      const wb = buatWorkbookPendaftar(data);
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      const tanggal = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Data-Pendaftar-SPMB-${tanggal}.xlsx"`);
      return res.status(200).send(buf);
    }

    return res.status(200).json(data);
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
