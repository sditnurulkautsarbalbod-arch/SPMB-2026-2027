// POST /api/sync-pending — teruskan ulang baris yang belum sampai ke GAS.
// Endpoint disiapkan untuk retry (cron-nya BELUM dibuat — butuh
// persetujuan user dulu). Dipanggil manual atau nanti oleh cron.
//
// Dua jenis pekerjaan per baris:
// - sync_status pending/gagal: bangun ulang payload dari baris + berkas
//   dari Storage, teruskan ke GAS, lalu ambil link Drive-nya.
// - sync_status terkirim tapi link kosong: hanya ambil link (tanpa
//   kirim ulang, supaya tidak dobel di Sheet sebelum patch idempotency
//   GAS dipasang).
import { getSql, ensureTablesOnce, resetTablesReady } from './lib/db.js';
import { teruskanKeGas, ambilLinkDariGas } from './lib/gas.js';
import { unduhGambar, mimeDariExt } from './lib/s3.js';
import { barisKePayload } from './lib/map.js';

const FILE_FIELDS = [
  ['fileFoto', 's3_foto', '_FOTO'],
  ['fileKK', 's3_kk', '_KK'],
  ['fileAkta', 's3_akta', '_AKTA'],
  ['fileTransfer', 's3_transfer', '_BUKTI'],
];

async function simpanLink(sql, id, links) {
  const buruk = Object.values(links).filter((l) => String(l).startsWith('Error Upload'));
  const syncError = buruk.length
    ? 'Sebagian berkas gagal diunggah GAS ke Drive; periksa link dokumen.'
    : '';
  await sql`UPDATE pendaftar SET link_foto = ${links.linkFoto}, link_kk = ${links.linkKK}, link_akta = ${links.linkAkta}, link_transfer = ${links.linkTransfer}, sync_status = 'terkirim', sync_error = ${syncError} WHERE id = ${id}`;
}

export default async (req, res) => {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method tidak diizinkan.' });
    }
    let sql;
    try {
      sql = getSql();
    } catch {
      return res.status(500).json({ error: 'DATABASE_URL belum diatur.' });
    }
    await ensureTablesOnce(sql);

    const rows = await sql`SELECT * FROM pendaftar
      WHERE sync_status IN ('pending', 'gagal')
        OR (sync_status = 'terkirim' AND (link_foto = '' OR link_kk = '' OR link_akta = '' OR link_transfer = ''))
      ORDER BY created_at ASC LIMIT 50`;
    const rincian = [];
    let terkirim = 0;
    let gagal = 0;

    for (const row of rows) {
      const id = row.id;
      try {
        if (row.sync_status === 'terkirim') {
          const links = await ambilLinkDariGas(id);
          if (!links) throw new Error('Baris belum terbaca di GAS.');
          await simpanLink(sql, id, links);
        } else {
          const payload = barisKePayload(row);
          const files = {};
          for (const [field, s3col, suffix] of FILE_FIELDS) {
            const key = row[s3col];
            if (!key) throw new Error('Berkas ' + field + ' tidak ada di Storage.');
            const buf = await unduhGambar(key);
            const ext = String(key).split('.').pop();
            const mime = mimeDariExt(ext);
            files[field] = {
              data: 'data:' + mime + ';base64,' + buf.toString('base64'),
              mimeType: mime,
              fileName: row.nama_lengkap + suffix + '.' + ext,
            };
          }
          payload.files = files;
          await teruskanKeGas(payload);
          const links = await ambilLinkDariGas(id);
          if (!links) throw new Error('Baris sudah di Sheet, link Drive belum terbaca.');
          await simpanLink(sql, id, links);
        }
        terkirim++;
        rincian.push({ id, hasil: 'terkirim' });
      } catch (e) {
        gagal++;
        const msg = (e && e.message) || 'Gagal sync.';
        if (row.sync_status === 'terkirim') {
          // Jangan turunkan ke 'gagal': baris sudah di Sheet, kirim ulang
          // akan mendobel sebelum patch idempotency GAS dipasang.
          await sql`UPDATE pendaftar SET sync_error = ${msg} WHERE id = ${id}`;
        } else {
          await sql`UPDATE pendaftar SET sync_status = 'gagal', sync_error = ${msg} WHERE id = ${id}`;
        }
        rincian.push({ id, hasil: 'gagal', error: msg });
      }
    }
    return res.status(200).json({ result: 'success', diproses: rows.length, terkirim, gagal, rincian });
  } catch (e) {
    if (e && e.code === '42P01') resetTablesReady();
    console.error(e);
    return res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
};
