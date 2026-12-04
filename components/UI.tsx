import React, { useState } from 'react';
import { AlertCircle, CheckCircle, Info, Upload, X, AlertTriangle, Settings } from 'lucide-react';
import { NotificationSettings } from '../types';
import { TEKS_DEFAULT } from '../api/lib/teks.js';

// Tebalkan frasa persis bila masih ada di teks (teks bisa diubah admin
// dari tab Notifikasi; bila frasanya dihapus, tampil biasa tanpa error).
const tebalkan = (t: string, frasa: string): React.ReactNode => {
  if (!frasa || !t.includes(frasa)) return t;
  const bagian = t.split(frasa);
  return (<>{bagian.map((b, i) => (
    <React.Fragment key={i}>{i > 0 && <strong>{frasa}</strong>}{b}</React.Fragment>
  ))}</>);
};

// --- Types ---
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  required?: boolean;
  helperText?: React.ReactNode;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: string[];
  error?: string;
  required?: boolean;
}

interface FileInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  warning?: string;
  required?: boolean;
  helperText?: string;
}

// --- Components ---

export const FormSection: React.FC<{ title: string; icon?: React.ReactNode; children: React.ReactNode }> = ({ title, icon, children }) => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 mb-8">
    <div className="flex items-center gap-2 mb-6 border-b pb-2 border-gray-100">
      {icon && <span className="text-primary">{icon}</span>}
      <h2 className="text-xl font-bold text-gray-800">{title}</h2>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {children}
    </div>
  </div>
);

export const InputField: React.FC<InputProps> = ({ label, error, required, className, helperText, ...props }) => (
  <div className="flex flex-col gap-1">
    <label className="text-sm font-semibold text-gray-700">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    <input
      className={`px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 transition-all ${
        error ? 'border-red-500 focus:ring-red-200' : 'border-gray-300 focus:ring-blue-200 focus:border-blue-500'
      } ${className}`}
      {...props}
    />
    {helperText && <div className="text-xs text-gray-500 mt-1">{helperText}</div>}
    {error && <span className="text-xs text-red-500 mt-1">{error}</span>}
  </div>
);

export const SelectField: React.FC<SelectProps> = ({ label, options, error, required, ...props }) => (
  <div className="flex flex-col gap-1">
    <label className="text-sm font-semibold text-gray-700">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    <div className="relative">
      <select
        className={`w-full px-4 py-2 rounded-lg border appearance-none bg-white focus:outline-none focus:ring-2 transition-all ${
          error ? 'border-red-500 focus:ring-red-200' : 'border-gray-300 focus:ring-blue-200 focus:border-blue-500'
        }`}
        {...props}
      >
        <option value="">-- Pilih --</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-gray-500">
        <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
          <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
        </svg>
      </div>
    </div>
    {error && <span className="text-xs text-red-500 mt-1">{error}</span>}
  </div>
);

export const FileInputField: React.FC<FileInputProps> = ({ label, error, warning, required, helperText, onChange, ...props }) => {
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Jalankan onChange dari parent (App.tsx) terlebih dahulu untuk validasi
    if (onChange) onChange(e);

    // Cek apakah file masih ada (mungkin dihapus parent jika size > 10MB)
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
    } else {
      setFileName(null);
    }
  };

  return (
    <div className="flex flex-col gap-2 md:col-span-2">
      <label className="text-sm font-semibold text-gray-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      
      <div className={`flex items-center justify-between p-3 border rounded-xl transition-all duration-200 ${
        error 
          ? 'border-red-300 bg-red-50' 
          : fileName 
            ? 'border-green-500 bg-green-50 ring-1 ring-green-500' 
            : 'border-gray-300 bg-white hover:border-primary hover:shadow-sm'
      }`}>
        <div className="flex items-center gap-3 overflow-hidden pr-2">
          <div className={`flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
            fileName ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'
          }`}>
            {fileName ? <CheckCircle className="w-5 h-5" /> : <Upload className="w-5 h-5" />}
          </div>
          <div className="flex flex-col min-w-0">
            <span className={`text-sm font-medium truncate ${fileName ? 'text-gray-900' : 'text-gray-500'}`}>
              {fileName || 'Belum ada file dipilih'}
            </span>
            {fileName && (
              <span className="text-xs text-green-600 font-bold flex items-center gap-1 animate-pulse">
                Berhasil Upload
              </span>
            )}
          </div>
        </div>

        <label className="flex-shrink-0">
          <span className={`cursor-pointer inline-flex items-center px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
            fileName
              ? 'text-gray-500 hover:text-gray-700 bg-transparent'
              : 'bg-primary text-white hover:bg-blue-700 shadow-md shadow-blue-500/20 hover:shadow-blue-500/40'
          }`}>
            {fileName ? 'Ganti' : 'Pilih File'}
          </span>
          <input 
            type="file" 
            className="sr-only" 
            onChange={handleFileChange} 
            {...props} 
          />
        </label>
      </div>
      
      <div className="flex justify-between items-start px-1">
        <span className="text-xs text-gray-400">{helperText}</span>
        {error && <span className="text-xs font-semibold text-red-500">{error}</span>}
      </div>
      {warning && <span className="text-xs text-amber-600 px-1">{warning}</span>}
    </div>
  );
};

