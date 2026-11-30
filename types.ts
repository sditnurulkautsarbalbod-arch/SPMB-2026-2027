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
  modaTransportasi: string;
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
  pekerjaanAyah: string;
  penghasilanAyah: string;

  // Ibu
  namaIbu: string;
  nikIbu: string;
  tanggalLahirIbu: string;
  pendidikanIbu: string;
  pekerjaanIbu: string;
  penghasilanIbu: string;

  // Wali (Opsional)
  namaWali: string;
  nikWali: string;
  tanggalLahirWali: string;
  pendidikanWali: string;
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
  modaTransportasi: '',
  anakKeberapa: '',
  jumlahSaudara: '',
  tinggiBadan: '',
  beratBadan: '',
  jarakSekolah: '',
  riwayatPenyakit: '',
  kelainanJasmani: '',
  penerimaKPS: 'Tidak',
  namaAyah: '',
  nikAyah: '',
  tanggalLahirAyah: '',
  pendidikanAyah: '',
  pekerjaanAyah: '',
  penghasilanAyah: '',
  namaIbu: '',
  nikIbu: '',
  tanggalLahirIbu: '',
  pendidikanIbu: '',
  pekerjaanIbu: '',
  penghasilanIbu: '',
  namaWali: '',
  nikWali: '',
  tanggalLahirWali: '',
  pendidikanWali: '',
  pekerjaanWali: '',
  penghasilanWali: '',
  noWhatsapp: '',
  email: '',
};

export const OPTIONS = {
  jenisKelamin: ['Laki-laki', 'Perempuan'],
  tempatTinggal: ['Bersama Ortu', 'Wali', 'Asrama', 'Panti Asuhan', 'Pesantren'],
  modaTransportasi: ['Jalan Kaki', 'Angkutan Umum', 'Ojek', 'Sepeda', 'Sepeda Motor', 'Mobil Pribadi'],
  pendidikan: ['SD/Sederajat', 'SMP/Sederajat', 'SMA/Sederajat', 'D1', 'D2', 'D3', 'S1', 'S2', 'S3', 'Tidak Sekolah'],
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
// modal + overlay saat form terkunci.
export const statusJadwalGelombang = (waves: Gelombang[], hariIni: string): { terbuka: boolean; pesan: string } => {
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
    return { terbuka: false, pesan: `Pendaftaran ${berikutnya.nama} dibuka ${formatTanggalID(berikutnya.tanggalMulai)}.` };
  }
  return { terbuka: false, pesan: 'Pendaftaran sudah ditutup.' };
};
