// Terusan ke Google Apps Script (jalur lama yang tetap hidup).
// URL ini dulu dipakai browser; sekarang hanya dipanggil server-side
// dari Vercel — browser tidak lagi menyentuh GAS langsung.
export const GAS_URL =
  'https://script.google.com/macros/s/AKfycby5Dy8oe1oRu_XBwS5GwBOP_1u4SqskqZ6kkGqJRK9DxzWBJQEnvhTrtWDKYGEMnSuG/exec';

// Teruskan payload pendaftaran ke GAS (doPost). Kembalikan JSON hasil GAS.
// Melempar Error bila jaringan gagal, balasan bukan JSON, atau GAS
// mengembalikan {result:'error'}.
export async function teruskanKeGas(payload) {
  const res = await fetch(GAS_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Respon GAS tidak valid.');
  }
  if (data && data.result === 'error') {
    throw new Error(data.message || 'GAS mengembalikan error.');
  }
  return data;
}

// Hapus satu pendaftar dari Sheet + Drive via GAS (aksi 'hapus').
// GAS baru mengembalikan {result:'success', hapus:true, row, fileDihapus};
// GAS lama (belum diperbarui) menjawab {duplicate:true} tanpa menghapus
// apa pun — pemanggil membedakan lewat field 'hapus'.
export async function hapusDariGas(id, links, nama, tanggalDaftar) {
  const data = await teruskanKeGas({ action: 'hapus', id, links, nama, tanggalDaftar });
  if (!data || data.hapus !== true) {
    throw new Error('GAS belum diperbarui (aksi hapus belum tersedia).');
  }
  return data;
}

// Hapus SEMUA pendaftar dari Sheet + Drive via GAS (aksi 'hapusSemua').
// GAS baru mengembalikan {result:'success', hapusSemua:true, barisDihapus, fileDihapus};
// GAS lama (belum diperbarui) kini menolak aksi tak dikenal — pemanggil
// membedakan lewat field 'hapusSemua'.
export async function hapusSemuaDariGas() {
  const data = await teruskanKeGas({ action: 'hapusSemua' });
  if (!data || data.hapusSemua !== true) {
    throw new Error('GAS belum diperbarui (aksi hapus semua belum tersedia).');
  }
  return data;
}

// Ambil link Drive satu pendaftar dari GAS (doGet) berdasarkan id.
// GAS doPost tidak mengembalikan link, jadi ini cara mengambilnya.
// Kembalikan {linkFoto, linkKK, linkAkta, linkTransfer} atau null bila
// baris belum terbaca (mis. jeda baca-tulis sesaat setelah doPost).
export async function ambilLinkDariGas(id) {
  const res = await fetch(GAS_URL, { method: 'GET', redirect: 'follow' });
  const data = await res.json();
  if (!Array.isArray(data)) return null;
  const row = data.find((r) => String(r.id) === String(id));
  if (!row) return null;
  return {
    linkFoto: row.linkFoto || '',
    linkKK: row.linkKK || '',
    linkAkta: row.linkAkta || '',
    linkTransfer: row.linkTransfer || '',
  };
}
