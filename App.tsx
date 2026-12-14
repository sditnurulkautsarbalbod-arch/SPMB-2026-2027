import React, { useState, useEffect, useRef } from 'react';
import {
  User, MapPin, Users, Smartphone, Send, Save,
  Settings, Lock, LogOut, ExternalLink, ArrowLeft, RefreshCw,
  ChevronLeft, ChevronRight, ChevronDown, Bell, Database, Eye, EyeOff,
  Search, X, Layers, Trash2, Copy, Download, CalendarClock, Megaphone, CheckCircle2, GraduationCap
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INITIAL_STATE, OPTIONS, StudentFormData, SubmittedStudentData, NotificationSettings, INITIAL_NOTIFICATION, PesanWaSettings, getGelombang, Gelombang, DI_LUAR_GELOMBANG, statusJadwalGelombang, formatTanggalID, terapkanLainnya, validasiLainnya, HasilUjian, TesHasil, StatusAkhir, STATUS_AKHIR_LABEL, TES_UJIAN, hasilKosong } from './types';
import { TEKS_DEFAULT, terapkanTemplateJadwal } from './api/lib/teks.js';
import {
  FormSection,
  InputField,
  SelectField,
  FileInputField,
  InfoHeader,
  ConfirmDialog,
  SuccessNotification,
  UserNotificationModal,
  NotificationPreview,
  JadwalPreview,
  WajibPreview,
  SuksesPreview
} from './components/UI';

// --- CONFIGURATION ---
// Backend sekarang API Neon di /api/* (Vercel serverless). Browser tidak
// lagi memanggil Google Apps Script langsung.
const STORAGE_KEY = 'spmb_form_data';
const DASHBOARD_CACHE_KEY = 'spmb_dashboard_cache'; // Key untuk cache dashboard
const ADMIN_SESSION_KEY = 'spmb_admin_session'; // Key untuk sesi login admin
const NOTIFICATION_KEY = 'spmb_notification_settings'; // Key untuk pengaturan notifikasi
const PESAN_WA_KEY = 'spmb_pesan_wa'; // Key untuk pengaturan pesan WA
const GELOMBANG_KEY = 'spmb_gelombang'; // Key cache daftar gelombang
const TEKS_KEY = 'spmb_teks_notifikasi'; // Key untuk teks pesan pendaftar

// Warna pill/kartu gelombang berdasarkan urutan (palet kecil, berulang).
const WARNA_GELOMBANG = [
  { pill: 'bg-emerald-100 text-emerald-700', kartu: 'text-emerald-600', ikon: 'bg-emerald-50', badge: 'text-emerald-600' },
  { pill: 'bg-orange-100 text-orange-700', kartu: 'text-orange-600', ikon: 'bg-orange-50', badge: 'text-orange-600' },
  { pill: 'bg-sky-100 text-sky-700', kartu: 'text-sky-600', ikon: 'bg-sky-50', badge: 'text-sky-600' },
  { pill: 'bg-violet-100 text-violet-700', kartu: 'text-violet-600', ikon: 'bg-violet-50', badge: 'text-violet-600' },
  { pill: 'bg-rose-100 text-rose-700', kartu: 'text-rose-600', ikon: 'bg-rose-50', badge: 'text-rose-600' },
];
const ABU_GELOMBANG = { pill: 'bg-gray-100 text-gray-600', kartu: 'text-gray-600', ikon: 'bg-gray-50', badge: 'text-gray-600' };
const warnaGelombang = (nama: string, daftar: Gelombang[]) => {
  const i = daftar.findIndex(g => g.nama === nama);
  return i < 0 ? ABU_GELOMBANG : WARNA_GELOMBANG[i % WARNA_GELOMBANG.length];
};

// Sorot semua kemunculan kata kunci di satu sel teks (pencarian dashboard).
const sorotTeks = (teks: string, kata: string): React.ReactNode => {
  if (!kata.trim() || !teks) return teks || '-';
  const aman = kata.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bagian = teks.split(new RegExp(`(${aman})`, 'gi'));
  return (<>{bagian.map((p, i) => p.toLowerCase() === kata.toLowerCase()
    ? <mark key={i} className="bg-yellow-200 rounded px-0.5">{p}</mark> : p)}</>);
};

// Tautan undangan grup WA SPMB — ISI dengan tautan undangan grup
// (https://chat.whatsapp.com/...). Dipakai di teks sapaan pendaftar.
const LINK_GRUP_SPMB = 'https://chat.whatsapp.com/DyGlzWcWAuy5duzQpzoEJn';

// Nomor WA ke format internasional untuk wa.me (08... -> 62...).
const nomorWaInternasional = (no: string): string => {
  const angka = (no || '').replace(/\D/g, '');
  if (angka.startsWith('0')) return '62' + angka.slice(1);
  return angka;
};

// Teks bawaan pesan WA (dipakai bila pengaturan di tab "Pesan WA" masih
// kosong). Penanda: {nama} = nama anak, {linkGrup} = tautan grup.
const DEFAULT_WA_PESAN = `Assalamu'alaikum warahmatullahi wabarakatuh,\n\nTerima kasih telah mendaftar di SPMB SD IT Nurul Kautsar. Pendaftaran ananda {nama} sudah kami terima.\n\nSilakan bergabung ke grup SPMB SD IT Nurul Kautsar melalui tautan berikut:\n{linkGrup}\n\nTerima kasih.`;
const INITIAL_PESAN_WA: PesanWaSettings = { pesan: DEFAULT_WA_PESAN, linkGrup: LINK_GRUP_SPMB };

// Paragraf ajakan grup pada teks bawaan — dihapus bila tautan grup kosong.
const PARAGRAF_GRUP_BAWAAN = `\n\nSilakan bergabung ke grup SPMB SD IT Nurul Kautsar melalui tautan berikut:\n{linkGrup}`;

// Terapkan template pesan WA: ganti {nama} dan {linkGrup}; bila tautan grup
// kosong, paragraf ajakan bawaan ikut dihapus supaya tidak menggantung.
const terapkanTemplateWa = (template: string, namaAnak: string, linkGrup: string): string => {
  let t = (template || '').trim() || DEFAULT_WA_PESAN;
  if (!linkGrup.trim()) t = t.split(PARAGRAF_GRUP_BAWAAN).join('');
  return t.split('{nama}').join(namaAnak).split('{linkGrup}').join(linkGrup);
};

// Tautan WA pendaftar (membuka WhatsApp Web) dengan teks sapaan terisi.
const tautanWaPendaftar = (no: string, namaAnak: string, s: PesanWaSettings): string =>
  `https://wa.me/${nomorWaInternasional(no)}?text=${encodeURIComponent(terapkanTemplateWa(s.pesan, namaAnak, s.linkGrup))}`;

// CHANGE: Mengambil password dari Environment Variable (Vercel)
// Jika di Vercel tidak diset, defaultnya adalah 'admin'
const ADMIN_PASSWORD = (import.meta as any).env?.VITE_ADMIN_PASSWORD || 'admin'; 

const ITEMS_PER_PAGE = 10; // Jumlah data per halaman

// --- Views Enum ---
type ViewState = 'form' | 'login' | 'dashboard';
type AdminTab = 'data' | 'hasil' | 'notification' | 'gelombang'; // Tab di dashboard

