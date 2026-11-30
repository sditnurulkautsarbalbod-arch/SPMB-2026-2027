// GET/POST /api/pesan-wa — pengaturan teks pesan WhatsApp pendaftar di Neon.
// Satu baris (id=1) di tabel pengaturan, kolom wa_pesan + wa_link_grup.
// Template mendukung penanda {nama} (nama anak) dan {linkGrup} (tautan grup).
// Kosong = pakai teks bawaan di frontend (tidak merusak tautan WA yang ada).
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';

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
      const rows = await sql`SELECT wa_pesan, wa_link_grup FROM pengaturan WHERE id = 1`;
      const s = rows.length
        ? { pesan: rows[0].wa_pesan || '', linkGrup: rows[0].wa_link_grup || '' }
        : { pesan: '', linkGrup: '' };
      return res.status(200).json({ result: 'success', pesanWa: s });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const s = body.pesanWa || body;
      const pesan = String(s.pesan ?? '');
      const linkGrup = String(s.linkGrup ?? '');
      if (linkGrup && !/^https?:\/\/\S+$/.test(linkGrup)) {
        return res.status(400).json({ error: 'Tautan grup harus berupa URL (http/https).' });
      }
      await sql`INSERT INTO pengaturan (id, wa_pesan, wa_link_grup)
        VALUES (1, ${pesan}, ${linkGrup})
        ON CONFLICT (id) DO UPDATE SET
          wa_pesan = EXCLUDED.wa_pesan,
          wa_link_grup = EXCLUDED.wa_link_grup`;
      return res.status(200).json({ result: 'success', message: 'Pengaturan pesan WA berhasil disimpan' });
    }

    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
