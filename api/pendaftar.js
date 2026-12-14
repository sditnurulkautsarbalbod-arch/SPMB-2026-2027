// GET /api/pendaftar — daftar pendaftar dari Neon, terbaru dulu.
// Bentuk JSON sama seperti doGet GAS supaya dashboard tidak berubah.
// Tambahan: ?format=xlsx mengunduh seluruh pendaftar sebagai berkas
// Excel (.xlsx) — 42 kolom mengikuti URUTAN FORMULIR, dari
// Nama Lengkap sampai Email (4 berkas upload tidak ikut, karena itu
// file, bukan field). Dibangun dari baris DB mentah, bukan dari
// barisKeDashboard (peta dashboard hanya memuat sebagian field).
//
// Data pendaftar hanya untuk admin: GET (daftar, ?hasil=1, dan
// ?format=xlsx) wajib membawa header x-admin-password berisi kata
// sandi login, diperiksa SERVER-SIDE seperti Hapus Semua dan
// simpan-hasil. Tanpa kata sandi yang benar: 401, data tidak diberikan.
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { barisKeDashboard, barisKeHasil } from './lib/map.js';
import { hapusSemuaDariGas } from './lib/gas.js';
import { hapusGambar } from './lib/s3.js';
import * as XLSX from 'xlsx';

// Kolom Excel: [kolom DB, label header, lebar].
// Urut seperti formulir: Data Calon Siswa, Alamat & Tempat Tinggal,
// Data Orang Tua (Ayah, Ibu), Data Wali, Kontak. Label "Pendidikan
// Terakhir" diberi akhiran Ayah/Ibu/Wali supaya header tidak ganda;
// isian "Lainnya" sudah menyatu ke field utamanya saat submit.
export const KOLOM_EXCEL = [
  ['nama_lengkap', 'Nama Lengkap', 30],
  ['jenis_kelamin', 'Jenis Kelamin', 13],
  ['nik', 'NIK', 18],
  ['no_kk', 'Nomor KK', 18],
  ['tempat_lahir', 'Tempat Lahir', 18],
  ['tanggal_lahir', 'Tanggal Lahir', 13],
  ['nisn', 'NISN', 12],
  ['asal_sekolah', 'Asal Sekolah (TK/RA)', 22],
  ['alamat_asal_sekolah', 'Alamat Asal Sekolah', 28],
  ['anak_keberapa', 'Anak Keberapa', 13],
  ['jumlah_saudara', 'Jumlah Saudara', 13],
  ['tinggi_badan', 'Tinggi Badan (cm)', 13],
  ['berat_badan', 'Berat Badan (kg)', 13],
  ['riwayat_penyakit', 'Riwayat Penyakit', 22],
  ['kelainan_jasmani', 'Kelainan Jasmani', 22],
  ['alamat_jalan', 'Alamat Jalan', 30],
  ['desa_kelurahan', 'Desa / Kelurahan', 20],
  ['kecamatan', 'Kecamatan', 18],
  ['rt_rw', 'RT / RW', 11],
  ['tempat_tinggal', 'Tempat Tinggal', 18],
  ['moda_transportasi', 'Moda Transportasi', 18],
  ['jarak_sekolah', 'Jarak Rumah ke SD IT Nurul Kautsar (km)', 16],
  ['nama_ayah', 'Nama Ayah', 25],
  ['nik_ayah', 'NIK Ayah', 18],
  ['tanggal_lahir_ayah', 'Tanggal Lahir Ayah', 13],
  ['pendidikan_ayah', 'Pendidikan Terakhir Ayah', 20],
  ['pekerjaan_ayah', 'Pekerjaan Ayah', 20],
  ['penghasilan_ayah', 'Penghasilan Ayah', 20],
  ['nama_ibu', 'Nama Ibu', 25],
  ['nik_ibu', 'NIK Ibu', 18],
  ['tanggal_lahir_ibu', 'Tanggal Lahir Ibu', 13],
  ['pendidikan_ibu', 'Pendidikan Terakhir Ibu', 20],
  ['pekerjaan_ibu', 'Pekerjaan Ibu', 20],
  ['penghasilan_ibu', 'Penghasilan Ibu', 20],
  ['nama_wali', 'Nama Wali', 25],
  ['nik_wali', 'NIK Wali', 18],
  ['tanggal_lahir_wali', 'Tanggal Lahir Wali', 13],
  ['pendidikan_wali', 'Pendidikan Terakhir Wali', 20],
  ['pekerjaan_wali', 'Pekerjaan Wali', 20],
  ['penghasilan_wali', 'Penghasilan Wali', 20],
  ['no_whatsapp', 'Nomor Whatsapp', 16],
  ['email', 'Email', 30],
];

