// GET/POST /api/notifikasi — pengaturan notifikasi + batas akhir
// Gelombang 1 di Neon. Ini SATU-SATUNYA sumber kebenaran notifikasi
// (keputusan user 30 Nov): dashboard admin membaca dan menyimpan lewat
// sini. Endpoint getNotification/saveNotification di GAS tidak lagi
// dipakai frontend (kodenya dibiarkan di GAS sebagai fallback, jangan
// dihapus).
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';

const DEFAULT_NOTIF = { isActive: false, type: 'info', title: '', message: '' };
export const DEFAULT_GELOMBANG_CUTOFF = '2026-02-07';

// Tanggal valid YYYY-MM-DD (tolak 2026-02-30 dsb — Date() biasa
// menggesernya diam-diam ke 2 Mar).
export function tanggalValid(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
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
      const rows = await sql`SELECT is_active, type, title, message, gelombang_cutoff FROM pengaturan WHERE id = 1`;
      const n = rows.length
        ? { isActive: rows[0].is_active, type: rows[0].type, title: rows[0].title, message: rows[0].message }
        : DEFAULT_NOTIF;
      const cutoff = rows.length && rows[0].gelombang_cutoff
        ? rows[0].gelombang_cutoff
        : DEFAULT_GELOMBANG_CUTOFF;
      return res.status(200).json({ result: 'success', notification: n, gelombangCutoff: cutoff });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const n = body.notification || body;
      if (typeof n.isActive !== 'boolean' || !['info', 'blocking'].includes(n.type)) {
        return res.status(400).json({ error: 'Pengaturan notifikasi tidak valid.' });
      }
      const title = String(n.title || '');
      const message = String(n.message || '');
      const cutoff = typeof body.gelombangCutoff === 'string' && body.gelombangCutoff
        ? body.gelombangCutoff
        : DEFAULT_GELOMBANG_CUTOFF;
      if (!tanggalValid(cutoff)) {
        return res.status(400).json({ error: 'Batas akhir Gelombang 1 tidak valid (format YYYY-MM-DD).' });
      }
      await sql`INSERT INTO pengaturan (id, is_active, type, title, message, gelombang_cutoff)
        VALUES (1, ${n.isActive}, ${n.type}, ${title}, ${message}, ${cutoff})
        ON CONFLICT (id) DO UPDATE SET
          is_active = EXCLUDED.is_active,
          type = EXCLUDED.type,
          title = EXCLUDED.title,
          message = EXCLUDED.message,
          gelombang_cutoff = EXCLUDED.gelombang_cutoff`;
      return res.status(200).json({ result: 'success', message: 'Pengaturan notifikasi berhasil disimpan' });
    }

    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
