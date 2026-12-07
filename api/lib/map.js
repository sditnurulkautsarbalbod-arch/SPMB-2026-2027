// Pemetaan field pendaftaran SPMB — SATU sumber kebenaran urutan kolom.
//
// Urutan mengikuti rowData doPost GAS (GAS-code.gs) posisi 3-49 persis:
// 43 field formulir + 4 link Drive. id (posisi 1) dan tanggal
// pendaftaran (posisi 2, new Date() di GAS) ditangani terpisah:
// id jadi PRIMARY KEY TEXT, tanggal jadi created_at (DEFAULT NOW()).
// Fungsi di sini murni (tanpa DB) supaya bisa diuji stub.
export const FIELD_MAP = [
  ['namaLengkap', 'nama_lengkap'],
  ['jenisKelamin', 'jenis_kelamin'],
  ['nisn', 'nisn'],
  ['asalSekolah', 'asal_sekolah'],
  ['alamatAsalSekolah', 'alamat_asal_sekolah'],
  ['nik', 'nik'],
  ['noKK', 'no_kk'],
  ['tempatLahir', 'tempat_lahir'],
  ['tanggalLahir', 'tanggal_lahir'],
  ['alamatJalan', 'alamat_jalan'],
  ['desaKelurahan', 'desa_kelurahan'],
  ['kecamatan', 'kecamatan'],
  ['rtRw', 'rt_rw'],
  ['tempatTinggal', 'tempat_tinggal'],
  ['modaTransportasi', 'moda_transportasi'],
  ['anakKeberapa', 'anak_keberapa'],
  ['jumlahSaudara', 'jumlah_saudara'],
  ['tinggiBadan', 'tinggi_badan'],
  ['beratBadan', 'berat_badan'],
  ['jarakSekolah', 'jarak_sekolah'],
  ['riwayatPenyakit', 'riwayat_penyakit'],
  ['kelainanJasmani', 'kelainan_jasmani'],
  ['penerimaKPS', 'penerima_kps'],
  ['namaAyah', 'nama_ayah'],
  ['nikAyah', 'nik_ayah'],
  ['tanggalLahirAyah', 'tanggal_lahir_ayah'],
  ['pendidikanAyah', 'pendidikan_ayah'],
  ['pekerjaanAyah', 'pekerjaan_ayah'],
  ['penghasilanAyah', 'penghasilan_ayah'],
  ['namaIbu', 'nama_ibu'],
  ['nikIbu', 'nik_ibu'],
  ['tanggalLahirIbu', 'tanggal_lahir_ibu'],
  ['pendidikanIbu', 'pendidikan_ibu'],
  ['pekerjaanIbu', 'pekerjaan_ibu'],
  ['penghasilanIbu', 'penghasilan_ibu'],
  ['namaWali', 'nama_wali'],
  ['nikWali', 'nik_wali'],
  ['tanggalLahirWali', 'tanggal_lahir_wali'],
  ['pendidikanWali', 'pendidikan_wali'],
  ['pekerjaanWali', 'pekerjaan_wali'],
  ['penghasilanWali', 'penghasilan_wali'],
  ['noWhatsapp', 'no_whatsapp'],
  ['email', 'email'],
  ['linkFoto', 'link_foto'],
  ['linkKK', 'link_kk'],
  ['linkAkta', 'link_akta'],
  ['linkTransfer', 'link_transfer'],
];

// Payload dari browser -> baris DB (tanpa id/created_at/sync).
// Semua nilai disimpan sebagai string; yang kosong jadi ''.
export function payloadKeBaris(payload) {
  const baris = {};
  for (const [key, col] of FIELD_MAP) {
    const v = payload[key];
    baris[col] = v === undefined || v === null ? '' : String(v);
  }
  return baris;
}

// Baris DB -> payload pendaftaran (untuk teruskan ulang ke GAS).
// files TIDAK disertakan di sini; pemanggil menambahkannya dari S3.
export function barisKePayload(row) {
  const payload = { id: Number(row.id) };
  for (const [key, col] of FIELD_MAP) {
    if (key.startsWith('link')) continue; // link Drive bukan bagian payload GAS
    payload[key] = row[col] ?? '';
  }
  return payload;
}

// Baris DB -> bentuk JSON yang diharapkan dashboard
// (key sama seperti doGet GAS). nik + tanggalLahir disertakan untuk
// pindai duplikat (NIK sama, dan nama + tanggal lahir sama).
// Baris hasil_ujian -> bentuk JSON yang diharapkan dashboard tab Hasil Ujian.
// Nilai NULL = belum dites (bukan 0); catatan '' bila kosong.
export function barisKeHasil(row) {
  return {
    pendaftarId: String(row.pendaftar_id),
    menulis: { nilai: row.menulis_nilai ?? null, catatan: row.menulis_catatan ?? '' },
    wawancaraMurid: { nilai: row.wawancara_murid_nilai ?? null, catatan: row.wawancara_murid_catatan ?? '' },
    wawancaraOrtu: { nilai: row.wawancara_ortu_nilai ?? null, catatan: row.wawancara_ortu_catatan ?? '' },
    statusAkhir: row.status_akhir || 'belum',
  };
}

export function barisKeDashboard(row) {
  return {
    id: row.id,
    tanggalPendaftaran: row.created_at,
    namaLengkap: row.nama_lengkap,
    jenisKelamin: row.jenis_kelamin,
    nik: row.nik,
    tanggalLahir: row.tanggal_lahir,
    namaAyah: row.nama_ayah,
    namaIbu: row.nama_ibu,
    noWhatsapp: row.no_whatsapp,
    email: row.email,
    linkFoto: row.link_foto,
    linkKK: row.link_kk,
    linkAkta: row.link_akta,
    linkTransfer: row.link_transfer,
    sync_status: row.sync_status,
  };
}
