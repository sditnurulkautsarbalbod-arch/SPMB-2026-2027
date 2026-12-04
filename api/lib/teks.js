// Teks notifikasi pendaftar yang bisa diatur admin dari tab "Notifikasi"
// (pesan kunci jadwal, kotak WAJIB DIBACA!, modal sukses terkirim).
// Satu sumber kebenaran untuk frontend (types.ts/App.tsx) dan backend
// (api/daftar.js — pesan error kunci gelombang).
// FILE INI MURNI KONSTANTA — jangan import modul node di sini, karena
// dipakai juga oleh bundle frontend (Vite).
export const TEKS_DEFAULT = {
  // Pesan kunci jadwal (template: {nama} = nama gelombang, {tanggal} =
  // tanggal buka dalam format Indonesia).
  jadwal_buka: 'Pendaftaran {nama} dibuka {tanggal}.',
  jadwal_tutup: 'Pendaftaran sudah ditutup.',
  // Kalimat penutup di bawah pesan pada modal kunci (blocking).
  jadwal_maaf: 'Mohon maaf, pendaftaran tidak dapat dilanjutkan saat ini.',
  // Kotak WAJIB DIBACA! di atas formulir.
  wajib_intro: 'Orang tua/wali bertanggung jawab secara hukum atas kebenaran data yang tercantum. Mohon diisi dengan benar dan lengkap karena data ini nantinya akan diinput ke DAPODIK (DATA POKOK PENDIDIKAN).',
  wajib_usia: 'Pastikan usia ananda telah mencapai minimal 6 (enam) tahun per tanggal 1 Juli 2027.',
  wajib_biaya: 'Pastikan Anda telah membayar biaya pendaftaran sebesar Rp200.000,-.',
  wajib_biaya_catatan: 'Pendaftaran tidak akan diproses apabila biaya pendaftaran belum dibayarkan.',
  // Satu baris per baris (dipisah \n): bank, atas nama, nomor rekening.
  wajib_rekening: 'Bank BSI\nA/N : Alwi Firsadi\nNo. Rek : 1996070691',
  // Modal sukses setelah formulir terkirim.
  sukses_judul: 'Berhasil Terkirim!',
  sukses_ucapan: 'Terima kasih. Data pendaftaran formulir Anda telah berhasil kami terima dan simpan.',
  sukses_langkah1: 'Silakan cek secara berkala dan cetak / print out bukti pendaftaran yang terkirim di email Anda.',
  sukses_langkah2: 'Silakan gabung di grup Whatsapp SPMB Nurul Kautsar:',
  sukses_link_grup: 'https://bit.ly/Grup-WA-SDITNurulKautsar',
};

export const KUNCI_TEKS = Object.keys(TEKS_DEFAULT);

// Terapkan template kunci jadwal: ganti {nama} dan {tanggal}.
export function terapkanTemplateJadwal(template, nama, tanggal) {
  const t = String(template || '').trim() ? String(template) : TEKS_DEFAULT.jadwal_buka;
  return t.split('{nama}').join(nama).split('{tanggal}').join(tanggal);
}

// Baca dua teks kunci jadwal dari Neon (kosong = teks bawaan).
// Dipakai backend saat menolak pendaftaran di luar gelombang.
export async function bacaTeksJadwal(sql) {
  try {
    const rows = await sql`SELECT kunci, isi FROM teks_notifikasi WHERE kunci IN ('jadwal_buka', 'jadwal_tutup')`;
    const m = {};
    for (const r of rows) m[r.kunci] = r.isi;
    return {
      buka: (m.jadwal_buka || '').trim() ? m.jadwal_buka : TEKS_DEFAULT.jadwal_buka,
      tutup: (m.jadwal_tutup || '').trim() ? m.jadwal_tutup : TEKS_DEFAULT.jadwal_tutup,
    };
  } catch {
    return { buka: TEKS_DEFAULT.jadwal_buka, tutup: TEKS_DEFAULT.jadwal_tutup };
  }
}
