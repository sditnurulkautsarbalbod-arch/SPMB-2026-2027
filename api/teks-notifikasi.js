// GET/POST /api/teks-notifikasi — teks notifikasi pendaftar di Neon
// (pesan kunci jadwal, kotak WAJIB DIBACA!, modal sukses terkirim),
// diatur admin dari tab "Notifikasi" di dashboard.
// GET mengembalikan peta lengkap (kosong = teks bawaan di kode).
// POST menyimpan peta yang dikirim (hanya kunci yang dikenal).
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { TEKS_DEFAULT, KUNCI_TEKS } from './lib/teks.js';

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
      const rows = await sql`SELECT kunci, isi FROM teks_notifikasi`;
      const teks = { ...TEKS_DEFAULT };
      for (const r of rows) {
        if (KUNCI_TEKS.includes(r.kunci) && (r.isi || '').trim()) teks[r.kunci] = r.isi;
      }
      return res.status(200).json({ result: 'success', teks });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const masuk = body.teks || {};
      const link = String(masuk.sukses_link_grup ?? '');
      if (link && !/^https?:\/\/\S+$/.test(link)) {
        return res.status(400).json({ error: 'Tautan grup harus berupa URL (http/https).' });
      }
      const simpan = [];
      for (const k of KUNCI_TEKS) {
        if (k in masuk) simpan.push({ kunci: k, isi: String(masuk[k] ?? '') });
      }
      if (!simpan.length) return res.status(400).json({ error: 'Tidak ada teks yang disimpan.' });
      await sql.transaction((txn) => simpan.map((s) =>
        txn`INSERT INTO teks_notifikasi (kunci, isi) VALUES (${s.kunci}, ${s.isi})
          ON CONFLICT (kunci) DO UPDATE SET isi = EXCLUDED.isi`));
      return res.status(200).json({ result: 'success', message: 'Teks pesan berhasil disimpan' });
    }

    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
