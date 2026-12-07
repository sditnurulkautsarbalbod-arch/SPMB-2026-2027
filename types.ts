import { TEKS_DEFAULT, terapkanTemplateJadwal } from './api/lib/teks.js';

export interface StudentFormData {
  // Data Siswa
  namaLengkap: string;
  jenisKelamin: string;
  nisn: string;
  asalSekolah: string;
  alamatAsalSekolah: string;
  nik: string;
  noKK: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamatJalan: string;
  desaKelurahan: string;
  kecamatan: string;
  rtRw: string;
  tempatTinggal: string;
  tempatTinggalLainnya: string;
  modaTransportasi: string;
  modaTransportasiLainnya: string;
  anakKeberapa: string;
  jumlahSaudara: string;
  tinggiBadan: string;
  beratBadan: string;
  jarakSekolah: string;
  riwayatPenyakit: string;
  kelainanJasmani: string;
  penerimaKPS: string; // "Ya" | "Tidak"

  // Ayah
  namaAyah: string;
  nikAyah: string;
  tanggalLahirAyah: string;
  pendidikanAyah: string;
  pendidikanAyahLainnya: string;
  pekerjaanAyah: string;
  penghasilanAyah: string;

  // Ibu
  namaIbu: string;
  nikIbu: string;
  tanggalLahirIbu: string;
  pendidikanIbu: string;
  pendidikanIbuLainnya: string;
  pekerjaanIbu: string;
  penghasilanIbu: string;

  // Wali (Opsional)
  namaWali: string;
  nikWali: string;
  tanggalLahirWali: string;
  pendidikanWali: string;
  pendidikanWaliLainnya: string;
  pekerjaanWali: string;
  penghasilanWali: string;

  // Kontak
  noWhatsapp: string;
  email: string;
}

export interface SubmittedStudentData extends StudentFormData {
  id: number;
  tanggalPendaftaran: string;
  // Mock links for the dashboard
  linkFoto: string;
  linkKK: string;
  linkAkta: string;
  linkTransfer: string;
}

export const INITIAL_STATE: StudentFormData = {
  namaLengkap: '',
  jenisKelamin: '',
  nisn: '',
  asalSekolah: '',
  alamatAsalSekolah: '',
  nik: '',
  noKK: '',
  tempatLahir: '',
  tanggalLahir: '',
  alamatJalan: '',
  desaKelurahan: '',
  kecamatan: '',
  rtRw: '',
  tempatTinggal: '',
  tempatTinggalLainnya: '',
  modaTransportasi: '',
  modaTransportasiLainnya: '',
  anakKeberapa: '',
  jumlahSaudara: '',
  tinggiBadan: '',
  beratBadan: '',
  jarakSekolah: '',
  riwayatPenyakit: '',
  kelainanJasmani: '',
  penerimaKPS: '',
  namaAyah: '',
  nikAyah: '',
  tanggalLahirAyah: '',
  pendidikanAyah: '',
  pendidikanAyahLainnya: '',
  pekerjaanAyah: '',
  penghasilanAyah: '',
  namaIbu: '',
  nikIbu: '',
  tanggalLahirIbu: '',
  pendidikanIbu: '',
  pendidikanIbuLainnya: '',
  pekerjaanIbu: '',
  penghasilanIbu: '',
  namaWali: '',
  nikWali: '',
  tanggalLahirWali: '',
  pendidikanWali: '',
  pendidikanWaliLainnya: '',
  pekerjaanWali: '',
  penghasilanWali: '',
  noWhatsapp: '',
  email: '',
};

export const OPTIONS = {
  jenisKelamin: ['Laki-laki', 'Perempuan'],
  tempatTinggal: ['Bersama Ortu', 'Wali', 'Asrama', 'Panti Asuhan', 'Pesantren', 'Lainnya'],
  modaTransportasi: ['Jalan Kaki', 'Angkutan Umum', 'Ojek', 'Sepeda', 'Sepeda Motor', 'Mobil Pribadi', 'Lainnya'],
  pendidikan: ['SD/Sederajat', 'SMP/Sederajat', 'SMA/Sederajat', 'D1', 'D2', 'D3', 'S1', 'S2', 'S3', 'Tidak Sekolah', 'Lainnya'],
  penghasilan: ['Tidak Berpenghasilan', 'Kurang dari 500.000', '500.000 - 999.999', '1.000.000 - 1.999.999', '2.000.000 - 4.999.999', '5.000.000 - 20.000.000', 'Lebih dari 20.000.000'],
  pilihanYaTidak: ['Ya', 'Tidak']
};

