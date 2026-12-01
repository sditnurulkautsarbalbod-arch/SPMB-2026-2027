// Klien Neon Object Storage (S3-compatible) untuk berkas pendaftar.
// Diadaptasi dari RKAS api/lib/s3.js: pola sama, beda bucket/prefix dan
// jumlah berkas (SPMB: tepat 4 — foto, KK, akta, bukti transfer).
// Kredensial + endpoint dibaca dari env Vercel (AWS_ENDPOINT_URL_S3,
// AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, S3_BUCKET) —
// tidak ada nilai rahasia di kode ini.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectsCommand,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';

const MAX_GAMBAR = 4;
const MAX_UKURAN_BAYTES = 2 * 1024 * 1024; // 2 MB per gambar (frontend kompres ke maks 500 KB)
const MAX_UKURAN_PDF_BAYTES = 10 * 1024 * 1024; // 10 MB per PDF — batas server;
// frontend menolak PDF di atas 500 KB saat lampirkan (batas body Vercel
// ~4,5 MB), jadi cap ini praktis tidak pernah tercapai lewat form.
const MIME_DIIZINKAN = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

export function s3Siap() {
  return !!(
    process.env.AWS_ENDPOINT_URL_S3 &&
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_REGION
  );
}

function bucket() {
  return process.env.S3_BUCKET || 'spmb';
}

function s3Client() {
  return new S3Client({
    region: process.env.AWS_REGION,
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}

// Validasi satu berkas kiriman klien (base64 + mime). Mengembalikan Buffer
// atau melempar Error dengan pesan yang aman ditampilkan ke pengguna.
export function decodeGambar(g) {
  if (!g || typeof g !== 'object') throw new Error('Data gambar tidak valid.');
  const mime = String(g.mime || g.mimeType || '');
  const ext = MIME_DIIZINKAN[mime];
  if (!ext) throw new Error('Format berkas harus JPG, PNG, WebP, atau PDF.');
  const b64 = String(g.data || '').replace(/^data:[^;]+;base64,/, '');
  if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new Error('Data gambar tidak valid.');
  const buf = Buffer.from(b64, 'base64');
  const batas = mime === 'application/pdf' ? MAX_UKURAN_PDF_BAYTES : MAX_UKURAN_BAYTES;
  if (!buf.length || buf.length > batas) throw new Error(mime === 'application/pdf' ? 'Tiap PDF maksimal 10 MB.' : 'Tiap gambar maksimal 2 MB.');
  return { buf, mime, ext };
}

// Unggah satu berkas, kembalikan object key.
export async function uploadGambar(buf, mime, ext) {
  const s3 = s3Client();
  const key = `spmb/${randomUUID()}.${ext}`;
  await s3.send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: buf, ContentType: mime }));
  return key;
}

// Unduh satu object key sebagai Buffer (untuk teruskan ulang ke GAS).
export async function unduhGambar(key) {
  const s3 = s3Client();
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  const chunks = [];
  for await (const c of res.Body) chunks.push(c);
  return Buffer.concat(chunks);
}

// Hapus beberapa object key (best-effort).
export async function hapusGambar(keys) {
  const bersih = (keys || []).filter(Boolean);
  if (!bersih.length || !s3Siap()) return;
  try {
    const s3 = s3Client();
    await s3.send(new DeleteObjectsCommand({
      Bucket: bucket(),
      Delete: { Objects: bersih.map((k) => ({ Key: k })) },
    }));
  } catch (e) {
    console.error('Gagal menghapus object S3:', e && e.message);
  }
}

export function mimeDariExt(ext) {
  for (const [mime, e] of Object.entries(MIME_DIIZINKAN)) {
    if (e === ext) return mime;
  }
  return 'image/jpeg';
}

export { MAX_GAMBAR };