export const InfoHeader: React.FC<{
  intro?: string; usia?: string; biaya?: string; biayaCatatan?: string; rekening?: string;
}> = ({
  intro = TEKS_DEFAULT.wajib_intro,
  usia = TEKS_DEFAULT.wajib_usia,
  biaya = TEKS_DEFAULT.wajib_biaya,
  biayaCatatan = TEKS_DEFAULT.wajib_biaya_catatan,
  rekening = TEKS_DEFAULT.wajib_rekening,
}) => (
  <div className="bg-yellow-50 border-l-4 border-accent p-4 md:p-6 mb-8 rounded-r-lg shadow-sm">
    <div className="flex items-start">
      <div className="flex-shrink-0">
        <AlertCircle className="h-6 w-6 text-accent" />
      </div>
      <div className="ml-3">
        <h3 className="text-lg font-bold text-yellow-800">WAJIB DIBACA!</h3>
        <div className="mt-2 text-sm text-yellow-700 space-y-3">
          <p>
            {tebalkan(intro, 'DAPODIK (DATA POKOK PENDIDIKAN)')}
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>{tebalkan(usia, '6 (enam) tahun')}</li>
          </ul>
          <div className="bg-white/50 p-3 rounded-md border border-yellow-200">
            <p className="font-semibold text-red-600">
              {biaya}
            </p>
            <p className="text-xs mt-1">{biayaCatatan}</p>
            <div className="mt-2 font-mono text-sm bg-white p-2 rounded inline-block">
              {rekening.split('\n').map((s) => s.trim()).filter(Boolean).map((baris, i) => (
                <p key={i}>{baris}</p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export const ConfirmDialog: React.FC<{ isOpen: boolean; onConfirm: () => void; onCancel: () => void; isSubmitting: boolean }> = ({ isOpen, onConfirm, onCancel, isSubmitting }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm transition-all">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-fade-in-up">
        <div className="flex items-center justify-center w-12 h-12 mx-auto bg-blue-100 rounded-full mb-4">
          <Info className="w-6 h-6 text-primary" />
        </div>
        <h3 className="text-xl font-bold text-center text-gray-900 mb-2">Konfirmasi Pengiriman</h3>
        <p className="text-center text-gray-500 mb-6">
          Apakah Anda yakin semua data sudah benar dan ingin mengirim formulir?
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium transition-colors disabled:opacity-50"
          >
            Batal, Cek Lagi
          </button>
          <button
            onClick={onConfirm}
            disabled={isSubmitting}
            className="px-5 py-2.5 text-white bg-primary hover:bg-blue-700 rounded-lg font-medium shadow-lg shadow-blue-500/30 transition-all flex items-center gap-2 disabled:opacity-70"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Mengirim...
              </>
            ) : (
              'Ya, Kirim Data'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export const SuccessNotification: React.FC<{
  isOpen: boolean; onClose: () => void;
  judul?: string; ucapan?: string; langkah1?: string; langkah2?: string; linkGrup?: string;
}> = ({
  isOpen,
  onClose,
  judul = TEKS_DEFAULT.sukses_judul,
  ucapan = TEKS_DEFAULT.sukses_ucapan,
  langkah1 = TEKS_DEFAULT.sukses_langkah1,
  langkah2 = TEKS_DEFAULT.sukses_langkah2,
  linkGrup = TEKS_DEFAULT.sukses_link_grup,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm transition-all">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 animate-fade-in-scale text-center relative overflow-hidden">
        {/* Decorative Background Element */}
        <div className="absolute top-0 left-0 w-full h-2 bg-green-500"></div>

        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle className="w-10 h-10 text-green-600" />
        </div>

        <h4 className="text-2xl font-bold text-gray-900 mb-3">{judul}</h4>
        <p className="text-gray-500 mb-6 leading-relaxed">
          {ucapan}
        </p>

        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6 text-left text-sm">
            <p className="font-bold text-blue-800 mb-2">Langkah Selanjutnya:</p>
            <ol className="list-decimal pl-4 space-y-2 text-gray-700">
                <li>{tebalkan(langkah1, 'cetak / print out')}</li>
                <li>
                    {langkah2}<br/>
                    <a
                        href={linkGrup}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary font-bold hover:underline break-words block mt-1"
                    >
                        {linkGrup}
                    </a>
                </li>
            </ol>
        </div>

        <button
          onClick={onClose}
          className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-green-500/30 transform hover:-translate-y-0.5"
        >
          Selesai
        </button>
      </div>
    </div>
  );
};

// User Notification Modal - Appears when admin notification is active
export const UserNotificationModal: React.FC<{
  notification: NotificationSettings;
  onClose: () => void;
  isBlocked: boolean;
  onAdminLogin?: () => void;
  teksMaaf?: string;
}> = ({ notification, onClose, isBlocked, onAdminLogin, teksMaaf = TEKS_DEFAULT.jadwal_maaf }) => {
  if (!notification.isActive) return null;

  const isBlocking = notification.type === 'blocking';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 animate-fade-in-up relative overflow-hidden">
        {/* Decorative top bar */}
        <div className={`absolute top-0 left-0 w-full h-2 ${isBlocking ? 'bg-red-500' : 'bg-blue-500'}`}></div>

        {/* Admin login button - only for blocking type */}
        {isBlocking && onAdminLogin && (
          <button
            onClick={onAdminLogin}
            className="absolute top-4 right-4 p-2 text-gray-300 hover:text-gray-500 hover:bg-gray-100 rounded-full transition-colors"
            title="Admin Login"
          >
            <Settings className="w-5 h-5" />
          </button>
        )}

        {/* Close button - only for info type */}
        {!isBlocking && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Icon */}
        <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
          isBlocking ? 'bg-red-100' : 'bg-blue-100'
        }`}>
          {isBlocking ? (
            <AlertTriangle className="w-8 h-8 text-red-600" />
          ) : (
            <Info className="w-8 h-8 text-blue-600" />
          )}
        </div>

        {/* Title */}
        <h3 className={`text-xl font-bold text-center mb-3 ${
          isBlocking ? 'text-red-800' : 'text-gray-900'
        }`}>
          {notification.title || (isBlocking ? 'Pendaftaran Ditutup' : 'Informasi')}
        </h3>

        {/* Message */}
        <div className={`text-center mb-6 leading-relaxed whitespace-pre-wrap ${
          isBlocking ? 'text-red-700' : 'text-gray-600'
        }`}>
          {notification.message || 'Tidak ada pesan'}
        </div>

        {/* Action buttons */}
        {isBlocking ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
            <p className="text-sm text-red-700 font-medium">
              {teksMaaf}
            </p>
          </div>
        ) : (
          <button
            onClick={onClose}
            className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-blue-500/30"
          >
            Saya Mengerti
          </button>
        )}
      </div>
    </div>
  );
};

// Notification Preview Component for Admin
export const NotificationPreview: React.FC<{ notification: NotificationSettings }> = ({ notification }) => {
  const isBlocking = notification.type === 'blocking';

  return (
    <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 bg-gray-50">
      <p className="text-xs text-gray-500 uppercase font-semibold mb-3 text-center">Preview Tampilan User</p>

      <div className="bg-white rounded-xl shadow-lg p-4 relative overflow-hidden max-w-sm mx-auto">
        {/* Mini top bar */}
        <div className={`absolute top-0 left-0 w-full h-1 ${isBlocking ? 'bg-red-500' : 'bg-blue-500'}`}></div>

        {/* Mini icon */}
        <div className={`w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2 ${
          isBlocking ? 'bg-red-100' : 'bg-blue-100'
        }`}>
          {isBlocking ? (
            <AlertTriangle className="w-5 h-5 text-red-600" />
          ) : (
            <Info className="w-5 h-5 text-blue-600" />
          )}
        </div>

        {/* Title */}
        <h4 className={`text-sm font-bold text-center mb-2 ${
          isBlocking ? 'text-red-800' : 'text-gray-900'
        }`}>
          {notification.title || (isBlocking ? 'Pendaftaran Ditutup' : 'Informasi')}
        </h4>

        {/* Message */}
        <p className={`text-xs text-center mb-3 line-clamp-3 ${
          isBlocking ? 'text-red-700' : 'text-gray-600'
        }`}>
          {notification.message || 'Tidak ada pesan'}
        </p>

        {/* Mini button */}
        {isBlocking ? (
          <div className="bg-red-50 border border-red-200 rounded p-2 text-center">
            <p className="text-xs text-red-700">Pendaftaran tidak dapat dilanjutkan</p>
          </div>
        ) : (
          <div className="bg-primary text-white text-xs font-bold py-2 rounded text-center">
            Saya Mengerti
          </div>
        )}
      </div>
    </div>
  );
};

// Preview pesan kunci jadwal — cermin mini modal blocking yang dilihat
// user saat form terkunci ("Pendaftaran Ditutup"). Dua varian:
// sebelum gelombang dibuka (jadwal_buka, {nama}/{tanggal} sudah diisi
// contoh) dan setelah semua gelombang ditutup (jadwal_tutup).
export const JadwalPreview: React.FC<{ pesanBuka: string; pesanTutup: string; pesanMaaf: string }> = ({ pesanBuka, pesanTutup, pesanMaaf = TEKS_DEFAULT.jadwal_maaf }) => {
  const Mini = ({ caption, pesan }: { caption: string; pesan: string }) => (
    <div>
      <p className="text-xs text-gray-500 font-semibold mb-2 text-center">{caption}</p>
      <div className="bg-white rounded-xl shadow-lg p-4 relative overflow-hidden max-w-sm mx-auto">
        <div className="absolute top-0 left-0 w-full h-1 bg-red-500"></div>
        <div className="w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2 bg-red-100">
          <AlertTriangle className="w-5 h-5 text-red-600" />
        </div>
        <h4 className="text-sm font-bold text-center mb-2 text-red-800">Pendaftaran Ditutup</h4>
        <p className="text-xs text-center mb-3 text-red-700 whitespace-pre-wrap">{pesan || 'Tidak ada pesan'}</p>
        <div className="bg-red-50 border border-red-200 rounded p-2 text-center">
          <p className="text-xs text-red-700">{pesanMaaf}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 bg-gray-50 space-y-5">
      <p className="text-xs text-gray-500 uppercase font-semibold text-center">Preview Tampilan User</p>
      <Mini caption="Sebelum gelombang dibuka" pesan={pesanBuka} />
      <Mini caption="Setelah semua gelombang ditutup" pesan={pesanTutup} />
    </div>
  );
};

// Preview kotak WAJIB DIBACA! — InfoHeader yang sama dengan yang dilihat
// user di formulir, dibungkus pola dashed-box yang sama dengan preview lain.
export const WajibPreview: React.FC<{
  intro: string; usia: string; biaya: string; biayaCatatan: string; rekening: string;
}> = ({ intro, usia, biaya, biayaCatatan, rekening }) => (
  <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 bg-gray-50">
    <p className="text-xs text-gray-500 uppercase font-semibold mb-3 text-center">Preview Tampilan User</p>
    <InfoHeader intro={intro} usia={usia} biaya={biaya} biayaCatatan={biayaCatatan} rekening={rekening} />
  </div>
);

// Preview modal sukses terkirim — cermin mini SuccessNotification yang
// dilihat user setelah formulir terkirim.
export const SuksesPreview: React.FC<{
  judul: string; ucapan: string; langkah1: string; langkah2: string; linkGrup: string;
}> = ({ judul, ucapan, langkah1, langkah2, linkGrup }) => (
  <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 bg-gray-50">
    <p className="text-xs text-gray-500 uppercase font-semibold mb-3 text-center">Preview Tampilan User</p>

    <div className="bg-white rounded-xl shadow-lg p-4 relative overflow-hidden max-w-sm mx-auto text-center">
      <div className="absolute top-0 left-0 w-full h-1 bg-green-500"></div>
      <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-2">
        <CheckCircle className="w-5 h-5 text-green-600" />
      </div>
      <h4 className="text-sm font-bold text-gray-900 mb-2">{judul || 'Berhasil Terkirim!'}</h4>
      <p className="text-xs text-gray-500 mb-3 leading-relaxed">{ucapan}</p>
      <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 mb-3 text-left text-xs">
        <p className="font-bold text-blue-800 mb-2">Langkah Selanjutnya:</p>
        <ol className="list-decimal pl-4 space-y-2 text-gray-700">
          <li>{tebalkan(langkah1, 'cetak / print out')}</li>
          <li>
            {langkah2}<br />
            <span className="text-primary font-bold break-words block mt-1">{linkGrup}</span>
          </li>
        </ol>
      </div>
      <div className="bg-green-600 text-white text-xs font-bold py-2 rounded text-center">Selesai</div>
    </div>
  </div>
);