// Notification System Types
export type NotificationType = 'info' | 'blocking';

export interface NotificationSettings {
  isActive: boolean;
  type: NotificationType;
  title: string;
  message: string;
}

// Pengaturan teks pesan WhatsApp pendaftar (tab "Pesan WA").
// Template mendukung {nama} (nama anak) dan {linkGrup} (tautan grup).
export interface PesanWaSettings {
  pesan: string;
  linkGrup: string;
}

export const INITIAL_NOTIFICATION: NotificationSettings = {
  isActive: false,
  type: 'info',
  title: '',
  message: ''
};

// Gelombang (Wave): satu periode pendaftaran (nama + tanggal mulai/akhir).
// tanggalMulai/tanggalAkhir null = terbuka (tanpa batas di sisi itu).
export interface Gelombang {
  id: number;
  nama: string;
  tanggalMulai: string | null;
  tanggalAkhir: string | null;
}

export const DI_LUAR_GELOMBANG = 'Di luar gelombang';

// Cut-off lama — dipakai hanya sebagai fallback bila daftar gelombang
// belum termuat (mis. API gagal), supaya dashboard tidak pernah rusak.
export const GELOMBANG_CUTOFF_DATE = '2026-02-07'; // Gelombang 1 deadline

// Normalisasi tanggal daftar ke YYYY-MM-DD (terima YYYY-MM-DD,
// DD-MM-YYYY, dan ISO dengan jam). '' bila tanggal tidak asli.
const normalisasiTanggal = (t: string): string => {
  let s = t.split('T')[0];
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [d, m, y] = s.split('-');
    s = `${y}-${m}-${d}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? s : '';
};

export const getGelombang = (tanggalPendaftaran: string, waves: Gelombang[] = []): string => {
  if (!tanggalPendaftaran) return '-';
  const tgl = normalisasiTanggal(tanggalPendaftaran);
  if (!tgl) return '-';
  if (waves.length > 0) {
    for (const w of waves) {
      const mulaiOk = !w.tanggalMulai || tgl >= w.tanggalMulai;
      const akhirOk = !w.tanggalAkhir || tgl <= w.tanggalAkhir;
      if (mulaiOk && akhirOk) return w.nama;
    }
    return DI_LUAR_GELOMBANG;
  }
  return tgl <= GELOMBANG_CUTOFF_DATE ? 'Gelombang 1' : 'Gelombang 2';
};

// Format YYYY-MM-DD ke Indonesia, cth. '2027-02-15' -> '15 Februari 2027'.
const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const formatTanggalID = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
};

// Status kunci pendaftaran mengikuti jadwal gelombang. Daftar kosong =
// terbuka (fallback, sama seperti klasifikasi). Pesan otomatis dipakai
// modal + overlay saat form terkunci. Teksnya bisa diubah admin (tab
// "Notifikasi"); bila tidak ada simpanan, pakai teks bawaan.
export const statusJadwalGelombang = (waves: Gelombang[], hariIni: string, templateBuka: string = TEKS_DEFAULT.jadwal_buka, teksTutup: string = TEKS_DEFAULT.jadwal_tutup): { terbuka: boolean; pesan: string } => {
  const daftar = Array.isArray(waves) ? waves : [];
  if (daftar.length === 0) return { terbuka: true, pesan: '' };
  for (const w of daftar) {
    const mulaiOk = !w.tanggalMulai || hariIni >= w.tanggalMulai;
    const akhirOk = !w.tanggalAkhir || hariIni <= w.tanggalAkhir;
    if (mulaiOk && akhirOk) return { terbuka: true, pesan: '' };
  }
  const berikutnya = daftar
    .filter((w) => w.tanggalMulai && w.tanggalMulai > hariIni)
    .sort((a, b) => (a.tanggalMulai! < b.tanggalMulai! ? -1 : 1))[0];
  if (berikutnya) {
    return { terbuka: false, pesan: terapkanTemplateJadwal(templateBuka, berikutnya.nama, formatTanggalID(berikutnya.tanggalMulai)) };
  }
  return { terbuka: false, pesan: teksTutup };
};

// Opsi "Lainnya" dengan ketik sendiri (30 Nov 2026). Pasangan field dropdown
// + kolom teks ketikan. Yang TERSIMPAN adalah teks ketikan, bukan "Lainnya".
export const FIELD_LAINNYA: { field: keyof StudentFormData; teks: keyof StudentFormData }[] = [
  { field: 'tempatTinggal', teks: 'tempatTinggalLainnya' },
  { field: 'modaTransportasi', teks: 'modaTransportasiLainnya' },
  { field: 'pendidikanAyah', teks: 'pendidikanAyahLainnya' },
  { field: 'pendidikanIbu', teks: 'pendidikanIbuLainnya' },
  { field: 'pendidikanWali', teks: 'pendidikanWaliLainnya' },
];

// Ganti nilai "Lainnya" dengan teks ketikan (trim); kolom teksnya dibuang
// supaya tidak ikut terkirim ke API. Mengembalikan salinan baru.
export const terapkanLainnya = (data: StudentFormData): StudentFormData => {
  const out = { ...data };
  for (const { field, teks } of FIELD_LAINNYA) {
    if (out[field] === 'Lainnya') out[field] = out[teks].trim();
    delete (out as Record<string, unknown>)[teks];
  }
  return out;
};

// Hasil ujian calon murid (tab "Hasil Ujian" di dashboard admin).
// Satu baris per pendaftar: nilai 0–100 + catatan singkat per tes,
// status akhir diputuskan admin secara manual (bukan dari nilai).
export type StatusAkhir = 'belum' | 'diterima' | 'cadangan' | 'ditolak';

export interface TesHasil {
  nilai: number | null; // null = belum dites (beda dari 0)
  catatan: string; // maks 200 karakter
}

export interface HasilUjian {
  pendaftarId: string;
  menulis: TesHasil;
  wawancaraMurid: TesHasil;
  wawancaraOrtu: TesHasil;
  statusAkhir: StatusAkhir;
}

export const STATUS_AKHIR_LABEL: Record<StatusAkhir, string> = {
  belum: 'Belum Diputuskan',
  diterima: 'Diterima',
  cadangan: 'Cadangan',
  ditolak: 'Tidak Diterima',
};

// Tiga tes ujian, urutan tampil di tabel dan panel isi.
// label = nama lengkap (panel), labelTabel = nama pendek (kolom tabel).
export const TES_UJIAN: { kunci: 'menulis' | 'wawancaraMurid' | 'wawancaraOrtu'; label: string; labelTabel: string; deskripsi: string }[] = [
  { kunci: 'menulis', label: 'Tes Menulis', labelTabel: 'Tes Menulis', deskripsi: 'Menulis huruf, kata, dan kalimat sederhana.' },
  { kunci: 'wawancaraMurid', label: 'Wawancara Calon Murid', labelTabel: 'Wawancara Murid', deskripsi: 'Kemandirian, keberanian, dan kesiapan belajar anak.' },
  { kunci: 'wawancaraOrtu', label: 'Wawancara Orang Tua', labelTabel: 'Wawancara Orang Tua', deskripsi: 'Komitmen orang tua dan keselarasan visi dengan sekolah.' },
];

// Baris hasil kosong untuk satu pendaftar (belum ada tes yang diisi).
export const hasilKosong = (pendaftarId: string): HasilUjian => ({
  pendaftarId,
  menulis: { nilai: null, catatan: '' },
  wawancaraMurid: { nilai: null, catatan: '' },
  wawancaraOrtu: { nilai: null, catatan: '' },
  statusAkhir: 'belum',
});

// Error bila field = "Lainnya" tapi kolom ketikannya kosong.
export const validasiLainnya = (data: StudentFormData): Record<string, string> => {
  const errs: Record<string, string> = {};
  for (const { field, teks } of FIELD_LAINNYA) {
    if (data[field] === 'Lainnya' && !data[teks].trim()) {
      errs[teks] = 'Tulis pilihan lainnya';
    }
  }
  return errs;
};
