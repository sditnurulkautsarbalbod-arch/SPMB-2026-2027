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
  // Hasil ujian calon murid — satu baris per pendaftar (kunci pendaftar_id).
  // Nilai NULL = belum dites (beda dari 0); status_akhir diputuskan admin
  // secara manual, bukan dari nilai. REFERENCES ... ON DELETE CASCADE:
  // hapus pendaftar (per baris maupun Hapus Semua) ikut menghapus hasil
  // ujiannya, tanpa mengubah alur hapus yang sudah ada.
  await sql`CREATE TABLE IF NOT EXISTS hasil_ujian (
    pendaftar_id TEXT PRIMARY KEY REFERENCES pendaftar(id) ON DELETE CASCADE,
    menulis_nilai INTEGER,
    menulis_catatan TEXT NOT NULL DEFAULT '',
    wawancara_murid_nilai INTEGER,
    wawancara_murid_catatan TEXT NOT NULL DEFAULT '',
    wawancara_ortu_nilai INTEGER,
    wawancara_ortu_catatan TEXT NOT NULL DEFAULT '',
    status_akhir TEXT NOT NULL DEFAULT 'belum',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  // Pengaturan notifikasi — satu baris (id=1), sumber kebenaran tunggal.
  // Endpoint getNotification/saveNotification di GAS tidak lagi dipakai.
  await sql`CREATE TABLE IF NOT EXISTS pengaturan (
    id INTEGER PRIMARY KEY,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    type TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT ''
  )`;
  // Gelombang pendaftaran — satu baris per periode (nama + mulai/akhir).
  // tanggal NULL = terbuka di sisi itu.
  await sql`CREATE TABLE IF NOT EXISTS gelombang (
    id SERIAL PRIMARY KEY,
    nama TEXT NOT NULL,
    tanggal_mulai DATE,
    tanggal_akhir DATE
  )`;
  // Seed sekali saja dari cut-off lama (G1 s.d. 2026-02-07, G2 mulai
  // 2026-02-08). Satu pernyataan atomik supaya dua cold start bersamaan
  // tidak mendobel.
  await sql`INSERT INTO gelombang (nama, tanggal_mulai, tanggal_akhir)
    SELECT * FROM (VALUES
      ('Gelombang 1', NULL::date, '2026-02-07'::date),
      ('Gelombang 2', '2026-02-08'::date, NULL::date)
    ) AS v(nama, mulai, akhir)
    WHERE NOT EXISTS (SELECT 1 FROM gelombang)`;
  // Kolom cut-off lama sudah tergantikan tabel gelombang.
  await sql`ALTER TABLE pengaturan DROP COLUMN IF EXISTS gelombang_cutoff`;
  // Pesan WA pendaftar — template ({nama}, {linkGrup}) + tautan grup,
  // diatur dari tab "Pesan WA" di dashboard (endpoint /api/pesan-wa).
  await sql`ALTER TABLE pengaturan ADD COLUMN IF NOT EXISTS wa_pesan TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE pengaturan ADD COLUMN IF NOT EXISTS wa_link_grup TEXT NOT NULL DEFAULT ''`;
  // Teks notifikasi pendaftar yang bisa diatur admin — kunci jadwal,
  // kotak WAJIB DIBACA!, modal sukses (dilayani /api/notifikasi).
  // Satu baris per teks (kunci + isi); kosong = teks bawaan di kode.
  await sql`CREATE TABLE IF NOT EXISTS teks_notifikasi (
    kunci TEXT PRIMARY KEY,
    isi TEXT NOT NULL DEFAULT ''
  )`;
}

// INSERT satu baris pendaftar. Nama kolom berasal dari FIELD_MAP
// (konstanta kode, bukan input pengguna) sehingga aman dirangkai.
export async function insertPendaftar(sql, baris) {
  const cols = Object.keys(baris);
  const placeholders = cols.map((_, i) => '$' + (i + 1)).join(', ');
  const query =
    'INSERT INTO pendaftar (' + cols.join(', ') + ') VALUES (' + placeholders + ')';
  await sql(query, cols.map((c) => baris[c]));
}
