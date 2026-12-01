// GET/POST /api/notifikasi — pengaturan notifikasi di Neon.
// Ini SATU-SATUNYA sumber kebenaran notifikasi (keputusan user 30 Nov):
// dashboard admin membaca dan menyimpan lewat sini. Endpoint
// getNotification/saveNotification di GAS tidak lagi dipakai frontend
// (kodenya dibiarkan di GAS sebagai fallback, jangan dihapus).
// Endpoint ini JUGA melayani teks pesan pendaftar (pesan kunci jadwal,
// kotak WAJIB DIBACA!, modal sukses) dari tabel teks_notifikasi.
// Sengaja digabung di sini: endpoint api baru yang terpisah
// (api/teks-notifikasi.js) membuat semua deploy Vercel gagal di tahap
// "Deploying outputs" (1 Des 2026) — alasannya tidak ketemu, jadi
// tidak ada lagi file endpoint baru untuk fitur ini.
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { TEKS_DEFAULT, KUNCI_TEKS } from './lib/teks.js';

const DEFAULT_NOTIF = { isActive: false, type: 'info', title: '', message: '' };

// Tanggal valid YYYY-MM-DD (tolak 2026-02-30 dsb — Date() biasa
// menggesernya diam-diam ke 2 Mar).
export function tanggalValid(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Baca peta teks pesan lengkap (kosong = teks bawaan di kode).
async function bacaTeks(sql) {
  const rows = await sql`SELECT kunci, isi FROM teks_notifikasi`;
  const teks = { ...TEKS_DEFAULT };
  for (const r of rows) {
    if (KUNCI_TEKS.includes(r.kunci) && (r.isi || '').trim()) teks[r.kunci] = r.isi;
  }
  return teks;
}

// Simpan peta teks yang dikirim (hanya kunci yang dikenal).
// Melempar Error dengan pesan yang bisa ditampilkan ke admin.
async function simpanTeks(sql, masuk) {
  const link = String(masuk.sukses_link_grup ?? '');
  if (link && !/^https?:\/\/\S+$/.test(link)) {
    throw new Error('Tautan grup harus berupa URL (http/https).');
  }
  const simpan = [];
  for (const k of KUNCI_TEKS) {
    if (k in masuk) simpan.push({ kunci: k, isi: String(masuk[k] ?? '') });
  }
  if (!simpan.length) throw new Error('Tidak ada teks yang disimpan.');
  await sql.transaction((txn) => simpan.map((s) =>
    txn`INSERT INTO teks_notifikasi (kunci, isi) VALUES (${s.kunci}, ${s.isi})
      ON CONFLICT (kunci) DO UPDATE SET isi = EXCLUDED.isi`));
}

export default async (req, res) => {
  try {
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);

    if (req.method === 'GET') {
      const rows = await sql`SELECT is_active, type, title, message FROM pengaturan WHERE id = 1`;
      const n = rows.length
        ? { isActive: rows[0].is_active, type: rows[0].type, title: rows[0].title, message: rows[0].message }
        : DEFAULT_NOTIF;
      const teks = await bacaTeks(sql);
      return res.status(200).json({ result: 'success', notification: n, teks });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      // Bila body.teks ada, notifikasi dibaca dari body.notification saja;
      // bila tidak ada, pertahankan perilaku lama (body atau body.notification).
      const n = body.teks ? body.notification : (body.notification || body);
      if (n) {
        if (typeof n.isActive !== 'boolean' || !['info', 'blocking'].includes(n.type)) {
          return res.status(400).json({ error: 'Pengaturan notifikasi tidak valid.' });
        }
        const title = String(n.title || '');
        const message = String(n.message || '');
        await sql`INSERT INTO pengaturan (id, is_active, type, title, message)
          VALUES (1, ${n.isActive}, ${n.type}, ${title}, ${message})
          ON CONFLICT (id) DO UPDATE SET
            is_active = EXCLUDED.is_active,
            type = EXCLUDED.type,
            title = EXCLUDED.title,
            message = EXCLUDED.message`;
      }
      if (body.teks) {
        try {
          await simpanTeks(sql, body.teks);
        } catch (e) {
          return res.status(400).json({ error: e.message });
        }
      }
      if (!n && !body.teks) {
        return res.status(400).json({ error: 'Tidak ada pengaturan yang disimpan.' });
      }
      return res.status(200).json({ result: 'success', message: 'Pengaturan notifikasi berhasil disimpan' });
    }

    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
