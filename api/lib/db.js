// Klien Neon + pembuatan tabel otomatis (pola RKAS: ensureTables saat
// panggilan pertama, tanpa langkah migrasi terpisah).
import { neon } from '@neondatabase/serverless';

let tablesReady = false;

export function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum diatur.');
  }
  return neon(process.env.DATABASE_URL);
}

export async function ensureTablesOnce(sql) {
  if (tablesReady) return;
  await ensureTables(sql);
  tablesReady = true;
}

export function resetTablesReady() {
  tablesReady = false;
}

async function ensureTables(sql) {
  await sql`CREATE TABLE IF NOT EXISTS pendaftar (
    id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    nama_lengkap TEXT NOT NULL DEFAULT '',
    jenis_kelamin TEXT NOT NULL DEFAULT '',
    nisn TEXT NOT NULL DEFAULT '',
    asal_sekolah TEXT NOT NULL DEFAULT '',
    alamat_asal_sekolah TEXT NOT NULL DEFAULT '',
    nik TEXT NOT NULL DEFAULT '',
    no_kk TEXT NOT NULL DEFAULT '',
    tempat_lahir TEXT NOT NULL DEFAULT '',
    tanggal_lahir TEXT NOT NULL DEFAULT '',
    alamat_jalan TEXT NOT NULL DEFAULT '',
    desa_kelurahan TEXT NOT NULL DEFAULT '',
    kecamatan TEXT NOT NULL DEFAULT '',
    rt_rw TEXT NOT NULL DEFAULT '',
    tempat_tinggal TEXT NOT NULL DEFAULT '',
    moda_transportasi TEXT NOT NULL DEFAULT '',
    anak_keberapa TEXT NOT NULL DEFAULT '',
    jumlah_saudara TEXT NOT NULL DEFAULT '',
    tinggi_badan TEXT NOT NULL DEFAULT '',
    berat_badan TEXT NOT NULL DEFAULT '',
    jarak_sekolah TEXT NOT NULL DEFAULT '',
    riwayat_penyakit TEXT NOT NULL DEFAULT '',
    kelainan_jasmani TEXT NOT NULL DEFAULT '',
    penerima_kps TEXT NOT NULL DEFAULT '',
    nama_ayah TEXT NOT NULL DEFAULT '',
    nik_ayah TEXT NOT NULL DEFAULT '',
    tanggal_lahir_ayah TEXT NOT NULL DEFAULT '',
    pendidikan_ayah TEXT NOT NULL DEFAULT '',
    pekerjaan_ayah TEXT NOT NULL DEFAULT '',
    penghasilan_ayah TEXT NOT NULL DEFAULT '',
    nama_ibu TEXT NOT NULL DEFAULT '',
    nik_ibu TEXT NOT NULL DEFAULT '',
    tanggal_lahir_ibu TEXT NOT NULL DEFAULT '',
    pendidikan_ibu TEXT NOT NULL DEFAULT '',
    pekerjaan_ibu TEXT NOT NULL DEFAULT '',
    penghasilan_ibu TEXT NOT NULL DEFAULT '',
    nama_wali TEXT NOT NULL DEFAULT '',
    nik_wali TEXT NOT NULL DEFAULT '',
    tanggal_lahir_wali TEXT NOT NULL DEFAULT '',
    pendidikan_wali TEXT NOT NULL DEFAULT '',
    pekerjaan_wali TEXT NOT NULL DEFAULT '',
    penghasilan_wali TEXT NOT NULL DEFAULT '',
    no_whatsapp TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    link_foto TEXT NOT NULL DEFAULT '',
    link_kk TEXT NOT NULL DEFAULT '',
    link_akta TEXT NOT NULL DEFAULT '',
    link_transfer TEXT NOT NULL DEFAULT '',
    s3_foto TEXT NOT NULL DEFAULT '',
    s3_kk TEXT NOT NULL DEFAULT '',
    s3_akta TEXT NOT NULL DEFAULT '',
    s3_transfer TEXT NOT NULL DEFAULT '',
    sync_status TEXT NOT NULL DEFAULT 'pending',
    sync_error TEXT NOT NULL DEFAULT ''
  )`;
  // Pengaturan notifikasi — satu baris (id=1), sumber kebenaran tunggal.
  // Endpoint getNotification/saveNotification di GAS tidak lagi dipakai.
  await sql`CREATE TABLE IF NOT EXISTS pengaturan (
    id INTEGER PRIMARY KEY,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    type TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    gelombang_cutoff TEXT NOT NULL DEFAULT '2026-02-07'
  )`;
  // Tabel sudah ada di produksi sebelum kolom gelombang_cutoff ditambah.
  await sql`ALTER TABLE pengaturan ADD COLUMN IF NOT EXISTS gelombang_cutoff TEXT NOT NULL DEFAULT '2026-02-07'`;
}

// INSERT satu baris pendaftar. Nama kolom berasal dari FIELD_MAP
// (konstanta kode, bukan input pengguna) sehingga aman dirangkai.
export async function insertPendaftar(sql, baris) {
  const cols = Object.keys(baris);
  const placeholders = cols.map((_, i) => '$' + (i + 1)).join(', ');
  const query =
    'INSERT INTO pendaftar (' + cols.join(', ') + ') VALUES (' + placeholders + ')';
  await sql.query(query, cols.map((c) => baris[c]));
}