function App() {
  // --- View State ---
  const [currentView, setCurrentView] = useState<ViewState>('form');

  // --- Form State ---
  const [formData, setFormData] = useState<StudentFormData>(INITIAL_STATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Peringatan NON-blokir: PDF besar (> 2 MB) tidak bisa dikompres,
  // jadi hanya diingatkan supaya difoto sebagai gambar bila mau cepat.
  const [peringatanPdf, setPeringatanPdf] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [formKey, setFormKey] = useState(0); 
  const isLoaded = useRef(false);

  // File objects for uploading
  const fileInputRefs = useRef<{
    fileFoto: File | null;
    fileKK: File | null;
    fileAkta: File | null;
    fileTransfer: File | null;
  }>({
    fileFoto: null, fileKK: null, fileAkta: null, fileTransfer: null
  });

  // --- Admin State ---
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [submissions, setSubmissions] = useState<SubmittedStudentData[]>([]);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);
  const [currentPage, setCurrentPage] = useState(1); // State untuk pagination
  const [adminTab, setAdminTab] = useState<AdminTab>('data'); // Tab aktif di dashboard
  const [searchQuery, setSearchQuery] = useState(''); // Kata kunci pencarian pendaftar
  const [gelombangFilter, setGelombangFilter] = useState<string>('semua');
  const [daftarGelombang, setDaftarGelombang] = useState<Gelombang[]>([]);
  const [isSavingGelombang, setIsSavingGelombang] = useState(false);
  const [hapusGelombang, setHapusGelombang] = useState<Gelombang | null>(null);

  // --- Hasil Ujian (tab dashboard) ---
  const [daftarHasil, setDaftarHasil] = useState<HasilUjian[]>([]);
  const [hasilCari, setHasilCari] = useState('');
  const [hasilFilter, setHasilFilter] = useState<'semua' | StatusAkhir | 'belum-lengkap'>('semua');
  const [hasilGelombang, setHasilGelombang] = useState<string>('semua');
  const [pratinjauPdf, setPratinjauPdf] = useState(false); // Modal pratinjau PDF hasil ujian
  const [toastPdf, setToastPdf] = useState(''); // Toast sesudah PDF terunduh
  const [hasilEdit, setHasilEdit] = useState<SubmittedStudentData | null>(null);
  const [drafHasil, setDrafHasil] = useState<HasilUjian | null>(null);
  const [menyimpanHasil, setMenyimpanHasil] = useState(false);
  const [errorHasil, setErrorHasil] = useState('');
  const [bidangTakValid, setBidangTakValid] = useState<string[]>([]);
  const hasilSearchRef = useRef<HTMLInputElement>(null);
  const skorPertamaRef = useRef<HTMLInputElement>(null);
  // Kotak catatan penguji: mulai 48px (= tinggi kotak Nilai), membesar
  // sendiri sampai 280px mengikuti ketikan. rows=1 supaya ukuran awal
  // dihitung dari 1 baris, bukan bawaan browser 2 baris.
  const catatanRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const sesuaikanCatatan = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 48), 280)}px`;
    el.style.overflowY = el.scrollHeight > 280 ? 'auto' : 'hidden';
  };
  const sesuaikanSemuaCatatan = () => {
    Object.values(catatanRefs.current).forEach(sesuaikanCatatan);
  };
  const [hapusPendaftar, setHapusPendaftar] = useState<SubmittedStudentData | null>(null);
  const [menghapusPendaftar, setMenghapusPendaftar] = useState(false);
  const [tampilkanHapusSemua, setTampilkanHapusSemua] = useState(false);
  const [ketikHapusSemua, setKetikHapusSemua] = useState('');
  const [passwordHapusSemua, setPasswordHapusSemua] = useState('');
  const [menghapusSemua, setMenghapusSemua] = useState(false);
  const [errorHapusSemua, setErrorHapusSemua] = useState('');
  const [tampilkanDuplikat, setTampilkanDuplikat] = useState(false);
  const [memeriksaDuplikat, setMemeriksaDuplikat] = useState(false);
  const [ringkasanTerbuka, setRingkasanTerbuka] = useState(false); // Tabel ringkasan tertutup secara bawaan

  // Section lipat di tab Manajemen Notifikasi — semua tertutup secara bawaan
  const [notifTerbuka, setNotifTerbuka] = useState(false);
  const [kunciTerbuka, setKunciTerbuka] = useState(false);
  const [wajibTerbuka, setWajibTerbuka] = useState(false);
  const [suksesTerbuka, setSuksesTerbuka] = useState(false);
  const [pesanWaTerbuka, setPesanWaTerbuka] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // --- Notification State ---
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(INITIAL_NOTIFICATION);
  const [pesanWa, setPesanWa] = useState<PesanWaSettings>(INITIAL_PESAN_WA);
  const [isSavingPesanWa, setIsSavingPesanWa] = useState(false);
  const [showUserNotification, setShowUserNotification] = useState(false);
  const [isFormBlocked, setIsFormBlocked] = useState(false);

  // --- Teks Pesan Pendaftar (kunci jadwal, WAJIB DIBACA!, sukses) ---
  // Diatur admin dari tab Notifikasi; kosong = teks bawaan (TEKS_DEFAULT).
  const [teksNotifikasi, setTeksNotifikasi] = useState<Record<string, string>>({ ...TEKS_DEFAULT });
  const [isSavingTeks, setIsSavingTeks] = useState(false);
  // Satu teks efektif: simpanan bila tidak kosong, kalau tidak teks bawaan.
  const teks = (kunci: string): string => {
    const v = (teksNotifikasi[kunci] || '').trim();
    return v ? teksNotifikasi[kunci] : TEKS_DEFAULT[kunci as keyof typeof TEKS_DEFAULT];
  };

  // Kunci pendaftaran mengikuti jadwal gelombang (tanggal lokal browser).
  // Notifikasi efektif: manual (bila aktif) menang atas pesan otomatis jadwal.
  const tglHariIni = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  })();
  const jadwalGelombang = statusJadwalGelombang(daftarGelombang, tglHariIni, teks('jadwal_buka'), teks('jadwal_tutup'));
  // Contoh untuk preview pesan kunci jadwal: gelombang berikutnya (bila
  // ada), kalau tidak pakai Gelombang 1 / 14 Desember 2026.
  const gelombangBerikutnya = daftarGelombang
    .filter((w) => w.tanggalMulai && w.tanggalMulai > tglHariIni)
    .sort((a, b) => (a.tanggalMulai! < b.tanggalMulai! ? -1 : 1))[0];
  const contohPesanBuka = gelombangBerikutnya
    ? terapkanTemplateJadwal(teks('jadwal_buka'), gelombangBerikutnya.nama, formatTanggalID(gelombangBerikutnya.tanggalMulai))
    : terapkanTemplateJadwal(teks('jadwal_buka'), 'Gelombang 1', '14 Desember 2026');
  const notifikasiEfektif: NotificationSettings = notificationSettings.isActive
    ? notificationSettings
    : !jadwalGelombang.terbuka
      ? { isActive: true, type: 'blocking', title: 'Pendaftaran Ditutup', message: jadwalGelombang.pesan }
      : INITIAL_NOTIFICATION;
  // Teks overlay saat form terkunci: alasan kuncinya (jadwal didahulukan).
  const pesanOverlay = !jadwalGelombang.terbuka
    ? jadwalGelombang.pesan
    : notificationSettings.isActive && notificationSettings.message
      ? notificationSettings.message
      : 'Silakan tunggu informasi lebih lanjut.';

  // --- Effects ---
  
  // 1. Check Login Session on Mount
  useEffect(() => {
    const isLoggedIn = localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
    if (isLoggedIn) {
      setCurrentView('dashboard');
    }
  }, []);

  // Shortcut "/" fokus ke kolom pencarian (tab Data Pendaftar / Hasil Ujian).
  useEffect(() => {
    if (currentView !== 'dashboard' || (adminTab !== 'data' && adminTab !== 'hasil')) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      e.preventDefault();
      (adminTab === 'hasil' ? hasilSearchRef.current : searchInputRef.current)?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentView, adminTab]);

  // 2. Load Form Draft
  useEffect(() => {
    const savedData = localStorage.getItem(STORAGE_KEY);
    if (savedData) {
      try {
        const parsedData = JSON.parse(savedData);
        setFormData({ ...INITIAL_STATE, ...parsedData });
      } catch (e) {
        console.error("Failed to parse saved data", e);
      }
    }
    isLoaded.current = true;
  }, []);

  // 3. Save Draft on Change
  useEffect(() => {
    if (isLoaded.current && currentView === 'form') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(formData));
    }
  }, [formData, currentView]);

  // 4. Load Dashboard Data
  useEffect(() => {
    if (currentView === 'dashboard') {
      // a. Coba load dari LocalStorage dulu (Cache Data)
      const cachedData = localStorage.getItem(DASHBOARD_CACHE_KEY);
      if (cachedData) {
        try {
          const parsedCache = JSON.parse(cachedData);
          if (Array.isArray(parsedCache)) {
            setSubmissions(parsedCache);
          }
        } catch (e) {
          console.error("Gagal load cache dashboard", e);
        }
      }

      // b. Fetch data terbaru dari server
      fetchSubmissions();
      fetchHasilUjian();
    }
  }, [currentView]);

  // 5. Load Notification Settings + Gelombang + Pesan WA + Teks Pesan dari Server
  useEffect(() => {
    fetchNotificationSettings();
    fetchGelombang();
    fetchPesanWa();
    fetchTeksNotifikasi();
  }, []);

  // 6. Show Notification Modal on Form View. Kunci ikut jadwal gelombang;
  // notifikasi manual (bila aktif) tetap ditampilkan seperti sekarang.
  useEffect(() => {
    if (currentView === 'form') {
      const kunciJadwal = !statusJadwalGelombang(daftarGelombang, tglHariIni, teks('jadwal_buka'), teks('jadwal_tutup')).terbuka;
      if (notificationSettings.isActive) {
        setShowUserNotification(true);
        setIsFormBlocked(notificationSettings.type === 'blocking' || kunciJadwal);
      } else if (kunciJadwal) {
        setShowUserNotification(true);
        setIsFormBlocked(true);
      } else {
        // Reset states when notification is disabled
        setShowUserNotification(false);
        setIsFormBlocked(false);
      }
    }
  }, [currentView, notificationSettings, daftarGelombang]);

  // --- Helpers ---

  // Batas kompres gambar: 1 MB per file. Gambar dikompres di browser
  // supaya unggahan ringan; PDF dilewatkan apa adanya (maks. 10 MB)
  // karena diunggah langsung ke Storage, bukan lewat body Vercel.
  const BATAS_KIRIM_GAMBAR = 1024 * 1024; // 1 MB per file

  // Kompres gambar via canvas. Foto 1280px, dokumen (KK/akta/bukti) 1600px
  // supaya teks tetap terbaca. PNG dipertahankan di percobaan pertama;
  // percobaan kedua (paksaJpeg) menjamin ukuran turun. Gagal baca/encode
  // -> kembalikan file asli, jangan gagalkan pengiriman.
  // shortcut: file yang dimensinya sudah kecil & ukurannya <= 1 MB dipakai apa adanya.
  const kompresGambar = (
    file: File,
    maxDim: number,
    quality = 0.8,
    paksaJpeg = false
  ): Promise<File> => {
    // PDF tidak bisa dikompres via canvas — lewatkan apa adanya.
    if (file.type === 'application/pdf') return Promise.resolve(file);
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const skala = Math.min(1, maxDim / Math.max(img.width, img.height));
        const lebar = Math.max(1, Math.round(img.width * skala));
        const tinggi = Math.max(1, Math.round(img.height * skala));
        if (skala === 1 && file.size <= BATAS_KIRIM_GAMBAR && !paksaJpeg) {
          resolve(file);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = lebar;
        canvas.height = tinggi;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(file); return; }
        ctx.drawImage(img, 0, 0, lebar, tinggi);
        const mime = paksaJpeg || file.type !== 'image/png' ? 'image/jpeg' : 'image/png';
        canvas.toBlob((blob) => {
          if (!blob) { resolve(file); return; }
          const nama = mime === 'image/jpeg'
            ? file.name.replace(/\.(png|webp|gif|bmp)$/i, '.jpg')
            : file.name;
          resolve(new File([blob], nama, { type: blob.type, lastModified: Date.now() }));
        }, mime, quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  };

  // Fetch Notification Settings dari Neon (/api/notifikasi — sumber
  // kebenaran tunggal; GAS tidak lagi dipakai untuk notifikasi).
  const fetchNotificationSettings = async () => {
    try {
      const response = await fetch('/api/notifikasi');

      const responseText = await response.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.warn("Notification response is not JSON:", responseText);
        return;
      }

      if (data.result === 'success' && data.notification) {
        setNotificationSettings(data.notification);
        // Also cache to localStorage
        localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(data.notification));
      }
    } catch (error) {
      console.error("Error fetching notification settings:", error);
      // Fallback to localStorage
      const savedNotification = localStorage.getItem(NOTIFICATION_KEY);
      if (savedNotification) {
        try {
          const parsed = JSON.parse(savedNotification);
          setNotificationSettings(parsed);
        } catch (e) {
          console.error("Gagal load notification settings from cache", e);
        }
      }
    }
  };

  // Fetch Pengaturan Pesan WA dari Neon (/api/pesan-wa). Kosong di server
  // = pakai teks bawaan (INITIAL_PESAN_WA) supaya tautan WA tetap jalan.
  const fetchPesanWa = async () => {
    try {
      const response = await fetch('/api/pesan-wa');
      const data = await response.json();
      if (data.result === 'success' && data.pesanWa) {
        const s: PesanWaSettings = {
          pesan: data.pesanWa.pesan || INITIAL_PESAN_WA.pesan,
          linkGrup: data.pesanWa.linkGrup || INITIAL_PESAN_WA.linkGrup,
        };
        setPesanWa(s);
        localStorage.setItem(PESAN_WA_KEY, JSON.stringify(s));
      }
    } catch (error) {
      console.error("Error fetching pesan WA:", error);
      const cache = localStorage.getItem(PESAN_WA_KEY);
      if (cache) {
        try {
          setPesanWa(JSON.parse(cache));
        } catch (e) {
          console.error("Gagal load pesan WA dari cache", e);
        }
      }
    }
  };

  // Fetch teks pesan pendaftar dari Neon (/api/notifikasi — digabung di
  // endpoint ini; endpoint terpisah membuat deploy Vercel gagal).
  // Kosong di server = pakai teks bawaan (TEKS_DEFAULT).
  const fetchTeksNotifikasi = async () => {
    try {
      const response = await fetch('/api/notifikasi');
      const data = await response.json();
      if (data.result === 'success' && data.teks) {
        const s: Record<string, string> = { ...TEKS_DEFAULT };
        for (const k of Object.keys(TEKS_DEFAULT)) {
          if ((data.teks[k] || '').trim()) s[k] = data.teks[k];
        }
        setTeksNotifikasi(s);
        localStorage.setItem(TEKS_KEY, JSON.stringify(s));
      }
    } catch (error) {
      console.error("Error fetching teks notifikasi:", error);
      const cache = localStorage.getItem(TEKS_KEY);
      if (cache) {
        try {
          setTeksNotifikasi(JSON.parse(cache));
        } catch (e) {
          console.error("Gagal load teks notifikasi dari cache", e);
        }
      }
    }
  };

  // Fetch daftar gelombang dari Neon (/api/gelombang).
  const fetchGelombang = async () => {
    try {
      const response = await fetch('/api/gelombang');
      const data = JSON.parse(await response.text());
      if (data.result === 'success' && Array.isArray(data.gelombang)) {
        setDaftarGelombang(data.gelombang);
        localStorage.setItem(GELOMBANG_KEY, JSON.stringify(data.gelombang));
      }
    } catch (error) {
      console.error("Error fetching gelombang:", error);
      // Fallback ke cache; bila tidak ada, klasifikasi pakai fallback cut-off lama.
      const cache = localStorage.getItem(GELOMBANG_KEY);
      if (cache) {
        try {
          const parsed = JSON.parse(cache);
          if (Array.isArray(parsed)) setDaftarGelombang(parsed);
        } catch (e) {
          console.error("Gagal load gelombang dari cache", e);
        }
      }
    }
  };

  const fetchSubmissions = async () => {
    setIsLoadingDashboard(true);
    try {
      console.log("Fetching dashboard data...");
      const response = await fetch('/api/pendaftar', {
        headers: { 'x-admin-password': ADMIN_PASSWORD },
      });
      
      const responseText = await response.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.warn("Response is not JSON:", responseText);
        // Jika response HTML (biasanya halaman login Google atau error script), hentikan
        return;
      }
      
      console.log("Dashboard Data Received:", data);

      let finalData: SubmittedStudentData[] = [];

      // Handle jika data dibungkus object { data: [...] } atau array langsung [...]
      if (Array.isArray(data)) {
        finalData = data;
      } else if (data && Array.isArray(data.data)) {
        finalData = data.data;
      } else if (data && data.result === 'error') {
         console.error("Script Error:", data.message);
         return;
      }

      if (finalData.length > 0) {
        // FILTERISASI PENTING:
        // Filter data yang memiliki ID dan Nama Lengkap untuk membuang baris kosong (Ghost Rows)
        // Ini mengatasi bug di mana Google Sheet membaca 1000 baris kosong sebagai data
        const validData = finalData.filter(item => 
          item.id && 
          item.namaLengkap && 
          String(item.namaLengkap).trim() !== ""
        );

        setSubmissions(validData);
        localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(validData));
      } else {
        setSubmissions([]); // Pastikan kosong jika array empty
        console.log("Data array is empty.");
      }
      
    } catch (error) {
      console.error("Error fetching data:", error);
      alert("Gagal mengambil data terbaru. Cek koneksi atau coba lagi nanti.");
    } finally {
      setIsLoadingDashboard(false);
    }
  };

  // Unduh Excel data pendaftar. Endpoint-nya sekarang terkunci kata
  // sandi admin (header x-admin-password), jadi unduhan diambil lewat
  // fetch + blob, bukan tautan <a> biasa.
  const unduhExcel = async () => {
    try {
      const response = await fetch('/api/pendaftar?format=xlsx', {
        headers: { 'x-admin-password': ADMIN_PASSWORD },
      });
      if (!response.ok) throw new Error('Gagal mengunduh Excel.');
      const blob = await response.blob();
      const nama = (response.headers.get('Content-Disposition') || '')
        .match(/filename="([^"]+)"/)?.[1] || 'Data-Pendaftar-SPMB.xlsx';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nama;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(e.message || 'Gagal mengunduh Excel.');
    }
  };

  // --- Hasil Ujian: muat + simpan ---
  // GET /api/pendaftar?hasil=1 — satu baris per pendaftar (Neon).
  const fetchHasilUjian = async () => {
    try {
      const response = await fetch('/api/pendaftar?hasil=1', {
        headers: { 'x-admin-password': ADMIN_PASSWORD },
      });
      const data = await response.json().catch(() => []);
      if (Array.isArray(data)) setDaftarHasil(data as HasilUjian[]);
    } catch (e) {
      console.error('Gagal memuat hasil ujian:', e);
    }
  };

  const hasilUntuk = (pendaftarId: string | number): HasilUjian | undefined =>
    daftarHasil.find((h) => String(h.pendaftarId) === String(pendaftarId));

  const KUNCI_TES = ['menulis', 'wawancaraMurid', 'wawancaraOrtu'] as const;

  const jumlahTesTerisi = (h?: HasilUjian): number =>
    h ? KUNCI_TES.filter((k) => h[k].nilai !== null && h[k].nilai !== undefined).length : 0;

  // Rata-rata nilai tes yang sudah diisi saja, 1 desimal; '—' bila kosong.
  // Hanya tampil — tidak disimpan.
  const rataRataDraf = (d: HasilUjian): string => {
    const nilai = KUNCI_TES.map((k) => d[k].nilai).filter((n): n is number => n !== null && n !== undefined);
    if (!nilai.length) return '—';
    return String(Math.round((nilai.reduce((a, b) => a + b, 0) / nilai.length) * 10) / 10);
  };

  // Warna badge status akhir (palet aplikasi: hijau/kuning/merah/abu).
  const KELAS_STATUS_AKHIR: Record<StatusAkhir, string> = {
    belum: 'bg-gray-100 text-gray-600',
    diterima: 'bg-green-100 text-green-700',
    cadangan: 'bg-amber-100 text-amber-700',
    ditolak: 'bg-red-100 text-red-700',
  };

  // Warna pilihan radio status saat terpilih (border + latar senada badge).
  const KELAS_RADIO_STATUS: Record<StatusAkhir, string> = {
    belum: 'border-gray-500 bg-gray-100 text-gray-700',
    diterima: 'border-green-500 bg-green-50 text-green-700',
    cadangan: 'border-amber-500 bg-amber-50 text-amber-700',
    ditolak: 'border-red-500 bg-red-50 text-red-700',
  };

  // Sel satu tes: "85 /100" + catatan penuh, atau "Belum dites".
  const selTes = (h: HasilUjian | undefined, kunci: 'menulis' | 'wawancaraMurid' | 'wawancaraOrtu') => {
    const t = h?.[kunci];
    if (!t || t.nilai === null || t.nilai === undefined) {
      return <span className="italic text-gray-400 text-[13px]">Belum dites</span>;
    }
    return (
      <div>
        <div className="font-extrabold text-gray-800 text-[19px] leading-tight">{t.nilai}<span className="text-xs font-semibold text-gray-400"> /100</span></div>
        {t.catatan && <div className="text-xs text-gray-500 mt-0.5">{t.catatan}</div>}
      </div>
    );
  };

  // Tiga titik progres + "x dari 3 tes terisi".
  const progresTes = (terisi: number) => (
    <span className="inline-flex items-center gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className={`w-2 h-2 rounded-full ${i < terisi ? 'bg-primary' : 'bg-gray-200'}`} />
      ))}
    </span>
  );

  // Ringkasan tab Hasil Ujian (dihitung dari pendaftar + hasil tersimpan),
  // dibatasi ke gelombang yang dipilih di dropdown (2A).
  const hasilGelombangPool = submissions.filter((s) => hasilGelombang === 'semua' || getGelombang(s.tanggalPendaftaran, daftarGelombang) === hasilGelombang);
  const idPoolHasil = new Set(hasilGelombangPool.map((s) => String(s.id)));
  const hasilRingkasan = {
    total: hasilGelombangPool.length,
    lengkap: hasilGelombangPool.filter((s) => jumlahTesTerisi(hasilUntuk(s.id)) === 3).length,
    diterima: daftarHasil.filter((h) => idPoolHasil.has(String(h.pendaftarId)) && h.statusAkhir === 'diterima').length,
    cadangan: daftarHasil.filter((h) => idPoolHasil.has(String(h.pendaftarId)) && h.statusAkhir === 'cadangan').length,
    ditolak: daftarHasil.filter((h) => idPoolHasil.has(String(h.pendaftarId)) && h.statusAkhir === 'ditolak').length,
  };

  // Baris hasil setelah cari + filter status.
  const CHIP_HASIL: { id: 'semua' | StatusAkhir | 'belum-lengkap'; label: string }[] = [
    { id: 'semua', label: 'Semua' },
    { id: 'diterima', label: 'Diterima' },
    { id: 'cadangan', label: 'Cadangan' },
    { id: 'ditolak', label: 'Tidak Diterima' },
    { id: 'belum', label: 'Belum Diputuskan' },
    { id: 'belum-lengkap', label: 'Tes Belum Lengkap' },
  ];
  const hasilTersaring: { s: SubmittedStudentData; h?: HasilUjian }[] = submissions
    .map((s) => ({ s, h: hasilUntuk(s.id) }))
    .filter(({ s, h }) => {
      if (hasilGelombang !== 'semua' && getGelombang(s.tanggalPendaftaran, daftarGelombang) !== hasilGelombang) return false;
      const q = hasilCari.trim().toLowerCase();
      if (q && !(s.namaLengkap.toLowerCase().includes(q) || String(s.id).toLowerCase().includes(q))) return false;
      if (hasilFilter === 'semua') return true;
      if (hasilFilter === 'belum-lengkap') return jumlahTesTerisi(h) < 3;
      return (h?.statusAkhir ?? 'belum') === hasilFilter;
    });

  // Unduh PDF hasil ujian (1A/2A/3A): isinya = baris terfilter yang sama persis
  // dengan tabel (gelombang -> chip status -> pencarian); dibuat di browser
  // dengan jsPDF, tanpa perubahan server. Rata-rata memakai rataRataDraf
  // (rerata tes yang sudah diisi, 1 desimal) seperti panel Isi Hasil.
  const SLUG_STATUS_PDF: Record<'semua' | StatusAkhir | 'belum-lengkap', string> = {
    semua: 'semua-status',
    diterima: 'diterima',
    cadangan: 'cadangan',
    ditolak: 'tidak-diterima',
    belum: 'belum-diputuskan',
    'belum-lengkap': 'tes-belum-lengkap',
  };
  const LABEL_STATUS_PDF: Record<'semua' | StatusAkhir | 'belum-lengkap', string> = {
    semua: 'Semua Status',
    diterima: 'Diterima',
    cadangan: 'Cadangan',
    ditolak: 'Tidak Diterima',
    belum: 'Belum Diputuskan',
    'belum-lengkap': 'Tes Belum Lengkap',
  };
  const namaFilePdfHasil = (): string => {
    const bagian = ['hasil-ujian'];
    if (hasilGelombang !== 'semua') bagian.push(hasilGelombang.toLowerCase().replace(/\s+/g, '-'));
    bagian.push(SLUG_STATUS_PDF[hasilFilter]);
    return `${bagian.join('-')}.pdf`;
  };
  const tanggalUnduhPdf = (): string =>
    new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const barisPdfHasil = () =>
    hasilTersaring.map(({ s, h }, i) => ({
      no: i + 1,
      nama: s.namaLengkap,
      nomor: String(s.id),
      gelombang: getGelombang(s.tanggalPendaftaran, daftarGelombang),
      menulis: h?.menulis.nilai ?? '—',
      wawancaraMurid: h?.wawancaraMurid.nilai ?? '—',
      wawancaraOrtu: h?.wawancaraOrtu.nilai ?? '—',
      rataRata: h ? rataRataDraf(h) : '—',
      status: STATUS_AKHIR_LABEL[h?.statusAkhir ?? 'belum'],
    }));
  const unduhPdfHasil = () => {
    const baris = barisPdfHasil();
    if (!baris.length) return;
    const namaFile = namaFilePdfHasil();
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(`Hasil Ujian — ${LABEL_STATUS_PDF[hasilFilter]}`, 148.5, 14, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('SPMB SD IT Nurul Kautsar · Tahun Ajaran 2026/2027', 148.5, 21, { align: 'center' });
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(`${hasilGelombang === 'semua' ? 'Semua Gelombang' : hasilGelombang} · Diunduh ${tanggalUnduhPdf()} · ${baris.length} pendaftar`, 148.5, 27, { align: 'center' });
    doc.setTextColor(0);
    autoTable(doc, {
      startY: 31,
      head: [['No', 'Nama', 'No. Pendaftaran', 'Gelombang', 'Tes 1', 'Tes 2', 'Tes 3', 'Rata-rata', 'Status Akhir']],
      body: baris.map((b) => [b.no, b.nama, b.nomor, b.gelombang, b.menulis, b.wawancaraMurid, b.wawancaraOrtu, b.rataRata, b.status]),
      foot: [[{ content: `Total: ${baris.length} pendaftar`, colSpan: 9 }]],
      styles: { font: 'helvetica', fontSize: 9 },
      headStyles: { fillColor: [4, 120, 87], fontSize: 9 },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        4: { halign: 'center', cellWidth: 16 },
        5: { halign: 'center', cellWidth: 16 },
        6: { halign: 'center', cellWidth: 16 },
        7: { halign: 'center', cellWidth: 18 },
      },
    });
    const totalHalaman = doc.getNumberOfPages();
    for (let i = 1; i <= totalHalaman; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Halaman ${i} dari ${totalHalaman}`, 148.5, 200, { align: 'center' });
    }
    doc.save(namaFile);
    setPratinjauPdf(false);
    setToastPdf(`PDF terunduh: ${namaFile} (${baris.length} pendaftar)`);
    window.setTimeout(() => setToastPdf(''), 3200);
  };

  const bukaHasilEdit = (s: SubmittedStudentData) => {
    setHasilEdit(s);
    setDrafHasil(hasilUntuk(s.id) ?? hasilKosong(String(s.id)));
    setErrorHasil('');
    setBidangTakValid([]);
  };

  const tutupHasilEdit = () => {
    setHasilEdit(null);
    setDrafHasil(null);
    setErrorHasil('');
    setBidangTakValid([]);
  };

  // POST /api/pendaftar {aksi:'simpan-hasil'} — nilai kosong = belum dites,
  // nilai terisi dibulatkan ke bilangan bulat (seperti mock) lalu divalidasi.
  const simpanHasilUjian = async () => {
    if (!hasilEdit || !drafHasil) return;
    const bersih: HasilUjian = {
      ...drafHasil,
      menulis: { nilai: drafHasil.menulis.nilai === null ? null : Math.round(drafHasil.menulis.nilai), catatan: drafHasil.menulis.catatan.trim() },
      wawancaraMurid: { nilai: drafHasil.wawancaraMurid.nilai === null ? null : Math.round(drafHasil.wawancaraMurid.nilai), catatan: drafHasil.wawancaraMurid.catatan.trim() },
      wawancaraOrtu: { nilai: drafHasil.wawancaraOrtu.nilai === null ? null : Math.round(drafHasil.wawancaraOrtu.nilai), catatan: drafHasil.wawancaraOrtu.catatan.trim() },
    };
    const takValid = KUNCI_TES.filter((k) => {
      const n = bersih[k].nilai;
      return n !== null && (!Number.isInteger(n) || n < 0 || n > 100);
    });
    if (takValid.length) {
      setBidangTakValid(takValid as string[]);
      setErrorHasil('Ada nilai di luar rentang 0–100. Periksa lagi ya.');
      return;
    }
    setBidangTakValid([]);
    setErrorHasil('');
    setMenyimpanHasil(true);
    try {
      const response = await fetch('/api/pendaftar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aksi: 'simpan-hasil',
          password: ADMIN_PASSWORD,
          pendaftar_id: String(hasilEdit.id),
          menulis_nilai: bersih.menulis.nilai,
          menulis_catatan: bersih.menulis.catatan,
          wawancara_murid_nilai: bersih.wawancaraMurid.nilai,
          wawancara_murid_catatan: bersih.wawancaraMurid.catatan,
          wawancara_ortu_nilai: bersih.wawancaraOrtu.nilai,
          wawancara_ortu_catatan: bersih.wawancaraOrtu.catatan,
          status_akhir: bersih.statusAkhir,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gagal menyimpan hasil ujian.');
      setDaftarHasil((prev) => {
        const ada = prev.some((h) => String(h.pendaftarId) === String(data.pendaftarId));
        return ada
          ? prev.map((h) => (String(h.pendaftarId) === String(data.pendaftarId) ? (data as HasilUjian) : h))
          : [...prev, data as HasilUjian];
      });
      const nama = hasilEdit.namaLengkap;
      tutupHasilEdit();
      alert(`Hasil ujian ${nama} tersimpan.`);
    } catch (e: any) {
      setErrorHasil(e.message || 'Gagal menyimpan hasil ujian. Silakan coba lagi.');
    } finally {
      setMenyimpanHasil(false);
    }
  };

  // Ubah satu field tes di draf panel (nilai/catatan per tes).
  const ubahTes = (kunci: 'menulis' | 'wawancaraMurid' | 'wawancaraOrtu', patch: Partial<TesHasil>) => {
    setDrafHasil((d) => {
      if (!d) return d;
      const salin: HasilUjian = { ...d, menulis: { ...d.menulis }, wawancaraMurid: { ...d.wawancaraMurid }, wawancaraOrtu: { ...d.wawancaraOrtu } };
      salin[kunci] = { ...salin[kunci], ...patch };
      return salin;
    });
  };

  // Tutup panel hasil dengan Escape + fokus ke kolom nilai pertama saat dibuka.
  useEffect(() => {
    if (!hasilEdit) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') tutupHasilEdit(); };
    window.addEventListener('keydown', onKey);
    skorPertamaRef.current?.focus();
    // Jangan ukur saat mount: lebar panel belum final (terukur ~26px),
    // placeholder terlipat berbaris-baris dan scrollHeight terbaca besar.
    // Ukur satu frame kemudian, saat layout sudah final.
    const raf = requestAnimationFrame(sesuaikanSemuaCatatan);
    window.addEventListener('resize', sesuaikanSemuaCatatan);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', sesuaikanSemuaCatatan);
    };
  }, [hasilEdit]);

  // --- Hapus Pendaftar (dashboard) ---
  // DELETE /api/pendaftar/[id]: Neon + Storage + Sheet/Drive via GAS.
  // Bila GAS gagal (belum diperbarui), baris tetap hilang dari dashboard
  // dan pengguna diberi tahu apa yang belum ikut terhapus.
  const hapusPendaftarSubmit = async () => {
    if (!hapusPendaftar) return;
    setMenghapusPendaftar(true);
    try {
      const response = await fetch(`/api/pendaftar/${hapusPendaftar.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': ADMIN_PASSWORD },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gagal menghapus pendaftar.');
      setSubmissions(prev => prev.filter(s => String(s.id) !== String(hapusPendaftar.id)));
      setDaftarHasil(prev => prev.filter(h => String(h.pendaftarId) !== String(hapusPendaftar.id)));
      setHapusPendaftar(null);
      if (data.gas === 'gagal') {
        alert(`Pendaftar terhapus dari dashboard, tetapi Sheet/Drive belum ikut terhapus: ${data.gas_error || 'GAS belum diperbarui.'}`);
      }
    } catch (e: any) {
      alert(`Gagal menghapus pendaftar: ${e.message || 'Silakan coba lagi.'}`);
    } finally {
      setMenghapusPendaftar(false);
    }
  };

  // --- Hapus Semua Pendaftar (dashboard) ---
  // DELETE /api/pendaftar: Neon + Storage + Sheet/Drive via GAS.
  // Modal meminta ketik HAPUS SEMUA + password login; kata sandi juga
  // diperiksa server-side (401 bila salah) sebelum ada baris disentuh.
  const tutupHapusSemua = () => {
    setTampilkanHapusSemua(false);
    setKetikHapusSemua('');
    setPasswordHapusSemua('');
    setErrorHapusSemua('');
  };
  const hapusSemuaSubmit = async () => {
    if (ketikHapusSemua !== 'HAPUS SEMUA' || !passwordHapusSemua) return;
    if (passwordHapusSemua !== ADMIN_PASSWORD) {
      setErrorHapusSemua('Password login salah.');
      return;
    }
    setErrorHapusSemua('');
    setMenghapusSemua(true);
    try {
      const response = await fetch('/api/pendaftar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordHapusSemua }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gagal menghapus semua pendaftar.');
      const jumlah = data.dihapus ?? submissions.length;
      setSubmissions([]);
      setDaftarHasil([]);
      tutupHapusSemua();
      alert(`Semua data pendaftar berhasil dihapus (${jumlah} pendaftar).`);
    } catch (e: any) {
      setErrorHapusSemua(e.message || 'Gagal menghapus semua pendaftar. Silakan coba lagi.');
    } finally {
      setMenghapusSemua(false);
    }
  };

  // --- Form Handlers ---
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, files } = e.target;
    if (files && files[0]) {
      const file = files[0];
      
      // VALIDASI TIPE FILE: HARUS GAMBAR ATAU PDF
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        setErrors(prev => ({ ...prev, [name]: 'File harus berupa gambar atau PDF (JPG, PNG, PDF)' }));
        setPeringatanPdf(prev => { const n = { ...prev }; delete n[name]; return n; });
        e.target.value = ''; // Reset input
        return;
      }

      // 10MB limit for GAS reliability
      if (file.size > 10 * 1024 * 1024) {
        setErrors(prev => ({ ...prev, [name]: 'Ukuran file maksimal 10MB' }));
        setPeringatanPdf(prev => { const n = { ...prev }; delete n[name]; return n; });
        e.target.value = ''; 
        return;
      }

      // PDF besar tidak bisa dikompres di browser — hanya peringatan,
      // kirim tetap jalan. Di atas 2 MB, sarankan foto sebagai gambar.
      if (file.type === 'application/pdf' && file.size > 2 * 1024 * 1024) {
        const mb = (file.size / 1024 / 1024).toFixed(1).replace('.', ',');
        setPeringatanPdf(prev => ({ ...prev, [name]: `PDF ini ${mb} MB — pengiriman akan lama. Lebih cepat kalau dokumen difoto sebagai gambar (JPG/PNG).` }));
      } else {
        setPeringatanPdf(prev => { const n = { ...prev }; delete n[name]; return n; });
      }
      
      // Store file object in ref
      fileInputRefs.current = {
        ...fileInputRefs.current,
        [name]: file
      };

      if (errors[name]) {
        setErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors[name];
          return newErrors;
        });
      }
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    const requiredFields: (keyof StudentFormData)[] = [
      'namaLengkap', 'jenisKelamin', 'nisn', 'asalSekolah', 'alamatAsalSekolah', 'nik', 'noKK', 'tempatLahir', 'tanggalLahir',
      'alamatJalan', 'desaKelurahan', 'kecamatan', 'tempatTinggal', 'modaTransportasi',
      'anakKeberapa', 'jumlahSaudara', 'tinggiBadan', 'beratBadan', 'jarakSekolah',
      'namaAyah', 'nikAyah', 'tanggalLahirAyah', 'pendidikanAyah', 'pekerjaanAyah', 'penghasilanAyah',
      'namaIbu', 'nikIbu', 'tanggalLahirIbu', 'pendidikanIbu', 'pekerjaanIbu', 'penghasilanIbu',
      'noWhatsapp', 'email'
    ];

    requiredFields.forEach(field => {
      if (!formData[field]) {
        newErrors[field] = 'Wajib diisi';
      }
    });

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Format email tidak valid';
    }

    // Opsi "Lainnya" wajib diisi teks ketikannya
    Object.assign(newErrors, validasiLainnya(formData));

    // Validate files presence
    if (!fileInputRefs.current.fileFoto) newErrors.fileFoto = 'Wajib upload';
    if (!fileInputRefs.current.fileKK) newErrors.fileKK = 'Wajib upload';
    if (!fileInputRefs.current.fileAkta) newErrors.fileAkta = 'Wajib upload';
    if (!fileInputRefs.current.fileTransfer) newErrors.fileTransfer = 'Wajib upload';
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const onPreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      setShowConfirm(true);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const onFinalSubmit = async () => {
    setIsSubmitting(true);
    
    try {
      // 1. Siapkan tiap file: gambar dikompres (maks. 1 MB), PDF
      // dilewatkan apa adanya (maks. 10 MB — cap input saat lampirkan).
      // Berkas TIDAK lagi diubah ke base64 di sini.
      const processFile = async (file: File, maxDim: number): Promise<File> => {
        if (file.type === 'application/pdf') return file;
        let hasil = await kompresGambar(file, maxDim);
        if (hasil.size > BATAS_KIRIM_GAMBAR) {
          hasil = await kompresGambar(hasil, 1000, 0.6, true);
        }
        if (hasil.size > BATAS_KIRIM_GAMBAR) {
          throw new Error(`File ${file.name} masih di atas 1 MB setelah dikompresi. Coba foto ulang.`);
        }
        return hasil;
      };

      const FILE_FIELDS = ['fileFoto', 'fileKK', 'fileAkta', 'fileTransfer'] as const;
      const fileSiap: Record<string, File> = {};
      if (fileInputRefs.current.fileFoto) fileSiap.fileFoto = await processFile(fileInputRefs.current.fileFoto, 1280);
      if (fileInputRefs.current.fileKK) fileSiap.fileKK = await processFile(fileInputRefs.current.fileKK, 1600);
      if (fileInputRefs.current.fileAkta) fileSiap.fileAkta = await processFile(fileInputRefs.current.fileAkta, 1600);
      if (fileInputRefs.current.fileTransfer) fileSiap.fileTransfer = await processFile(fileInputRefs.current.fileTransfer, 1600);

      // 2. Unggah langsung ke Neon Storage: minta URL unggah bertanda
      // dari API, lalu PUT tiap file dari browser (tanpa lewat body
      // Vercel yang dibatasi ~4,5 MB). Baru setelah itu kirim datanya.
      const presignRes = await fetch('/api/daftar', {
        method: 'POST',
        body: JSON.stringify({
          aksi: 'presign',
          files: FILE_FIELDS.map((f) => ({
            field: f,
            mime: fileSiap[f].type,
            name: fileSiap[f].name,
            size: fileSiap[f].size,
          })),
        }),
        headers: { 'Content-Type': 'application/json' },
      });
      const presignText = await presignRes.text();
      let presignData: any = null;
      try { presignData = JSON.parse(presignText); } catch { /* bukan JSON */ }
      if (!presignRes.ok || !presignData || presignData.result !== 'success') {
        throw new Error((presignData && (presignData.error || presignData.message)) || 'Gagal menyiapkan unggahan.');
      }
      const s3Keys: Record<string, string> = {};
      const fileNames: Record<string, string> = {};
      await Promise.all(FILE_FIELDS.map(async (f) => {
        const up = await fetch(presignData.unggah[f].url, {
          method: 'PUT',
          body: fileSiap[f],
          headers: { 'Content-Type': fileSiap[f].type },
        });
        if (!up.ok) throw new Error(`Gagal mengunggah ${fileSiap[f].name}. Periksa koneksi lalu coba lagi.`);
        s3Keys[f] = presignData.unggah[f].key;
        fileNames[f] = fileSiap[f].name;
      }));

      // Helper: Format Date YYYY-MM-DD -> DD-MM-YYYY
      const formatDate = (dateString: string) => {
        if (!dateString) return "";
        const parts = dateString.split('-');
        if (parts.length === 3) {
          return `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
        return dateString;
      };

      // 3. Prepare Payload — "Lainnya" diganti teks ketikan sebelum dikirim
      const dataKirim = terapkanLainnya(formData);
      const submissionId = Date.now();
      const payload = {
        ...dataKirim,
        // Override date fields with formatted strings
        tanggalLahir: formatDate(dataKirim.tanggalLahir),
        tanggalLahirAyah: formatDate(dataKirim.tanggalLahirAyah),
        tanggalLahirIbu: formatDate(dataKirim.tanggalLahirIbu),
        tanggalLahirWali: formatDate(dataKirim.tanggalLahirWali),
        id: submissionId,
        s3Keys,
        fileNames,
      };

      console.log("Sending payload..."); // Debugging (tanpa isi file)

      // 4. Kirim ke API Neon (simpan dulu, lalu API yang meneruskan ke GAS)
      const response = await fetch('/api/daftar', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      // Handle non-JSON response gracefully
      const responseText = await response.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error("Server returned non-JSON response:", responseText);
        throw new Error("Respon server tidak valid. Kemungkinan script error.");
      }

      // 4. Validate Success result dari API
      if (!response.ok || data.result === 'error') {
        throw new Error(data.error || data.message || "Terjadi kesalahan pada server.");
      }

      console.log("Server Response:", data);

      // 5. Success handling
      setIsSubmitting(false);
      setShowConfirm(false);
      setShowSuccess(true);
      
      // Clear data
      localStorage.removeItem(STORAGE_KEY);
      setFormData(INITIAL_STATE);
      fileInputRefs.current = { fileFoto: null, fileKK: null, fileAkta: null, fileTransfer: null };
      setPeringatanPdf({});
      setFormKey(prev => prev + 1); 

      window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (error: any) {
      console.error("Submission error:", error);
      alert(`Gagal mengirim data: ${error.message || "Silakan coba lagi."}`);
      setIsSubmitting(false);
      setShowConfirm(false);
    }
  };

  // --- Admin Handlers ---
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === ADMIN_PASSWORD) {
      localStorage.setItem(ADMIN_SESSION_KEY, 'true'); // Simpan sesi
      setCurrentView('dashboard');
      setLoginError('');
      setPasswordInput('');
    } else {
      setLoginError('Password salah!');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(ADMIN_SESSION_KEY); // Hapus sesi
    setCurrentView('form');
  };

  // Masuk dashboard (1A): kalau sesi admin masih ada, langsung masuk tanpa
  // password; hanya bila sesi tidak ada, tampilkan halaman login.
  const masukDashboard = () => {
    if (localStorage.getItem(ADMIN_SESSION_KEY) === 'true') setCurrentView('dashboard');
    else setCurrentView('login');
  };

  // --- Notification Handlers ---
  const handleNotificationChange = (field: keyof NotificationSettings, value: any) => {
    setNotificationSettings(prev => ({ ...prev, [field]: value }));
  };

  const [isSavingNotification, setIsSavingNotification] = useState(false);

  const saveNotificationSettings = async () => {
    // Always save to localStorage as cache
    localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(notificationSettings));

    setIsSavingNotification(true);
    try {
      const payload = {
        notification: notificationSettings
      };

      console.log("Saving notification to server:", payload);

      const response = await fetch('/api/notifikasi', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const responseText = await response.text();
      console.log("Server response:", responseText);

      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error("Server returned non-JSON response:", responseText);
        throw new Error("Respon server tidak valid.");
      }

      console.log("Parsed response:", data);

      if (!response.ok || data.result === 'error') {
        throw new Error(data.error || data.message || "Terjadi kesalahan pada server.");
      }

      alert('Pengaturan berhasil disimpan ke server!');
    } catch (error: any) {
      console.error("Error saving notification:", error);
      alert(`Gagal menyimpan ke server: ${error.message}. Pengaturan disimpan lokal.`);
    } finally {
      setIsSavingNotification(false);
    }
  };

  // --- Pesan WA Handlers ---
  const savePesanWa = async () => {
    localStorage.setItem(PESAN_WA_KEY, JSON.stringify(pesanWa));
    setIsSavingPesanWa(true);
    try {
      const response = await fetch('/api/pesan-wa', {
        method: 'POST',
        body: JSON.stringify({ pesanWa }),
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await response.json();
      if (!response.ok || data.result === 'error') {
        throw new Error(data.error || data.message || "Terjadi kesalahan pada server.");
      }
      alert('Pengaturan pesan WA berhasil disimpan ke server!');
    } catch (error: any) {
      console.error("Error saving pesan WA:", error);
      alert(`Gagal menyimpan ke server: ${error.message}. Pengaturan disimpan lokal.`);
    } finally {
      setIsSavingPesanWa(false);
    }
  };

  // --- Teks Pesan Handlers ---
  // Simpan teks: tanpa argumen = semua kunci; dengan argumen = hanya kunci kelompok itu
  // (endpoint hanya meng-upsert kunci yang dikirim, kunci lain tidak berubah).
  const saveTeksNotifikasi = async (kunci?: string[]) => {
    const teksKirim = kunci
      ? Object.fromEntries(kunci.map((k) => [k, teksNotifikasi[k] ?? '']))
      : teksNotifikasi;
    localStorage.setItem(TEKS_KEY, JSON.stringify(teksNotifikasi));
    setIsSavingTeks(true);
    try {
      const response = await fetch('/api/notifikasi', {
        method: 'POST',
        body: JSON.stringify({ teks: teksKirim }),
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await response.json();
      if (!response.ok || data.result === 'error') {
        throw new Error(data.error || data.message || "Terjadi kesalahan pada server.");
      }
      alert('Teks pesan berhasil disimpan ke server!');
    } catch (error: any) {
      console.error("Error saving teks notifikasi:", error);
      alert(`Gagal menyimpan ke server: ${error.message}. Teks disimpan lokal.`);
    } finally {
      setIsSavingTeks(false);
    }
  };

  // Satu baris input/teks untuk seksi Teks Pesan (tab Notifikasi).
  // baris = 0 berarti input satu baris, > 0 berarti textarea.
  const fieldTeks = (label: string, kunci: string, baris = 0, petunjuk = '') => (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">{label}</label>
      {baris > 0 ? (
        <textarea
          value={teksNotifikasi[kunci] ?? ''}
          onChange={(e) => setTeksNotifikasi(prev => ({ ...prev, [kunci]: e.target.value }))}
          rows={baris}
          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all resize-none text-sm"
        />
      ) : (
        <input
          type="text"
          value={teksNotifikasi[kunci] ?? ''}
          onChange={(e) => setTeksNotifikasi(prev => ({ ...prev, [kunci]: e.target.value }))}
          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm"
        />
      )}
      {petunjuk && <p className="text-xs text-gray-500 mt-1">{petunjuk}</p>}
    </div>
  );

  // Kembalikan satu kelompok teks ke teks bawaan (baru tersimpan saat tombol Simpan ditekan).
  const resetKelompokTeks = (daftarKunci: string[]) => {
    setTeksNotifikasi(prev => {
      const n = { ...prev };
      for (const k of daftarKunci) n[k] = TEKS_DEFAULT[k as keyof typeof TEKS_DEFAULT];
      return n;
    });
  };

  // --- Gelombang Handlers ---
  const ubahGelombang = (id: number, field: 'nama' | 'tanggalMulai' | 'tanggalAkhir', value: string) => {
    setDaftarGelombang(prev => prev.map(g => g.id === id
      ? { ...g, [field]: field === 'nama' ? value : (value || null) }
      : g));
  };

  const tambahGelombang = () => {
    let maks = 0;
    for (const g of daftarGelombang) {
      const m = g.nama.match(/^Gelombang (\d+)$/);
      if (m) maks = Math.max(maks, Number(m[1]));
    }
    // id negatif sementara (unik lokal); server mengabaikan id saat simpan.
    setDaftarGelombang(prev => [...prev, { id: -Date.now(), nama: `Gelombang ${maks + 1}`, tanggalMulai: null, tanggalAkhir: null }]);
  };

  const saveGelombang = async () => {
    localStorage.setItem(GELOMBANG_KEY, JSON.stringify(daftarGelombang));
    setIsSavingGelombang(true);
    try {
      const response = await fetch('/api/gelombang', {
        method: 'POST',
        body: JSON.stringify({ gelombang: daftarGelombang }),
        headers: { 'Content-Type': 'application/json' },
      });
      const responseText = await response.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        throw new Error("Respon server tidak valid.");
      }
      if (!response.ok || data.result === 'error') {
        throw new Error(data.error || "Terjadi kesalahan pada server.");
      }
      setDaftarGelombang(data.gelombang);
      localStorage.setItem(GELOMBANG_KEY, JSON.stringify(data.gelombang));
      alert('Pengaturan gelombang berhasil disimpan!');
    } catch (error: any) {
      console.error("Error saving gelombang:", error);
      alert(`Gagal menyimpan: ${error.message}. Perubahan disimpan lokal.`);
    } finally {
      setIsSavingGelombang(false);
    }
  };

  const handleCloseUserNotification = () => {
    if (notificationSettings.type === 'info') {
      setShowUserNotification(false);
    }
  };

  // --- Renders ---

  const renderHeader = () => (
    <header className="bg-white shadow-sm sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => setCurrentView('form')}>
          <div className="bg-primary text-white p-2 rounded-lg font-bold text-lg">SPMB</div>
          <h1 className="font-bold text-gray-800 hidden sm:block">Formulir Pendaftaran Siswa Baru</h1>
        </div>
        <div>
          {currentView === 'form' ? (
            <button 
              onClick={masukDashboard}
              className="p-2 text-gray-500 hover:text-primary hover:bg-blue-50 rounded-full transition-colors"
              title="Admin Login"
            >
              <Settings className="w-5 h-5" />
            </button>
          ) : currentView === 'dashboard' ? (
             <button 
              onClick={handleLogout}
              className="flex items-center gap-2 text-red-500 hover:text-red-700 font-medium text-sm px-3 py-1 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" /> Keluar
            </button>
          ) : (
            <button 
              onClick={() => setCurrentView('form')}
              className="flex items-center gap-2 text-gray-600 hover:text-primary font-medium text-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali
            </button>
          )}
        </div>
      </div>
    </header>
  );

  const renderLoginForm = () => (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl max-w-sm w-full border border-gray-100">
        <div className="flex justify-center mb-6">
          <div className="bg-blue-100 p-4 rounded-full">
            <Lock className="w-8 h-8 text-primary" />
          </div>
        </div>
        <h2 className="text-2xl font-bold text-center text-gray-800 mb-6">Admin Login</h2>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full px-4 py-3 pr-12 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                placeholder="Masukkan password admin"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>
          {loginError && <p className="text-red-500 text-sm text-center">{loginError}</p>}
          <button 
            type="submit" 
            className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all"
          >
            Masuk Dashboard
          </button>
        </form>
      </div>
    </div>
  );

  const renderDashboard = () => {
    // Logic Stats
    const hitungGelombang = (nama: string) =>
      submissions.filter(s => getGelombang(s.tanggalPendaftaran, daftarGelombang) === nama).length;
    // Rincian per gelombang + jenis kelamin (dipakai tabel ringkasan).
    const hitungGelombangJenisKelamin = (nama: string, jenisKelamin: string) =>
      submissions.filter(s => getGelombang(s.tanggalPendaftaran, daftarGelombang) === nama && s.jenisKelamin === jenisKelamin).length;

    // Logic Pencarian + Filter Gelombang (client-side, atas data yang sudah dimuat)
    const kataKunci = searchQuery.trim().toLowerCase();
    const filteredSubmissions = submissions.filter(s => {
      if (gelombangFilter !== 'semua' && getGelombang(s.tanggalPendaftaran, daftarGelombang) !== gelombangFilter) return false;
      if (!kataKunci) return true;
      return [s.namaLengkap, s.namaAyah, s.namaIbu, s.namaWali, s.asalSekolah, s.noWhatsapp, s.email]
        .some(f => (f || '').toLowerCase().includes(kataKunci));
    });
    const resetPencarian = () => { setSearchQuery(''); setGelombangFilter('semua'); setCurrentPage(1); };

    // Logic Pagination (mengikuti hasil filter)
    const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
    const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
    const currentItems = filteredSubmissions.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredSubmissions.length / ITEMS_PER_PAGE);

    const handleNextPage = () => {
      if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
    };

    const handlePrevPage = () => {
      if (currentPage > 1) setCurrentPage(prev => prev - 1);
    };

    // Kelompok duplikat NIK (pindai atas data yang sudah dimuat, tanpa
    // endpoint baru): NIK sama (trim) yang muncul >1 kali. Di tiap kelompok
    // baris diurutkan terbaru dulu — yang terbaru disarankan disimpan.
    const kelompokDuplikat = (() => {
      const grup = new Map<string, SubmittedStudentData[]>();
      for (const s of submissions) {
        const nik = String(s.nik || '').trim();
        if (!nik) continue;
        if (!grup.has(nik)) grup.set(nik, []);
        grup.get(nik)!.push(s);
      }
      return [...grup.entries()]
        .filter(([, rows]) => rows.length > 1)
        .map(([nik, rows]) => ({
          key: nik,
          label: `NIK ${nik}`,
          rows: [...rows].sort((a, b) => String(b.tanggalPendaftaran || '').localeCompare(String(a.tanggalPendaftaran || ''))),
        }));
    })();

    // Kemungkinan duplikat: nama + tanggal lahir sama, tapi NIK-nya
    // BERBEDA (kasus salah ketik NIK di isian pertama, lalu daftar ulang
    // dengan NIK benar). Kelompok yang NIK-nya sama semua sudah tertangkap
    // di duplikat NIK, jadi tidak ditampilkan lagi di sini.
    const kelompokKemungkinan = (() => {
      const normalNama = (s: string) => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');
      const grup = new Map<string, SubmittedStudentData[]>();
      for (const s of submissions) {
        const nama = normalNama(s.namaLengkap);
        const lahir = String(s.tanggalLahir || '').trim();
        if (!nama || !lahir) continue;
        const kunci = `${nama}|${lahir}`;
        if (!grup.has(kunci)) grup.set(kunci, []);
        grup.get(kunci)!.push(s);
      }
      return [...grup.entries()]
        .filter(([, rows]) => {
          if (rows.length < 2) return false;
          const niks = new Set(rows.map(r => String(r.nik || '').trim()).filter(Boolean));
          return niks.size !== 1; // NIK sama semua = sudah di bagian duplikat NIK
        })
        .map(([kunci, rows]) => ({
          key: kunci,
          label: `${rows[0].namaLengkap || kunci.split('|')[0]} — lahir ${kunci.split('|')[1]}`,
          rows: [...rows].sort((a, b) => String(b.tanggalPendaftaran || '').localeCompare(String(a.tanggalPendaftaran || ''))),
        }));
    })();

    // Satu bagian panel duplikat: judul + daftar kelompok (tiap baris: nama,
    // NIK, tanggal daftar, WA, tombol hapus). Dipakai untuk duplikat NIK
    // (pasti) dan kemungkinan duplikat (nama + tanggal lahir sama).
    const bagianDuplikat = (judul: string, keterangan: string, kelompok: { key: string; label: string; rows: SubmittedStudentData[] }[]) => (
      <div className="mb-4 last:mb-0">
        <h4 className="text-sm font-bold text-gray-800 mb-1">{judul} ({kelompok.length} kelompok)</h4>
        <p className="text-xs text-gray-500 mb-3">{keterangan}</p>
        {kelompok.length === 0 ? (
          <p className="text-sm text-gray-500">Tidak ada.</p>
        ) : (
          <div className="space-y-4">
            {kelompok.map((g) => (
              <div key={g.key} className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700">
                  {g.label} — {g.rows.length} pendaftar
                </div>
                <div className="divide-y divide-gray-100">
                  {g.rows.map((r, i) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {r.namaLengkap || '-'}
                          {i === 0 && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">Terbaru</span>}
                        </p>
                        <p className="text-xs text-gray-500">
                          Daftar {r.tanggalPendaftaran ? String(r.tanggalPendaftaran).split('T')[0] : '-'}
                          {r.nik ? ` · NIK ${r.nik}` : ''}
                          {r.noWhatsapp ? ` · ${r.noWhatsapp}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => setHapusPendaftar(r)}
                        className="shrink-0 p-2 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors"
                        title={`Hapus ${r.namaLengkap || 'pendaftar ini'}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );

    return (
      <>
      <div className="max-w-[95%] mx-auto pt-8 pb-24 md:py-8 animate-fade-in-up">
        {/* Header Dashboard */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800 mb-1">Dashboard Admin</h2>
            <p className="text-gray-500 text-sm">Kelola pendaftaran dan pengaturan sistem</p>
          </div>
        </div>

        {/* Tab Navigation (desktop) */}
        <div className="hidden md:flex gap-2 mb-6 border-b border-gray-200 overflow-x-auto">
          <button
            onClick={() => setAdminTab('data')}
            className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              adminTab === 'data'
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <Database className="w-4 h-4" />
            Data Pendaftar
          </button>
          <button
            onClick={() => setAdminTab('hasil')}
            className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              adminTab === 'hasil'
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Hasil Ujian
          </button>
          <button
            onClick={() => setAdminTab('notification')}
            className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              adminTab === 'notification'
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <Bell className="w-4 h-4" />
            Manajemen Notifikasi
            {notificationSettings.isActive && (
              <span className={`w-2 h-2 rounded-full ${notificationSettings.type === 'blocking' ? 'bg-red-500' : 'bg-blue-500'}`}></span>
            )}
          </button>
          <button
            onClick={() => setAdminTab('gelombang')}
            className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              adminTab === 'gelombang'
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <Layers className="w-4 h-4" />
            Gelombang
          </button>
        </div>

        {/* Tab Content: Data Pendaftar */}
        {adminTab === 'data' && (
          <>
            {/* Pencarian + Refresh */}
            <div className="mb-4 space-y-3">
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="relative w-full md:max-w-md">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    placeholder="Cari nama, nama ayah/ibu, asal sekolah, WhatsApp, atau email..."
                    className="w-full pl-10 pr-9 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                      title="Hapus pencarian"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {/* Tombol aksi sebaris (di mobile pun horizontal) */}
                <div className="flex gap-1.5 sm:gap-2">
                <button
                  onClick={() => {
                    if (tampilkanDuplikat) { setTampilkanDuplikat(false); return; }
                    // Pindai berjalan sinkron & cepat, jadi jeda sebentar supaya
                    // spinner sempat terlihat sebelum panel terbuka.
                    setMemeriksaDuplikat(true);
                    setTimeout(() => { setTampilkanDuplikat(true); setMemeriksaDuplikat(false); }, 350);
                  }}
                  disabled={memeriksaDuplikat}
                  className="flex flex-1 md:flex-none items-center justify-center gap-2 whitespace-nowrap text-gray-700 bg-white hover:bg-gray-50 px-2 sm:px-3 md:px-4 py-2 rounded-lg border border-gray-300 transition-colors shadow-sm disabled:opacity-50"
                  title="Pindai NIK yang terdaftar lebih dari satu kali"
                >
                  {memeriksaDuplikat ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                  {memeriksaDuplikat ? 'Memeriksa...' : 'Cek Duplikat'}
                  {kelompokDuplikat.length + kelompokKemungkinan.length > 0 && (
                    <span className="max-[419px]:hidden px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">{kelompokDuplikat.length + kelompokKemungkinan.length}</span>
                  )}
                </button>
                <button
                  onClick={fetchSubmissions}
                  disabled={isLoadingDashboard}
                  className="flex flex-1 md:flex-none items-center justify-center gap-2 whitespace-nowrap text-white bg-primary hover:bg-blue-700 px-2 sm:px-3 md:px-4 py-2 rounded-lg transition-colors disabled:opacity-50 shadow-sm"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingDashboard ? 'animate-spin' : ''}`} />
                  Refresh Data
                </button>
                <button
                  type="button"
                  onClick={unduhExcel}
                  className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-white bg-green-600 hover:bg-green-700 px-2 sm:px-3 md:px-4 py-2 rounded-lg transition-colors shadow-sm"
                  title="Unduh data pendaftar (Excel)"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Unduh Excel</span>
                </button>
                <button
                  onClick={() => setTampilkanHapusSemua(true)}
                  className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-white bg-red-600 hover:bg-red-700 px-2 sm:px-3 md:px-4 py-2 rounded-lg transition-colors shadow-sm"
                  title="Hapus semua data pendaftar"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Hapus Semua</span>
                </button>
                </div>
              </div>
              {/* Filter gelombang: dropdown di HP (1C), chip tetap di desktop */}
              <div className="flex items-center gap-2 md:hidden">
                <label htmlFor="filter-gelombang" className="text-sm font-medium text-gray-600 whitespace-nowrap">Tampilkan:</label>
                <select
                  id="filter-gelombang"
                  value={gelombangFilter}
                  onChange={(e) => { setGelombangFilter(e.target.value); setCurrentPage(1); }}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                >
                  <option value="semua">Semua Gelombang</option>
                  {daftarGelombang.map((g) => (
                    <option key={g.id} value={g.nama}>{g.nama}</option>
                  ))}
                </select>
                <span className="text-xs text-gray-500 whitespace-nowrap">
                  {filteredSubmissions.length} dari {submissions.length} pendaftar
                </span>
              </div>
              <div className="hidden md:flex flex-wrap items-center gap-2">
                {['semua', ...daftarGelombang.map(g => g.nama)].map((f) => (
                  <button
                    key={f}
                    onClick={() => { setGelombangFilter(f); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      gelombangFilter === f
                        ? 'bg-primary text-white'
                        : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {f === 'semua' ? 'Semua' : f}
                  </button>
                ))}
                <span className="text-xs text-gray-500 ml-1">
                  {filteredSubmissions.length} dari {submissions.length} pendaftar
                </span>
                <span className="text-xs text-gray-400 ml-auto hidden md:inline">Tekan / untuk mencari</span>
              </div>
            </div>

            {/* Tabel Ringkasan (bisa dilipat lewat tombol chevron) */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-8">
              <button
                onClick={() => setRingkasanTerbuka(!ringkasanTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={ringkasanTerbuka ? 'Sembunyikan ringkasan' : 'Tampilkan ringkasan'}
              >
                <span className="font-semibold text-gray-800">Ringkasan Pendaftar</span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${ringkasanTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {ringkasanTerbuka && (
              <table className="w-full text-sm border-t border-gray-200">
                <tbody>
                  <tr className="border-b border-gray-100">
                    <td className="px-4 py-3 font-medium text-gray-500">Total Pendaftar</td>
                    <td className="px-4 py-3 text-right text-xl font-bold text-gray-800">{submissions.length}</td>
                  </tr>
                  {/* Per Gelombang: total, lalu rincian Laki-laki / Perempuan */}
                  {daftarGelombang.map((g) => {
                    const w = warnaGelombang(g.nama, daftarGelombang);
                    return (
                      <React.Fragment key={g.id}>
                        <tr className="border-b border-gray-100">
                          <td className="px-4 py-3 font-semibold text-gray-700">{g.nama}</td>
                          <td className={`px-4 py-3 text-right text-xl font-bold ${w.kartu}`}>{hitungGelombang(g.nama)}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                          <td className="px-4 py-3 pl-8 font-medium text-gray-500">Laki-laki</td>
                          <td className="px-4 py-3 text-right text-xl font-bold text-blue-600">{hitungGelombangJenisKelamin(g.nama, 'Laki-laki')}</td>
                        </tr>
                        <tr className="border-b border-gray-100 last:border-b-0">
                          <td className="px-4 py-3 pl-8 font-medium text-gray-500">Perempuan</td>
                          <td className="px-4 py-3 text-right text-xl font-bold text-pink-600">{hitungGelombangJenisKelamin(g.nama, 'Perempuan')}</td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
              )}
            </div>

            {/* Panel Duplikat */}
            {tampilkanDuplikat && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 md:p-6 mb-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                    <Copy className="w-5 h-5 text-primary" />
                    Duplikat
                  </h3>
                  <button
                    onClick={() => setTampilkanDuplikat(false)}
                    className="p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                    title="Tutup panel duplikat"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-gray-500 mb-4">Simpan satu baris per kelompok (disarankan yang terbaru), hapus sisanya lewat tombol tempat sampah.</p>
                {bagianDuplikat('Duplikat NIK', 'NIK sama — pasti duplikat.', kelompokDuplikat)}
                {bagianDuplikat('Kemungkinan duplikat', 'Nama + tanggal lahir sama, NIK berbeda — periksa NIK-nya sebelum menghapus.', kelompokKemungkinan)}
              </div>
            )}

            {/* Table Section */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col h-full">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 text-gray-700 border-b border-gray-200 font-semibold uppercase text-xs tracking-wider">
                    <tr>
                      <th className="px-6 py-4 whitespace-nowrap">No</th>
                      <th className="px-6 py-4 whitespace-nowrap">Tanggal Pendaftar</th>
                      <th className="px-6 py-4 whitespace-nowrap hidden md:table-cell">Gelombang</th>
                      <th className="px-6 py-4 whitespace-nowrap">Nama Lengkap</th>
                      <th className="px-6 py-4 whitespace-nowrap">Jenis Kelamin</th>
                      <th className="px-6 py-4 whitespace-nowrap">Nama Ayah</th>
                      <th className="px-6 py-4 whitespace-nowrap">Nama Ibu</th>
                      <th className="px-6 py-4 whitespace-nowrap">Whatsapp</th>
                      <th className="px-6 py-4 whitespace-nowrap">Email</th>
                      <th className="px-6 py-4 whitespace-nowrap text-center">Bukti Transfer</th>
                      <th className="px-6 py-4 whitespace-nowrap text-center">Foto Siswa</th>
                      <th className="px-6 py-4 whitespace-nowrap text-center">Kartu Keluarga</th>
                      <th className="px-6 py-4 whitespace-nowrap text-center">Akta Kelahiran</th>
                      <th className="px-6 py-4 whitespace-nowrap text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {submissions.length === 0 ? (
                      isLoadingDashboard ? (
                        <tr>
                          <td colSpan={14} className="px-6 py-12 text-center text-gray-500">
                            <div className="flex justify-center items-center gap-2">
                              <RefreshCw className="w-5 h-5 animate-spin text-primary" /> Mengambil data...
                            </div>
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td colSpan={14} className="px-6 py-12 text-center text-gray-400">
                            Belum ada data pendaftaran yang masuk.
                          </td>
                        </tr>
                      )
                    ) : currentItems.length === 0 ? (
                      <tr>
                        <td colSpan={14} className="px-6 py-12 text-center">
                          <p className="text-gray-500">Tidak ada data yang cocok dengan pencarian</p>
                          <button
                            onClick={resetPencarian}
                            className="mt-3 px-4 py-2 text-sm font-medium text-primary bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                          >
                            Reset pencarian
                          </button>
                        </td>
                      </tr>
                    ) : (
                      currentItems.map((data, index) => {
                        const gelombang = getGelombang(data.tanggalPendaftaran, daftarGelombang);
                        const warnaPill = warnaGelombang(gelombang, daftarGelombang);
                        return (
                          <tr key={data.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-6 py-4 whitespace-nowrap text-gray-500">{indexOfFirstItem + index + 1}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600">{data.tanggalPendaftaran ? data.tanggalPendaftaran.split('T')[0] : '-'}</td>
                            <td className="px-6 py-4 whitespace-nowrap hidden md:table-cell">
                              {gelombang === DI_LUAR_GELOMBANG ? (
                                <span className="text-gray-400">–</span>
                              ) : (
                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${warnaPill.pill}`}>
                                  {gelombang}
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">{sorotTeks(data.namaLengkap || '', searchQuery)}</td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                                data.jenisKelamin === 'Laki-laki'
                                  ? 'bg-blue-100 text-blue-700'
                                  : data.jenisKelamin === 'Perempuan'
                                  ? 'bg-pink-100 text-pink-700'
                                  : 'bg-gray-100 text-gray-600'
                              }`}>
                                {data.jenisKelamin || '-'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600">{sorotTeks(data.namaAyah || '', searchQuery)}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600">{sorotTeks(data.namaIbu || '', searchQuery)}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-green-600 font-medium">
                              {data.noWhatsapp ? (
                                <a href={tautanWaPendaftar(data.noWhatsapp, data.namaLengkap || '', pesanWa)} target="_blank" rel="noopener noreferrer" className="hover:underline" title="Kirim pesan WA ke pendaftar">
                                  {sorotTeks(data.noWhatsapp, searchQuery)}
                                </a>
                              ) : '-'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600">{sorotTeks(data.email || '', searchQuery)}</td>

                            {/* Link Drive Columns */}
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              {data.linkTransfer ? (
                                <a href={data.linkTransfer} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1 rounded-full text-xs font-semibold transition-colors">
                                  Lihat <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              {data.linkFoto ? (
                                <a href={data.linkFoto} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1 rounded-full text-xs font-semibold transition-colors">
                                  Lihat <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              {data.linkKK ? (
                                <a href={data.linkKK} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1 rounded-full text-xs font-semibold transition-colors">
                                  Lihat <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              {data.linkAkta ? (
                                <a href={data.linkAkta} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1 rounded-full text-xs font-semibold transition-colors">
                                  Lihat <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              <button
                                onClick={() => setHapusPendaftar(data)}
                                className="p-2 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors"
                                title={`Hapus ${data.namaLengkap || 'pendaftar ini'}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
            {filteredSubmissions.length > 0 && (
              <div className="bg-white px-6 py-4 border-t border-gray-200 flex items-center justify-between gap-3">
                  <span className="text-sm text-gray-500">
                    <span className="md:hidden">
                      <span className="font-medium text-gray-900">{indexOfFirstItem + 1}–{Math.min(indexOfLastItem, filteredSubmissions.length)}</span> dari <span className="font-medium text-gray-900">{filteredSubmissions.length}</span>
                    </span>
                    <span className="hidden md:inline">
                      Menampilkan <span className="font-medium text-gray-900">{indexOfFirstItem + 1}</span> - <span className="font-medium text-gray-900">{Math.min(indexOfLastItem, filteredSubmissions.length)}</span> dari <span className="font-medium text-gray-900">{filteredSubmissions.length}</span> data
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={handlePrevPage}
                      disabled={currentPage === 1}
                      className="w-10 h-10 md:w-auto md:h-auto md:p-2 flex items-center justify-center border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      title="Halaman Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4 text-gray-600" />
                    </button>
                    <div className="hidden md:block px-4 py-2 bg-gray-100 rounded-lg text-sm font-medium text-gray-700">
                      Halaman {currentPage} dari {totalPages}
                    </div>
                    <button
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="w-10 h-10 md:w-auto md:h-auto md:p-2 flex items-center justify-center border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      title="Halaman Selanjutnya"
                    >
                      <ChevronRight className="w-4 h-4 text-gray-600" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab Content: Hasil Ujian */}
        {adminTab === 'hasil' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-1">Hasil Ujian</h2>
              <p className="text-gray-500 text-sm max-w-[62ch]">Hasil tes calon murid: tes menulis, wawancara calon murid, dan wawancara orang tua. Gunakan tombol Isi Hasil / Edit Hasil pada baris pendaftar untuk mengisi atau mengubah nilainya.</p>
            </div>

            {/* Cakupan ringkasan mengikuti filter gelombang (2A) */}
            <div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-primary">
                {hasilGelombang === 'semua' ? 'Semua gelombang' : `${hasilGelombang} saja`}
              </span>
            </div>

            {/* Ringkasan */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { label: 'Total pendaftar', nilai: String(hasilRingkasan.total), dot: '' },
                { label: 'Tes sudah lengkap', nilai: `${hasilRingkasan.lengkap} / ${hasilRingkasan.total}`, dot: '' },
                { label: 'Diterima', nilai: String(hasilRingkasan.diterima), dot: 'bg-green-500' },
                { label: 'Cadangan', nilai: String(hasilRingkasan.cadangan), dot: 'bg-amber-500' },
                { label: 'Tidak diterima', nilai: String(hasilRingkasan.ditolak), dot: 'bg-red-500' },
              ].map((k) => (
                <div key={k.label} className="bg-white rounded-xl shadow-sm border border-gray-200 px-4 py-3.5 last:col-span-2 md:last:col-span-1">
                  <div className="text-2xl font-extrabold text-gray-800">{k.nilai}</div>
                  <div className="text-xs text-gray-500 flex items-center gap-1.5">
                    {k.dot && <span className={`w-2 h-2 rounded-full ${k.dot}`} />}
                    {k.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Pencarian + filter status */}
            <div className="flex flex-col md:flex-row gap-3 md:items-center">
              <div className="relative w-full md:max-w-md">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={hasilSearchRef}
                  type="text"
                  value={hasilCari}
                  onChange={(e) => setHasilCari(e.target.value)}
                  placeholder="Cari nama atau nomor pendaftaran…"
                  className="w-full pl-10 pr-9 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm"
                />
                {hasilCari && (
                  <button
                    onClick={() => setHasilCari('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                    title="Hapus pencarian"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {/* Filter gelombang (1A + 3A): dropdown di samping pencarian di desktop, full-width di bawah pencarian di HP */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 flex-1 md:flex-none">
                  <label htmlFor="filter-gelombang-hasil" className="text-sm font-medium text-gray-600 whitespace-nowrap">Tampilkan:</label>
                  <select
                    id="filter-gelombang-hasil"
                    value={hasilGelombang}
                    onChange={(e) => setHasilGelombang(e.target.value)}
                    className="flex-1 md:flex-none px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                  >
                    <option value="semua">Semua Gelombang ({submissions.length})</option>
                    {daftarGelombang.map((g) => (
                      <option key={g.id} value={g.nama}>{g.nama} ({hitungGelombang(g.nama)})</option>
                    ))}
                  </select>
                </div>
                {/* Unduh PDF (1A/2A/3A): mengikuti filter aktif; HP ikon saja (<=640px), desktop ikon + teks */}
                <button
                  onClick={() => setPratinjauPdf(true)}
                  disabled={hasilTersaring.length === 0}
                  className="h-12 w-12 sm:w-auto shrink-0 px-0 sm:px-[18px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#047857] text-white font-bold text-sm shadow-[0_4px_14px_rgba(4,120,87,0.28)] hover:bg-[#065f46] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  aria-label="Unduh PDF hasil ujian sesuai filter aktif"
                  title="Unduh PDF"
                >
                  <Download className="w-[19px] h-[19px] shrink-0" />
                  <span className="hidden sm:inline">Unduh PDF</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {CHIP_HASIL.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setHasilFilter(c.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      hasilFilter === c.id ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {submissions.length > 0 && hasilTersaring.length === 0 && (
              <p className="text-sm text-gray-500">Tidak ada pendaftar yang cocok dengan filter ini. PDF tidak bisa diunduh untuk hasil kosong.</p>
            )}

            {/* Tabel (desktop) */}
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 text-gray-700 border-b border-gray-200 font-semibold uppercase text-xs tracking-wider">
                    <tr>
                      <th className="px-6 py-4">Calon Murid</th>
                      <th className="px-6 py-4">Tes Menulis</th>
                      <th className="px-6 py-4">Wawancara Murid</th>
                      <th className="px-6 py-4">Wawancara Orang Tua</th>
                      <th className="px-6 py-4">Status Akhir</th>
                      <th className="px-6 py-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {submissions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                          {isLoadingDashboard ? 'Mengambil data...' : 'Belum ada data pendaftaran yang masuk.'}
                        </td>
                      </tr>
                    ) : hasilTersaring.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center">
                          <div className="font-semibold text-gray-700">Tidak ada pendaftar yang cocok</div>
                          <div className="text-sm text-gray-400 mt-1">Coba kata kunci, filter gelombang, atau filter status yang lain.</div>
                        </td>
                      </tr>
                    ) : hasilTersaring.map(({ s, h }) => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 align-top">
                          <div className="font-bold text-gray-800">{s.namaLengkap}</div>
                          <div className="text-xs text-gray-400 mt-0.5">No. {s.id} · {getGelombang(s.tanggalPendaftaran, daftarGelombang)}</div>
                          <div className="flex items-center gap-2 mt-1.5">
                            {progresTes(jumlahTesTerisi(h))}
                            <span className="text-[11px] font-semibold text-gray-500">{jumlahTesTerisi(h)} dari 3 tes terisi</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 align-top">{selTes(h, 'menulis')}</td>
                        <td className="px-6 py-4 align-top">{selTes(h, 'wawancaraMurid')}</td>
                        <td className="px-6 py-4 align-top">{selTes(h, 'wawancaraOrtu')}</td>
                        <td className="px-6 py-4 align-top">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${KELAS_STATUS_AKHIR[h?.statusAkhir ?? 'belum']}`}>
                            {STATUS_AKHIR_LABEL[h?.statusAkhir ?? 'belum']}
                          </span>
                        </td>
                        <td className="px-6 py-4 align-top text-right">
                          <button
                            onClick={() => bukaHasilEdit(s)}
                            className="px-4 py-2 rounded-[10px] border border-primary text-primary text-sm font-bold hover:bg-blue-50 transition-colors whitespace-nowrap"
                          >
                            {jumlahTesTerisi(h) === 0 ? 'Isi Hasil' : 'Edit Hasil'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Kartu (HP) */}
            <div className="md:hidden space-y-3">
              {submissions.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 px-4 py-10 text-center text-gray-400 text-sm">
                  {isLoadingDashboard ? 'Mengambil data...' : 'Belum ada data pendaftaran yang masuk.'}
                </div>
              ) : hasilTersaring.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 px-4 py-10 text-center">
                  <div className="font-semibold text-gray-700">Tidak ada pendaftar yang cocok</div>
                  <div className="text-sm text-gray-400 mt-1">Coba kata kunci, filter gelombang, atau filter status yang lain.</div>
                </div>
              ) : hasilTersaring.map(({ s, h }) => (
                <div key={s.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 space-y-3">
                  <div>
                    <div className="font-bold text-gray-800">{s.namaLengkap}</div>
                    <div className="text-xs text-gray-400 mt-0.5">No. {s.id} · {getGelombang(s.tanggalPendaftaran, daftarGelombang)}</div>
                    <div className="flex items-center gap-2 mt-1.5">
                      {progresTes(jumlahTesTerisi(h))}
                      <span className="text-[11px] font-semibold text-gray-500">{jumlahTesTerisi(h)} dari 3 tes terisi</span>
                    </div>
                  </div>
                  {TES_UJIAN.map((t) => (
                    <div key={t.kunci}>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{t.labelTabel}</div>
                      <div className="mt-0.5">{selTes(h, t.kunci)}</div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Status akhir</span>
                    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${KELAS_STATUS_AKHIR[h?.statusAkhir ?? 'belum']}`}>
                      {STATUS_AKHIR_LABEL[h?.statusAkhir ?? 'belum']}
                    </span>
                  </div>
                  <button
                    onClick={() => bukaHasilEdit(s)}
                    className="w-full min-h-[44px] rounded-[10px] border border-primary text-primary text-sm font-bold hover:bg-blue-50 transition-colors"
                  >
                    {jumlahTesTerisi(h) === 0 ? 'Isi Hasil' : 'Edit Hasil'}
                  </button>
                </div>
              ))}
            </div>

            <p className="text-xs text-gray-400">Nilai tiap tes 0–100 disertai catatan singkat penguji. Status akhir diputuskan admin secara manual setelah ketiga tes selesai.</p>
          </div>
        )}

        {/* Panel Isi/Edit Hasil */}
        {/* Pratinjau PDF hasil ujian (sebelum unduh) */}
        {pratinjauPdf && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50" onClick={() => setPratinjauPdf(false)} />
            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto">
              <div className="px-5 pt-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-primary">Pratinjau PDF</div>
                  <h3 className="text-xl font-extrabold text-gray-800 mt-1">Hasil Ujian — {LABEL_STATUS_PDF[hasilFilter]}</h3>
                  <div className="text-sm text-gray-500 mt-0.5">SPMB SD IT Nurul Kautsar · Tahun Ajaran 2026/2027</div>
                  <div className="text-sm text-gray-500">{hasilGelombang === 'semua' ? 'Semua Gelombang' : hasilGelombang} · Diunduh {tanggalUnduhPdf()} · {hasilTersaring.length} pendaftar</div>
                  <div className="text-xs text-gray-400 mt-1">File: {namaFilePdfHasil()} · persis seperti yang akan terunduh</div>
                </div>
                <button onClick={() => setPratinjauPdf(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors" title="Tutup">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="bg-[#047857] text-white text-xs">
                        <th className="px-3 py-2 font-semibold">No</th>
                        <th className="px-3 py-2 font-semibold">Nama</th>
                        <th className="px-3 py-2 font-semibold">No. Pendaftaran</th>
                        <th className="px-3 py-2 font-semibold">Gelombang</th>
                        <th className="px-3 py-2 font-semibold text-center">Tes 1</th>
                        <th className="px-3 py-2 font-semibold text-center">Tes 2</th>
                        <th className="px-3 py-2 font-semibold text-center">Tes 3</th>
                        <th className="px-3 py-2 font-semibold text-center">Rata-rata</th>
                        <th className="px-3 py-2 font-semibold">Status Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {barisPdfHasil().map((b) => (
                        <tr key={b.nomor}>
                          <td className="px-3 py-2 text-center">{b.no}</td>
                          <td className="px-3 py-2 font-semibold text-gray-800">{b.nama}</td>
                          <td className="px-3 py-2">{b.nomor}</td>
                          <td className="px-3 py-2">{b.gelombang}</td>
                          <td className="px-3 py-2 text-center">{b.menulis}</td>
                          <td className="px-3 py-2 text-center">{b.wawancaraMurid}</td>
                          <td className="px-3 py-2 text-center">{b.wawancaraOrtu}</td>
                          <td className="px-3 py-2 text-center">{b.rataRata}</td>
                          <td className="px-3 py-2">{b.status}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="font-bold text-gray-800">
                        <td colSpan={9} className="px-3 py-2">Total: {hasilTersaring.length} pendaftar</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="flex justify-end gap-2 mt-5">
                  <button onClick={() => setPratinjauPdf(false)} className="px-4 py-2.5 rounded-[10px] border border-gray-300 text-gray-600 text-sm font-bold hover:bg-gray-50 transition-colors">Nanti Saja</button>
                  <button onClick={unduhPdfHasil} className="px-4 py-2.5 rounded-[10px] bg-[#047857] text-white text-sm font-bold hover:bg-[#065f46] transition-colors inline-flex items-center gap-2">
                    <Download className="w-4 h-4" /> Unduh PDF Ini
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Toast sesudah PDF terunduh */}
        {toastPdf && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] bg-gray-800 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg whitespace-nowrap max-w-[calc(100vw-2rem)] overflow-hidden text-ellipsis">
            {toastPdf}
          </div>
        )}

        {hasilEdit && drafHasil && (
          <div className="fixed inset-0 z-50">
            <div className="absolute inset-0 bg-black/50" onClick={tutupHasilEdit} />
            <div className="absolute right-0 top-0 h-full w-full sm:max-w-[480px] bg-white shadow-2xl overflow-y-auto">
              <div className="px-5 pt-5 pb-4 border-b border-gray-100">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-primary">Isi Hasil Ujian</div>
                    <h3 className="text-xl font-extrabold text-gray-800 mt-1">{hasilEdit.namaLengkap}</h3>
                    <div className="text-sm text-gray-500 mt-0.5">No. {hasilEdit.id} · {getGelombang(hasilEdit.tanggalPendaftaran, daftarGelombang)}</div>
                  </div>
                  <button onClick={tutupHasilEdit} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors" title="Tutup">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="px-5 py-4">
                {TES_UJIAN.map((t, i) => (
                  <div key={t.kunci} className="border border-gray-200 rounded-xl p-4 mb-3.5">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-[22px] h-[22px] rounded-md bg-blue-50 text-primary text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                      <span className="font-semibold text-gray-800">{t.label}</span>
                    </div>
                    <p className="text-xs text-gray-500 mb-3">{t.deskripsi}</p>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">Nilai</label>
                      <input
                        ref={i === 0 ? skorPertamaRef : undefined}
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={drafHasil[t.kunci].nilai ?? ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          ubahTes(t.kunci, { nilai: v === '' ? null : Number(v) });
                          if (bidangTakValid.includes(t.kunci)) setBidangTakValid(bidangTakValid.filter((k) => k !== t.kunci));
                        }}
                        placeholder="—"
                        className={`w-24 h-12 px-3 rounded-lg border text-center font-extrabold text-[17px] outline-none focus:ring-2 transition-all ${
                          bidangTakValid.includes(t.kunci)
                            ? 'border-red-500 focus:ring-red-200'
                            : 'border-gray-300 focus:ring-primary focus:border-transparent'
                        }`}
                      />
                      <div className="text-[11px] text-gray-400 mt-1">0–100, kosongkan bila belum dites</div>
                      <div className="flex items-center justify-between mt-3 mb-1">
                        <label className="block text-xs font-semibold text-gray-600">Catatan penguji</label>
                        <span className={`text-[11px] font-medium ${drafHasil[t.kunci].catatan.length >= 500 ? 'text-red-600' : drafHasil[t.kunci].catatan.length >= 450 ? 'text-amber-600' : 'text-gray-400'}`}>{drafHasil[t.kunci].catatan.length}/500</span>
                      </div>
                      <textarea
                        ref={(el) => { catatanRefs.current[t.kunci] = el; }}
                        rows={1}
                        maxLength={500}
                        value={drafHasil[t.kunci].catatan}
                        onChange={(e) => { ubahTes(t.kunci, { catatan: e.target.value }); sesuaikanCatatan(e.currentTarget); }}
                        placeholder="Catatan singkat hasil tes…"
                        className="w-full h-12 px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm resize-none"
                      />
                    </div>
                  </div>
                ))}

                <div className="bg-gray-50 rounded-lg px-4 py-3 flex items-center justify-between mb-4">
                  <span className="text-sm text-gray-500">Rata-rata nilai (tes yang sudah diisi)</span>
                  <span className="font-extrabold text-gray-800 text-[17px]">{rataRataDraf(drafHasil)}</span>
                </div>

                <div className="mb-1">
                  <div className="text-xs font-bold text-gray-500 mb-2">STATUS AKHIR — DIPUTUSKAN ADMIN</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['belum', 'diterima', 'cadangan', 'ditolak'] as StatusAkhir[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={drafHasil.statusAkhir === st}
                        onClick={() => setDrafHasil({ ...drafHasil, statusAkhir: st })}
                        className={`px-2 py-2.5 rounded-[10px] text-[13.5px] font-bold min-h-[44px] border-[1.5px] transition-colors ${
                          drafHasil.statusAkhir === st
                            ? KELAS_RADIO_STATUS[st]
                            : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {STATUS_AKHIR_LABEL[st]}
                      </button>
                    ))}
                  </div>
                </div>

                {errorHasil && (
                  <p className="text-sm text-red-600 font-medium mt-3">{errorHasil}</p>
                )}
              </div>

              <div className="sticky bottom-0 bg-white border-t border-gray-200 px-5 py-4 flex gap-3">
                <button
                  onClick={tutupHasilEdit}
                  disabled={menyimpanHasil}
                  className="flex-1 min-h-[46px] rounded-lg border border-gray-300 text-gray-600 font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  onClick={simpanHasilUjian}
                  disabled={menyimpanHasil}
                  className="flex-1 min-h-[46px] rounded-lg bg-primary hover:bg-secondary text-white font-bold shadow-lg shadow-blue-500/30 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {menyimpanHasil && <RefreshCw className="w-4 h-4 animate-spin" />}
                  {menyimpanHasil ? 'Menyimpan...' : 'Simpan Hasil'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab Content: Notification Management */}
        {adminTab === 'notification' && (
          <div className="space-y-6">
          {/* Section 1: Pengaturan Notifikasi + Preview Notifikasi */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <button
                onClick={() => setNotifTerbuka(!notifTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={notifTerbuka ? 'Sembunyikan pengaturan notifikasi' : 'Tampilkan pengaturan notifikasi'}
              >
                <span className="font-semibold text-gray-800 flex items-center gap-2">
                  <Bell className="w-5 h-5 text-primary" />
                  Pengaturan Notifikasi
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${notifTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {notifTerbuka && (
              <div className="p-6 border-t border-gray-200">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Settings Panel */}
                  <div>
                    <div className="space-y-6">
                      {/* Toggle Active */}
                      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          {notificationSettings.isActive ? (
                            <Eye className="w-5 h-5 text-green-600" />
                          ) : (
                            <EyeOff className="w-5 h-5 text-gray-400" />
                          )}
                          <div>
                            <p className="font-medium text-gray-800">Status Notifikasi</p>
                            <p className="text-sm text-gray-500">
                              {notificationSettings.isActive ? 'Aktif - Notifikasi akan muncul' : 'Nonaktif - Tidak ada notifikasi'}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleNotificationChange('isActive', !notificationSettings.isActive)}
                          className={`relative w-14 h-7 rounded-full transition-colors ${
                            notificationSettings.isActive ? 'bg-green-500' : 'bg-gray-300'
                          }`}
                        >
                          <span className={`absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${
                            notificationSettings.isActive ? 'translate-x-7' : 'translate-x-0'
                          }`}></span>
                        </button>
                      </div>

                      {/* Type Selection */}
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Tipe Notifikasi</label>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            onClick={() => handleNotificationChange('type', 'info')}
                            className={`p-4 rounded-lg border-2 text-left transition-all ${
                              notificationSettings.type === 'info'
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <p className="font-semibold text-gray-800">Info</p>
                            <p className="text-xs text-gray-500 mt-1">Bisa ditutup, user bisa lanjut mengisi form</p>
                          </button>
                          <button
                            onClick={() => handleNotificationChange('type', 'blocking')}
                            className={`p-4 rounded-lg border-2 text-left transition-all ${
                              notificationSettings.type === 'blocking'
                                ? 'border-red-500 bg-red-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <p className="font-semibold text-gray-800">Blocking</p>
                            <p className="text-xs text-gray-500 mt-1">Tidak bisa ditutup, user tidak bisa mengisi form</p>
                          </button>
                        </div>
                      </div>

                      {/* Title Input */}
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Judul Notifikasi</label>
                        <input
                          type="text"
                          value={notificationSettings.title}
                          onChange={(e) => handleNotificationChange('title', e.target.value)}
                          placeholder={notificationSettings.type === 'blocking' ? 'Pendaftaran Ditutup' : 'Informasi Penting'}
                          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                        />
                      </div>

                      {/* Message Input */}
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Pesan Notifikasi</label>
                        <textarea
                          value={notificationSettings.message}
                          onChange={(e) => handleNotificationChange('message', e.target.value)}
                          placeholder="Masukkan pesan yang ingin ditampilkan kepada user..."
                          rows={4}
                          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all resize-none"
                        />
                      </div>

                      {/* Save Button */}
                      <button
                        onClick={saveNotificationSettings}
                        disabled={isSavingNotification}
                        className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                      >
                        {isSavingNotification ? (
                          <>
                            <RefreshCw className="w-5 h-5 animate-spin" />
                            Menyimpan...
                          </>
                        ) : (
                          <>
                            <Save className="w-5 h-5" />
                            Simpan Pengaturan
                          </>
                        )}
                      </button>
                    </div>

                  </div>

                  {/* Preview Panel */}
                  {/* Preview Panel */}
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-lg font-bold text-gray-800 mb-4">Preview Notifikasi</h3>
                      <NotificationPreview notification={notificationSettings} />
                    </div>

                    {/* Info Box */}
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                      <h4 className="font-semibold text-blue-800 mb-2">Informasi:</h4>
                      <ul className="text-sm text-blue-700 space-y-1 list-disc pl-4">
                        <li><strong>Info:</strong> Notifikasi akan muncul saat user membuka halaman form. User dapat menutup notifikasi dan melanjutkan pengisian form.</li>
                        <li><strong>Blocking:</strong> Notifikasi tidak dapat ditutup dan user tidak bisa mengisi form. Gunakan fitur ini untuk menutup pendaftaran sementara.</li>
                        <li>Pengaturan disimpan di browser admin. Untuk melihat perubahan di sisi user, pastikan user me-refresh halaman.</li>
                      </ul>
                    </div>
                  </div>

                </div>
              </div>
              )}
            </div>

          {/* Section 2: Teks Kunci Jadwal */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <button
                onClick={() => setKunciTerbuka(!kunciTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={kunciTerbuka ? 'Sembunyikan teks kunci jadwal' : 'Tampilkan teks kunci jadwal'}
              >
                <span className="font-semibold text-gray-800 flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-primary" />
                  Teks Kunci Jadwal
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${kunciTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {kunciTerbuka && (
              <div className="p-6 border-t border-gray-200">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="text-sm text-gray-500">Teks ini tampil ke orang tua di formulir. Kosongkan sebuah kolom untuk memakai teks bawaan.</span>
                    <button
                      onClick={() => resetKelompokTeks(['jadwal_buka', 'jadwal_tutup', 'jadwal_maaf'])}
                      className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors text-sm shrink-0"
                    >
                      Kembalikan ke Teks Awal
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      {fieldTeks('Gelombang berikutnya dibuka', 'jadwal_buka', 2, 'Gunakan {nama} untuk nama gelombang dan {tanggal} untuk tanggal buka.')}
                      {fieldTeks('Pendaftaran sudah ditutup', 'jadwal_tutup', 0)}
                      {fieldTeks('Kalimat penutup modal kunci', 'jadwal_maaf', 2)}
                    </div>
                    <JadwalPreview pesanBuka={contohPesanBuka} pesanTutup={teks('jadwal_tutup')} pesanMaaf={teks('jadwal_maaf')} />

                  </div>
                  <button
                    onClick={() => saveTeksNotifikasi(['jadwal_buka', 'jadwal_tutup', 'jadwal_maaf'])}
                    disabled={isSavingTeks}
                    className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-6"
                  >
                    {isSavingTeks ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        Simpan Teks Pesan
                      </>
                    )}
                  </button>
                </div>
              </div>
              )}
            </div>

          {/* Section 3: Kotak WAJIB DIBACA! */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <button
                onClick={() => setWajibTerbuka(!wajibTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={wajibTerbuka ? 'Sembunyikan kotak WAJIB DIBACA!' : 'Tampilkan kotak WAJIB DIBACA!'}
              >
                <span className="font-semibold text-gray-800 flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-primary" />
                  Kotak WAJIB DIBACA!
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${wajibTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {wajibTerbuka && (
              <div className="p-6 border-t border-gray-200">
                <div>
                  <div className="flex items-center justify-end mb-3">
                    <button
                      onClick={() => resetKelompokTeks(['wajib_intro', 'wajib_usia', 'wajib_biaya', 'wajib_biaya_catatan', 'wajib_rekening'])}
                      className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors text-sm"
                    >
                      Kembalikan ke Teks Awal
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      {fieldTeks('Teks pembuka', 'wajib_intro', 3)}
                      {fieldTeks('Syarat usia', 'wajib_usia', 0)}
                      {fieldTeks('Biaya pendaftaran', 'wajib_biaya', 0)}
                      {fieldTeks('Catatan biaya', 'wajib_biaya_catatan', 0)}
                      {fieldTeks('Detail rekening', 'wajib_rekening', 3, 'Satu baris per baris: bank, atas nama, nomor rekening.')}
                    </div>
                    <WajibPreview intro={teks('wajib_intro')} usia={teks('wajib_usia')} biaya={teks('wajib_biaya')} biayaCatatan={teks('wajib_biaya_catatan')} rekening={teks('wajib_rekening')} />

                  </div>
                  <button
                    onClick={() => saveTeksNotifikasi(['wajib_intro', 'wajib_usia', 'wajib_biaya', 'wajib_biaya_catatan', 'wajib_rekening'])}
                    disabled={isSavingTeks}
                    className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-6"
                  >
                    {isSavingTeks ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        Simpan Teks Pesan
                      </>
                    )}
                  </button>
                </div>
              </div>
              )}
            </div>

          {/* Section 4: Modal sukses terkirim */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <button
                onClick={() => setSuksesTerbuka(!suksesTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={suksesTerbuka ? 'Sembunyikan modal sukses terkirim' : 'Tampilkan modal sukses terkirim'}
              >
                <span className="font-semibold text-gray-800 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                  Modal sukses terkirim
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${suksesTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {suksesTerbuka && (
              <div className="p-6 border-t border-gray-200">
                <div>
                  <div className="flex items-center justify-end mb-3">
                    <button
                      onClick={() => resetKelompokTeks(['sukses_judul', 'sukses_ucapan', 'sukses_langkah1', 'sukses_langkah2', 'sukses_link_grup'])}
                      className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors text-sm"
                    >
                      Kembalikan ke Teks Awal
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      {fieldTeks('Judul', 'sukses_judul', 0)}
                      {fieldTeks('Ucapan terima kasih', 'sukses_ucapan', 2)}
                      {fieldTeks('Langkah 1 — cek email', 'sukses_langkah1', 2)}
                      {fieldTeks('Langkah 2 — ajakan grup', 'sukses_langkah2', 0)}
                      {fieldTeks('Tautan grup WhatsApp', 'sukses_link_grup', 0)}
                    </div>
                    <SuksesPreview judul={teks('sukses_judul')} ucapan={teks('sukses_ucapan')} langkah1={teks('sukses_langkah1')} langkah2={teks('sukses_langkah2')} linkGrup={teks('sukses_link_grup')} />

                  </div>
                  <button
                    onClick={() => saveTeksNotifikasi(['sukses_judul', 'sukses_ucapan', 'sukses_langkah1', 'sukses_langkah2', 'sukses_link_grup'])}
                    disabled={isSavingTeks}
                    className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-6"
                  >
                    {isSavingTeks ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        Simpan Teks Pesan
                      </>
                    )}
                  </button>
                </div>
              </div>
              )}
            </div>

          {/* Section 5: Pesan WA (pindahan dari tab Pesan WA) */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <button
                onClick={() => setPesanWaTerbuka(!pesanWaTerbuka)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                title={pesanWaTerbuka ? 'Sembunyikan pesan WA' : 'Tampilkan pesan WA'}
              >
                <span className="font-semibold text-gray-800 flex items-center gap-2">
                  <Send className="w-5 h-5 text-primary" />
                  Pesan WA
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${pesanWaTerbuka ? 'rotate-180' : ''}`} />
              </button>
              {pesanWaTerbuka && (
              <div className="p-6 border-t border-gray-200">
                <p className="text-sm text-gray-500 mb-6">
                  Pesan ini terisi otomatis saat nomor WA pendaftar diklik di tabel.
                  Gunakan <code className="bg-gray-100 px-1 rounded">{'{nama}'}</code> untuk nama anak
                  dan <code className="bg-gray-100 px-1 rounded">{'{linkGrup}'}</code> untuk tautan grup.
                  Kosongkan tautan grup untuk menghilangkan ajakan bergabung.
                </p>

                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Teks Pesan</label>
                    <textarea
                      value={pesanWa.pesan}
                      onChange={(e) => setPesanWa(prev => ({ ...prev, pesan: e.target.value }))}
                      rows={9}
                      className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm whitespace-pre-wrap"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Tautan Grup WhatsApp</label>
                    <input
                      type="text"
                      value={pesanWa.linkGrup}
                      onChange={(e) => setPesanWa(prev => ({ ...prev, linkGrup: e.target.value }))}
                      placeholder="https://chat.whatsapp.com/..."
                      className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Pratinjau (nama contoh: Ahmad)</label>
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-sm text-gray-800 whitespace-pre-wrap break-words">
                      {terapkanTemplateWa(pesanWa.pesan, 'Ahmad', pesanWa.linkGrup)}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      onClick={savePesanWa}
                      disabled={isSavingPesanWa}
                      className="flex-1 bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {isSavingPesanWa ? (
                        <>
                          <RefreshCw className="w-5 h-5 animate-spin" />
                          Menyimpan...
                        </>
                      ) : (
                        <>
                          <Save className="w-5 h-5" />
                          Simpan Pengaturan Pesan WA
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setPesanWa(INITIAL_PESAN_WA)}
                      className="px-5 py-3 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors"
                    >
                      Kembalikan ke Teks Awal
                    </button>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
        )}

        {/* Tab Content: Gelombang */}
        {adminTab === 'gelombang' && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              Pengaturan Gelombang
            </h3>

            <div className="space-y-3">
              {daftarGelombang.map((g) => (
                <div key={g.id} className="flex flex-col md:flex-row gap-3 md:items-center p-4 bg-gray-50 rounded-lg">
                  <input
                    type="text"
                    value={g.nama}
                    onChange={(e) => ubahGelombang(g.id, 'nama', e.target.value)}
                    placeholder="Nama gelombang"
                    className="flex-1 px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm font-medium"
                  />
                  <div className="flex gap-2 items-center">
                    <input
                      type="date"
                      value={g.tanggalMulai || ''}
                      onChange={(e) => ubahGelombang(g.id, 'tanggalMulai', e.target.value)}
                      className="px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm"
                    />
                    <span className="text-gray-400 text-sm">s.d.</span>
                    <input
                      type="date"
                      value={g.tanggalAkhir || ''}
                      onChange={(e) => ubahGelombang(g.id, 'tanggalAkhir', e.target.value)}
                      className="px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm"
                    />
                  </div>
                  <span className="text-xs text-gray-500 whitespace-nowrap">{hitungGelombang(g.nama)} pendaftar</span>
                  <button
                    onClick={() => setHapusGelombang(g)}
                    className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-full transition-colors self-start md:self-auto"
                    title={`Hapus ${g.nama}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              onClick={tambahGelombang}
              className="mt-4 w-full py-3 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-600 hover:border-primary hover:text-primary transition-colors"
            >
              + Tambah Gelombang
            </button>

            <button
              onClick={saveGelombang}
              disabled={isSavingGelombang}
              className="mt-4 w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
            >
              {isSavingGelombang ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  Simpan Pengaturan Gelombang
                </>
              )}
            </button>
          </div>
        )}

        {/* Modal konfirmasi hapus gelombang */}
        {hapusGelombang && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-fade-in-up">
              <h3 className="text-xl font-bold text-center text-gray-900 mb-2">Hapus {hapusGelombang.nama}?</h3>
              <p className="text-center text-gray-500 mb-6">
                Gelombang ini akan dihapus. Pendaftar di dalamnya akan dihitung ulang ke gelombang lain setelah disimpan.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setHapusGelombang(null)}
                  className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  onClick={() => {
                    setDaftarGelombang(prev => prev.filter(g => g.id !== hapusGelombang.id));
                    setHapusGelombang(null);
                  }}
                  className="px-5 py-2.5 text-white bg-red-600 hover:bg-red-700 rounded-lg font-medium shadow-lg transition-all"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Hapus Pendaftar */}
        {hapusPendaftar && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-fade-in-up">
              <h3 className="text-xl font-bold text-center text-gray-900 mb-2">Hapus {hapusPendaftar.namaLengkap || 'pendaftar ini'}?</h3>
              <p className="text-center text-gray-500 mb-6">
                Data pendaftar dihapus dari dashboard, Sheet "Data Pendaftar", dan file
                dokumennya di Drive. Tindakan ini tidak bisa dibatalkan.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setHapusPendaftar(null)}
                  disabled={menghapusPendaftar}
                  className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  onClick={hapusPendaftarSubmit}
                  disabled={menghapusPendaftar}
                  className="px-5 py-2.5 text-white bg-red-600 hover:bg-red-700 rounded-lg font-medium shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {menghapusPendaftar && <RefreshCw className="w-4 h-4 animate-spin" />}
                  {menghapusPendaftar ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Hapus Semua Pendaftar */}
        {tampilkanHapusSemua && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-fade-in-up">
              <div className="flex items-start justify-between mb-4">
                <h3 className="text-xl font-bold text-gray-900">Konfirmasi Hapus Semua</h3>
                <button
                  onClick={tutupHapusSemua}
                  disabled={menghapusSemua}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 disabled:opacity-50"
                  title="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-red-600 mb-3">
                Tindakan ini akan menghapus semua data pendaftar ({submissions.length} pendaftar) secara permanen dan tidak dapat dibatalkan. Data dihapus dari dashboard, Sheet "Data Pendaftar", dan file dokumennya di Drive.
              </p>
              <p className="text-gray-600 mb-5">
                Ketik <span className="font-bold text-gray-900">HAPUS SEMUA</span> untuk melanjutkan, lalu masukkan password login Anda.
              </p>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Ketik HAPUS SEMUA</label>
              <input
                type="text"
                value={ketikHapusSemua}
                onChange={(e) => setKetikHapusSemua(e.target.value)}
                placeholder="HAPUS SEMUA"
                disabled={menghapusSemua}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none mb-4 disabled:opacity-50"
              />
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Password Login</label>
              <input
                type="password"
                value={passwordHapusSemua}
                onChange={(e) => setPasswordHapusSemua(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') hapusSemuaSubmit(); }}
                placeholder="Password Anda"
                disabled={menghapusSemua}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none disabled:opacity-50"
              />
              {errorHapusSemua && (
                <p className="text-sm text-red-600 mt-2">{errorHapusSemua}</p>
              )}
              <div className="flex gap-3 justify-end mt-5">
                <button
                  onClick={tutupHapusSemua}
                  disabled={menghapusSemua}
                  className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  onClick={hapusSemuaSubmit}
                  disabled={menghapusSemua || ketikHapusSemua !== 'HAPUS SEMUA' || !passwordHapusSemua}
                  className="px-5 py-2.5 text-white bg-red-600 hover:bg-red-700 rounded-lg font-medium shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {menghapusSemua && <RefreshCw className="w-4 h-4 animate-spin" />}
                  {menghapusSemua ? 'Menghapus...' : 'Hapus Semua'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation (mobile) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-4">
          {([
            { id: 'data', label: 'Pendaftar', icon: Database },
            { id: 'hasil', label: 'Hasil Ujian', icon: GraduationCap },
            { id: 'notification', label: 'Notifikasi', icon: Bell },
            { id: 'gelombang', label: 'Gelombang', icon: Layers },
          ] as const).map((item) => {
            const aktif = adminTab === item.id;
            const Ikon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setAdminTab(item.id)}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${aktif ? 'text-primary' : 'text-gray-500 hover:text-gray-700'}`}
              >
                <Ikon className="w-5 h-5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
      </>
    );
  };

  const renderForm = () => (
    <div className="max-w-4xl mx-auto px-4 py-8 animate-fade-in-up relative">
      {/* Blocking Overlay */}
      {isFormBlocked && (
        <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center">
          <div className="text-center p-8">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Bell className="w-8 h-8 text-red-600" />
            </div>
            <h3 className="text-xl font-bold text-red-800 mb-2">Pendaftaran Ditutup</h3>
            <p className="text-gray-600">{pesanOverlay}</p>
          </div>
        </div>
      )}

      <InfoHeader
        intro={teks('wajib_intro')}
        usia={teks('wajib_usia')}
        biaya={teks('wajib_biaya')}
        biayaCatatan={teks('wajib_biaya_catatan')}
        rekening={teks('wajib_rekening')}
      />

      <form key={formKey} onSubmit={onPreSubmit} noValidate>
        {/* Data Siswa */}
        <FormSection title="Data Calon Siswa" icon={<User className="w-5 h-5" />}>
            <InputField 
              label="Nama Lengkap" 
              name="namaLengkap" 
              value={formData.namaLengkap} 
              onChange={handleChange} 
              placeholder="Sesuai Akta Lahir" 
              required 
              error={errors.namaLengkap}
            />
            <SelectField 
              label="Jenis Kelamin" 
              name="jenisKelamin"
              value={formData.jenisKelamin}
              onChange={handleChange}
              options={OPTIONS.jenisKelamin}
              required
              error={errors.jenisKelamin}
            />
            <InputField 
              label="NIK" 
              name="nik" 
              type="number"
              value={formData.nik} 
              onChange={handleChange} 
              required
              error={errors.nik}
            />
            <InputField 
              label="Nomor KK" 
              name="noKK" 
              type="number"
              value={formData.noKK} 
              onChange={handleChange} 
              required
              error={errors.noKK}
            />
            <InputField 
              label="Tempat Lahir" 
              name="tempatLahir" 
              value={formData.tempatLahir} 
              onChange={handleChange} 
              required
              error={errors.tempatLahir}
            />
            <InputField 
              label="Tanggal Lahir" 
              name="tanggalLahir" 
              type="date" 
              value={formData.tanggalLahir} 
              onChange={handleChange} 
              required
              error={errors.tanggalLahir}
            />
            <InputField 
              label="NISN" 
              name="nisn" 
              value={formData.nisn} 
              onChange={handleChange} 
              required
              error={errors.nisn}
              helperText={
                <span className="block space-y-1">
                  <span className="block">NISN dapat dilihat pada halaman identitas rapor siswa atau ijazah.</span>
                  <span className="block">Tulis tanda – apabila belum memiliki NISN atau tidak bersekolah di TK/RA.</span>
                </span>
              }
            />
            <InputField 
              label="Asal Sekolah (TK/RA)" 
              name="asalSekolah" 
              value={formData.asalSekolah} 
              onChange={handleChange} 
              required
              error={errors.asalSekolah}
              helperText='Tulis tanda – apabila tidak bersekolah di TK/RA'
            />
            <InputField 
              label="Alamat Asal Sekolah" 
              name="alamatAsalSekolah" 
              value={formData.alamatAsalSekolah} 
              onChange={handleChange} 
              required
              error={errors.alamatAsalSekolah}
              helperText='Tulis tanda – apabila tidak bersekolah di TK/RA'
            />
            <InputField 
              label="Anak Keberapa" 
              name="anakKeberapa" 
              type="number"
              value={formData.anakKeberapa} 
              onChange={handleChange} 
              required
              error={errors.anakKeberapa}
            />
             <InputField 
              label="Jumlah Saudara" 
              name="jumlahSaudara" 
              type="number"
              value={formData.jumlahSaudara} 
              onChange={handleChange} 
              required
              error={errors.jumlahSaudara}
            />
            <InputField 
              label="Tinggi Badan (cm)" 
              name="tinggiBadan" 
              type="number"
              value={formData.tinggiBadan} 
              onChange={handleChange} 
              required
              error={errors.tinggiBadan}
            />
            <InputField 
              label="Berat Badan (kg)" 
              name="beratBadan" 
              type="number"
              value={formData.beratBadan} 
              onChange={handleChange} 
              required
              error={errors.beratBadan}
            />
            <InputField 
              label="Riwayat Penyakit" 
              name="riwayatPenyakit" 
              value={formData.riwayatPenyakit} 
              onChange={handleChange} 
            />
            <InputField 
              label="Kelainan Jasmani" 
              name="kelainanJasmani" 
              value={formData.kelainanJasmani} 
              onChange={handleChange} 
            />
          </FormSection>

          {/* Alamat & Tempat Tinggal */}
          <FormSection title="Alamat & Tempat Tinggal" icon={<MapPin className="w-5 h-5" />}>
            <InputField 
              label="Alamat Jalan" 
              name="alamatJalan" 
              className="md:col-span-2"
              value={formData.alamatJalan} 
              onChange={handleChange} 
              placeholder="Nama Jalan, Gg, No. Rumah"
              required
              error={errors.alamatJalan}
            />
            <InputField 
              label="Desa / Kelurahan" 
              name="desaKelurahan" 
              value={formData.desaKelurahan} 
              onChange={handleChange} 
              required
              error={errors.desaKelurahan}
            />
            <InputField 
              label="Kecamatan" 
              name="kecamatan" 
              value={formData.kecamatan} 
              onChange={handleChange} 
              required
              error={errors.kecamatan}
            />
            <InputField 
              label="RT / RW" 
              name="rtRw" 
              value={formData.rtRw} 
              onChange={handleChange} 
              placeholder="Contoh: 001/002"
            />
            <SelectField
              label="Tempat Tinggal"
              name="tempatTinggal"
              value={formData.tempatTinggal}
              onChange={handleChange}
              options={OPTIONS.tempatTinggal}
              required
              error={errors.tempatTinggal}
            />
            {formData.tempatTinggal === 'Lainnya' && (
              <InputField
                label="Tempat Tinggal Lainnya"
                name="tempatTinggalLainnya"
                value={formData.tempatTinggalLainnya}
                onChange={handleChange}
                placeholder="Tulis di sini"
                required
                error={errors.tempatTinggalLainnya}
              />
            )}
            <SelectField
              label="Moda Transportasi"
              name="modaTransportasi"
              value={formData.modaTransportasi}
              onChange={handleChange}
              options={OPTIONS.modaTransportasi}
              required
              error={errors.modaTransportasi}
            />
            {formData.modaTransportasi === 'Lainnya' && (
              <InputField
                label="Moda Transportasi Lainnya"
                name="modaTransportasiLainnya"
                value={formData.modaTransportasiLainnya}
                onChange={handleChange}
                placeholder="Tulis di sini"
                required
                error={errors.modaTransportasiLainnya}
              />
            )}
            <InputField 
              label="Jarak Rumah ke SD IT Nurul Kautsar (km)" 
              name="jarakSekolah" 
              type="number"
              step="0.1" 
              value={formData.jarakSekolah} 
              onChange={handleChange} 
              required
              error={errors.jarakSekolah}
            />
          </FormSection>

          {/* Data Orang Tua */}
          <FormSection title="Data Orang Tua" icon={<Users className="w-5 h-5" />}>
            <div className="md:col-span-2 text-lg font-semibold text-gray-700 border-b pb-2 mt-2 mb-4">Ayah Kandung</div>
            
            <InputField label="Nama Ayah" name="namaAyah" value={formData.namaAyah} onChange={handleChange} placeholder="Sesuai KK" required error={errors.namaAyah} />
            <InputField label="NIK Ayah" name="nikAyah" type="number" value={formData.nikAyah} onChange={handleChange} required error={errors.nikAyah} />
            <InputField label="Tanggal Lahir Ayah" name="tanggalLahirAyah" type="date" value={formData.tanggalLahirAyah} onChange={handleChange} required error={errors.tanggalLahirAyah} />
            <SelectField label="Pendidikan Terakhir" name="pendidikanAyah" value={formData.pendidikanAyah} onChange={handleChange} options={OPTIONS.pendidikan} required error={errors.pendidikanAyah} />
            {formData.pendidikanAyah === 'Lainnya' && (
              <InputField label="Pendidikan Terakhir Ayah Lainnya" name="pendidikanAyahLainnya" value={formData.pendidikanAyahLainnya} onChange={handleChange} placeholder="Tulis di sini" required error={errors.pendidikanAyahLainnya} />
            )}
            <InputField label="Pekerjaan Ayah" name="pekerjaanAyah" value={formData.pekerjaanAyah} onChange={handleChange} required error={errors.pekerjaanAyah} />
            <SelectField label="Penghasilan Ayah" name="penghasilanAyah" value={formData.penghasilanAyah} onChange={handleChange} options={OPTIONS.penghasilan} required error={errors.penghasilanAyah} />

            <div className="md:col-span-2 text-lg font-semibold text-gray-700 border-b pb-2 mt-6 mb-4">Ibu Kandung</div>

            <InputField label="Nama Ibu" name="namaIbu" value={formData.namaIbu} onChange={handleChange} placeholder="Sesuai KK" required error={errors.namaIbu} />
            <InputField label="NIK Ibu" name="nikIbu" type="number" value={formData.nikIbu} onChange={handleChange} required error={errors.nikIbu} />
            <InputField label="Tanggal Lahir Ibu" name="tanggalLahirIbu" type="date" value={formData.tanggalLahirIbu} onChange={handleChange} required error={errors.tanggalLahirIbu} />
            <SelectField label="Pendidikan Terakhir" name="pendidikanIbu" value={formData.pendidikanIbu} onChange={handleChange} options={OPTIONS.pendidikan} required error={errors.pendidikanIbu} />
            {formData.pendidikanIbu === 'Lainnya' && (
              <InputField label="Pendidikan Terakhir Ibu Lainnya" name="pendidikanIbuLainnya" value={formData.pendidikanIbuLainnya} onChange={handleChange} placeholder="Tulis di sini" required error={errors.pendidikanIbuLainnya} />
            )}
            <InputField label="Pekerjaan Ibu" name="pekerjaanIbu" value={formData.pekerjaanIbu} onChange={handleChange} required error={errors.pekerjaanIbu} />
            <SelectField label="Penghasilan Ibu" name="penghasilanIbu" value={formData.penghasilanIbu} onChange={handleChange} options={OPTIONS.penghasilan} required error={errors.penghasilanIbu} />
          </FormSection>

          {/* Data Wali (Opsional) */}
          <FormSection title="Data Wali (Opsional)" icon={<User className="w-5 h-5" />}>
             <InputField label="Nama Wali" name="namaWali" value={formData.namaWali} onChange={handleChange} />
             <InputField label="NIK Wali" name="nikWali" type="number" value={formData.nikWali} onChange={handleChange} />
             <InputField label="Tanggal Lahir Wali" name="tanggalLahirWali" type="date" value={formData.tanggalLahirWali} onChange={handleChange} />
             <SelectField label="Pendidikan Terakhir" name="pendidikanWali" value={formData.pendidikanWali} onChange={handleChange} options={OPTIONS.pendidikan} />
             {formData.pendidikanWali === 'Lainnya' && (
               <InputField label="Pendidikan Terakhir Wali Lainnya" name="pendidikanWaliLainnya" value={formData.pendidikanWaliLainnya} onChange={handleChange} placeholder="Tulis di sini" error={errors.pendidikanWaliLainnya} />
             )}
             <InputField label="Pekerjaan Wali" name="pekerjaanWali" value={formData.pekerjaanWali} onChange={handleChange} />
             <SelectField label="Penghasilan Wali" name="penghasilanWali" value={formData.penghasilanWali} onChange={handleChange} options={OPTIONS.penghasilan} />
          </FormSection>

          {/* Kontak */}
          <FormSection title="Kontak & Berkas" icon={<Smartphone className="w-5 h-5" />}>
            <InputField 
              label="Nomor Whatsapp" 
              name="noWhatsapp" 
              type="tel"
              value={formData.noWhatsapp} 
              onChange={handleChange} 
              placeholder="08xxxxxxxxxx"
              required
              error={errors.noWhatsapp}
            />
            <InputField 
              label="Email" 
              name="email" 
              type="email"
              value={formData.email} 
              onChange={handleChange} 
              required
              error={errors.email}
              helperText={
                <span className="block mt-1 space-y-1">
                  <span className="block">Pastikan email yang digunakan aktif dan dapat diakses. Bukti pendaftaran akan dikirim ke email Anda.</span>
                  <span className="block">Contoh: namasaya@gmail.com</span>
                  <span className="block italic text-red-500">*Cukup masukkan satu alamat email. Bukti pendaftaran tidak akan terkirim apabila Anda memasukkan lebih dari satu alamat email.</span>
                </span>
              }
            />

            <div className="md:col-span-2 border-t my-4"></div>

            <FileInputField 
              label="Foto Calon Siswa" 
              name="fileFoto" 
              required 
              onChange={handleFileChange} 
              accept="image/*,.pdf,application/pdf"
              helperText="File Gambar (PDF/JPG/PNG), latar belakang merah/biru."
              error={errors.fileFoto}
              warning={peringatanPdf.fileFoto}
            />
            <FileInputField 
              label="Kartu Keluarga (KK)" 
              name="fileKK" 
              required 
              onChange={handleFileChange}
              accept="image/*,.pdf,application/pdf"
              helperText="File Gambar (PDF/JPG/PNG). Pastikan teks di file terbaca dengan jelas."
              error={errors.fileKK}
              warning={peringatanPdf.fileKK}
            />
            <FileInputField 
              label="Akta Kelahiran" 
              name="fileAkta" 
              required 
              onChange={handleFileChange}
              accept="image/*,.pdf,application/pdf"
              helperText="File Gambar (PDF/JPG/PNG). Pastikan teks di file terbaca dengan jelas."
              error={errors.fileAkta}
              warning={peringatanPdf.fileAkta}
            />
            <FileInputField 
              label="Bukti Transfer Pendaftaran" 
              name="fileTransfer" 
              required 
              onChange={handleFileChange} 
              accept="image/*,.pdf,application/pdf"
              helperText="File Gambar (PDF/JPG/PNG). Pastikan teks di file terbaca dengan jelas."
              error={errors.fileTransfer}
              warning={peringatanPdf.fileTransfer}
            />
          </FormSection>

        {/* Submit Action */}
        <div className="mt-8 flex flex-col items-center justify-center gap-4">
          <div className="flex w-full items-start gap-3 rounded-xl border-[1.5px] border-[#d92d20] bg-[#fef3f2] px-4 py-3.5">
            <span aria-hidden="true" className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d92d20] text-white">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v9" />
                <path d="M12 18.5v.5" />
              </svg>
            </span>
            <p className="m-0 text-left text-[0.95rem] font-semibold leading-[1.55] text-[#b42318]">
              Perhatian, Panitia berhak membatalkan pendaftaran apabila di kemudian hari ditemukan bahwa data atau informasi yang diberikan tidak benar, tidak lengkap, atau tidak sesuai dengan kondisi yang sebenarnya.
            </p>
          </div>
          <button 
            type="submit" 
            className="bg-primary hover:bg-secondary text-white px-12 py-3 rounded-xl font-bold text-lg shadow-lg shadow-blue-500/30 transition-all transform hover:-translate-y-1 flex items-center justify-center gap-2 w-full md:w-auto"
          >
            <Send className="w-5 h-5" />
            Kirim Formulir
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen pb-12 bg-gray-50 font-sans">
      {renderHeader()}
      
      {currentView === 'form' && renderForm()}
      {currentView === 'login' && renderLoginForm()}
      {currentView === 'dashboard' && renderDashboard()}

      {/* Overlays */}
      <ConfirmDialog
        isOpen={showConfirm}
        onCancel={() => setShowConfirm(false)}
        onConfirm={onFinalSubmit}
        isSubmitting={isSubmitting}
      />

      <SuccessNotification
        isOpen={showSuccess}
        onClose={() => setShowSuccess(false)}
        judul={teks('sukses_judul')}
        ucapan={teks('sukses_ucapan')}
        langkah1={teks('sukses_langkah1')}
        langkah2={teks('sukses_langkah2')}
        linkGrup={teks('sukses_link_grup')}
      />

      {/* User Notification Modal */}
      {showUserNotification && (
        <UserNotificationModal
          notification={notifikasiEfektif}
          onClose={handleCloseUserNotification}
          isBlocked={isFormBlocked}
          teksMaaf={teks('jadwal_maaf')}
          onAdminLogin={() => {
            setShowUserNotification(false);
            setCurrentView('login');
          }}
        />
      )}
    </div>
  );
}

export default App;