// Baris DB mentah -> workbook .xlsx (murni, bisa diuji tanpa DB).
// Semua nilai disimpan sebagai teks di DB, jadi nomor WA/NIK/NISN
// tetap teks (angka 0 di depan tidak hilang).
export function buatWorkbookPendaftar(barisDb) {
  const data = barisDb.map((r) => {
    const o = {};
    for (const [kol, label] of KOLOM_EXCEL) o[label] = r[kol] ?? '';
    return o;
  });
  const ws = XLSX.utils.json_to_sheet(data, { header: KOLOM_EXCEL.map(([, l]) => l) });
  ws['!cols'] = KOLOM_EXCEL.map(([, , w]) => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pendaftar');
  return wb;
}

export default async (req, res) => {
  try {
    if (req.method === 'DELETE') return hapusSemuaPendaftar(req, res);
    if (req.method === 'POST') return simpanHasilUjian(req, res);
    if (req.method !== 'GET') {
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

    // ?hasil=1 — daftar hasil ujian semua pendaftar (tab Hasil Ujian).
    if (req.query.hasil === '1') {
      const hasil = await sql`SELECT * FROM hasil_ujian ORDER BY updated_at DESC`;
      return res.status(200).json(hasil.map(barisKeHasil));
    }

    const rows = await sql`SELECT * FROM pendaftar ORDER BY created_at DESC, id DESC`;

    if (req.query.format === 'xlsx') {
      const wb = buatWorkbookPendaftar(rows);
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      const tanggal = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Data-Pendaftar-SPMB-${tanggal}.xlsx"`);
      return res.status(200).send(buf);
    }

    return res.status(200).json(rows.map(barisKeDashboard));
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};

// POST /api/pendaftar — simpan hasil ujian satu pendaftar (admin).
// Body: { aksi: 'simpan-hasil', password, pendaftar_id, menulis_nilai,
// menulis_catatan, wawancara_murid_nilai, wawancara_murid_catatan,
// wawancara_ortu_nilai, wawancara_ortu_catatan, status_akhir }.
// Nilai null/kosong = belum dites; status_akhir manual admin.
// Kata sandi diperiksa SERVER-SIDE seperti Hapus Semua (401 bila salah).
const STATUS_AKHIR_VALID = ['belum', 'diterima', 'cadangan', 'ditolak'];
const TES_KUNCI = ['menulis', 'wawancara_murid', 'wawancara_ortu'];

function nilaiHasilValid(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100) return 'tidak-valid';
  return n;
}

async function simpanHasilUjian(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  if (!body || body.aksi !== 'simpan-hasil') {
    return res.status(400).json({ error: 'Aksi tidak dikenal.' });
  }
  const adminPassword = process.env.VITE_ADMIN_PASSWORD || '';
  if (!adminPassword || body.password !== adminPassword) {
    return res.status(401).json({ error: 'Password login salah.' });
  }
  let sql;
  try {
    sql = getSql();
  } catch {
    return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
  }
  await ensureTablesOnce(sql);
  const pendaftarId = String(body.pendaftar_id || '').trim();
  if (!pendaftarId) return res.status(400).json({ error: 'ID pendaftar wajib diisi.' });
  const ada = await sql`SELECT id FROM pendaftar WHERE id = ${pendaftarId} LIMIT 1`;
  if (!ada.length) return res.status(404).json({ error: 'Pendaftar tidak ditemukan.' });
  const statusAkhir = String(body.status_akhir || 'belum');
  if (!STATUS_AKHIR_VALID.includes(statusAkhir)) {
    return res.status(400).json({ error: 'Status akhir tidak valid.' });
  }
  const nilai = {};
  const catatan = {};
  for (const k of TES_KUNCI) {
    const n = nilaiHasilValid(body[k + '_nilai']);
    if (n === 'tidak-valid') {
      return res.status(400).json({ error: 'Nilai harus bilangan bulat 0–100 atau kosong.' });
    }
    nilai[k] = n;
    const c = String(body[k + '_catatan'] ?? '').trim();
    if (c.length > 500) {
      return res.status(400).json({ error: 'Catatan maksimal 500 karakter.' });
    }
    catatan[k] = c;
  }
  const rows = await sql`
    INSERT INTO hasil_ujian
      (pendaftar_id, menulis_nilai, menulis_catatan, wawancara_murid_nilai, wawancara_murid_catatan, wawancara_ortu_nilai, wawancara_ortu_catatan, status_akhir, updated_at)
    VALUES
      (${pendaftarId}, ${nilai.menulis}, ${catatan.menulis}, ${nilai.wawancara_murid}, ${catatan.wawancara_murid}, ${nilai.wawancara_ortu}, ${catatan.wawancara_ortu}, ${statusAkhir}, NOW())
    ON CONFLICT (pendaftar_id) DO UPDATE SET
      menulis_nilai = EXCLUDED.menulis_nilai,
      menulis_catatan = EXCLUDED.menulis_catatan,
      wawancara_murid_nilai = EXCLUDED.wawancara_murid_nilai,
      wawancara_murid_catatan = EXCLUDED.wawancara_murid_catatan,
      wawancara_ortu_nilai = EXCLUDED.wawancara_ortu_nilai,
      wawancara_ortu_catatan = EXCLUDED.wawancara_ortu_catatan,
      status_akhir = EXCLUDED.status_akhir,
      updated_at = NOW()
    RETURNING *`;
  return res.status(200).json(barisKeHasil(rows[0]));
}

// DELETE /api/pendaftar — hapus SEMUA pendaftar dari Neon, Storage,
// lalu Sheet + Drive via GAS (aksi 'hapusSemua').
//
// Kata sandi admin diverifikasi SERVER-SIDE (bukan hanya di browser):
// VITE_ADMIN_PASSWORD adalah env var Vercel yang sama dengan yang
// dipakai login dashboard. Tanpa kata sandi yang benar, tidak ada
// baris yang disentuh.
//
// Urutan: GAS dulu (satu panggilan untuk semua baris + file). Bila
// GAS gagal (mis. belum diperbarui), Neon TIDAK disentuh — aman
// diulang. Bila Neon/Storage gagal setelah GAS berhasil, respons
// menjelaskannya dan pengulangan akan menyelesaikannya (GAS no-op
// pada Sheet yang sudah kosong).
async function hapusSemuaPendaftar(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const password = (body && body.password) || '';
  const adminPassword = process.env.VITE_ADMIN_PASSWORD || '';
  if (!adminPassword || password !== adminPassword) {
    return res.status(401).json({ error: 'Password login salah.' });
  }
  let sql;
  try {
    sql = getSql();
  } catch {
    return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
  }
  await ensureTablesOnce(sql);
  const rows = await sql`SELECT s3_foto, s3_kk, s3_akta, s3_transfer FROM pendaftar`;
  const jumlahNeon = rows.length;

  let gas;
  try {
    gas = await hapusSemuaDariGas();
  } catch (e) {
    return res.status(500).json({ error: (e && e.message) || 'Gagal menghapus dari Sheet/Drive.' });
  }

  try {
    const semuaKunci = rows
      .flatMap((r) => [r.s3_foto, r.s3_kk, r.s3_akta, r.s3_transfer])
      .filter(Boolean);
    for (let i = 0; i < semuaKunci.length; i += 1000) {
      await hapusGambar(semuaKunci.slice(i, i + 1000));
    }
    await sql`DELETE FROM pendaftar`;
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Sheet/Drive sudah terhapus, tetapi data dashboard (Neon) belum ikut terhapus. Silakan ulangi Hapus Semua.' });
  }
  return res.status(200).json({
    result: 'success',
    dihapus: jumlahNeon,
    gas_baris: gas.barisDihapus || 0,
    gas_file: gas.fileDihapus || 0,
    gas_bukti: gas.buktiDihapus || 0,
  });
}
