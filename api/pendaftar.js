// GET /api/pendaftar — daftar pendaftar dari Neon, terbaru dulu.
// Bentuk JSON sama seperti doGet GAS supaya dashboard tidak berubah.
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { barisKeDashboard } from './lib/map.js';

export default async (req, res) => {
  try {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method tidak diizinkan.' });
    }
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);
    const rows = await sql`SELECT * FROM pendaftar ORDER BY created_at DESC, id DESC`;
    return res.status(200).json(rows.map(barisKeDashboard));
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
