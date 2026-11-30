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

// Gelombang (Wave) helper
export const GELOMBANG_CUTOFF_DATE = '2026-02-07'; // Gelombang 1 deadline

export const getGelombang = (tanggalPendaftaran: string, cutoff: string = GELOMBANG_CUTOFF_DATE): string => {
  if (!tanggalPendaftaran) return '-';

  // Parse the date - handle both formats: YYYY-MM-DD and DD-MM-YYYY
  let dateStr = tanggalPendaftaran.split('T')[0]; // Remove time if present

  // Check if format is DD-MM-YYYY and convert to YYYY-MM-DD for comparison
  if (dateStr.match(/^\d{2}-\d{2}-\d{4}$/)) {
    const [day, month, year] = dateStr.split('-');
    dateStr = `${year}-${month}-${day}`;
  }

  // Compare dates
  const registrationDate = new Date(dateStr);
  const cutoffDate = new Date(cutoff);
  // Cutoff tidak valid -> pakai konstanta, jangan jatuhkan semua ke Gelombang 2.
  const batas = isNaN(cutoffDate.getTime()) ? new Date(GELOMBANG_CUTOFF_DATE) : cutoffDate;

  if (isNaN(registrationDate.getTime())) return '-';

  return registrationDate <= batas ? 'Gelombang 1' : 'Gelombang 2';
};
