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
  HeadObjectCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

const MAX_GAMBAR = 4;
const MAX_UKURAN_BAYTES = 2 * 1024 * 1024; // 2 MB per gambar (frontend kompres ke maks 1 MB)
const MAX_UKURAN_PDF_BAYTES = 10 * 1024 * 1024; // 10 MB per PDF — berkas
// diunggah langsung browser -> Storage (tanpa lewat body Vercel), jadi
// cap ini yang berlaku; frontend menolak PDF di atas 10 MB saat lampirkan.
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

// URL unggah langsung (presigned PUT) — browser mengunggah sendiri ke
// Neon Storage tanpa lewat body Vercel (yang dibatasi ~4,5 MB). Berlaku
// 15 menit; browser mengunggah segera setelah menerima URL.
export async function buatPresignedPut(mime, ext, detik = 900) {
  const s3 = s3Client();
  const key = `spmb/${randomUUID()}.${ext}`;
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: mime }),
    { expiresIn: detik }
  );
  return { key, url };
}

// URL baca bertanda (presigned GET) — GAS mengunduh berkas dari Storage
// untuk diunggah ke Drive. Berlaku 1 jam, cukup untuk satu kiriman.
export async function buatPresignedGet(key, detik = 3600) {
  const s3 = s3Client();
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: detik }
  );
}

// Periksa satu object key: ada + mime + ukuran sesuai batas. Key harus
// di bawah prefix spmb/ (jangan percaya key dari klien begitu saja).
export async function periksaKey(key) {
  if (!String(key || '').startsWith('spmb/')) {
    throw new Error('Berkas belum terunggah. Coba kirim ulang.');
  }
  const s3 = s3Client();
  let head;
  try {
    head = await s3.send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  } catch {
    throw new Error('Berkas belum terunggah. Coba kirim ulang.');
  }
  const mime = String(head.ContentType || '');
  const ext = MIME_DIIZINKAN[mime];
  if (!ext) throw new Error('Format berkas harus JPG, PNG, WebP, atau PDF.');
  const batas = mime === 'application/pdf' ? MAX_UKURAN_PDF_BAYTES : MAX_UKURAN_BAYTES;
  if (!head.ContentLength || head.ContentLength > batas) {
    throw new Error(mime === 'application/pdf' ? 'Tiap PDF maksimal 10 MB.' : 'Tiap gambar maksimal 2 MB.');
  }
  return { mime, ext, size: head.ContentLength };
}

// Atur CORS bucket: izinkan PUT langsung dari formulir (asal Vercel).
// Idempotent — aman dipanggil tiap presign (best-effort).
export async function aturCorsFormulir() {
  const s3 = s3Client();
  await s3.send(new PutBucketCorsCommand({
    Bucket: bucket(),
    CORSConfiguration: {
      CORSRules: [{
        AllowedOrigins: ['https://spmb-nk.vercel.app'],
        AllowedMethods: ['PUT', 'GET', 'HEAD'],
        AllowedHeaders: ['*'],
        ExposeHeaders: ['ETag'],
        MaxAgeSeconds: 3000,
      }],
    },
  }));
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

export function extDariMime(mime) {
  return MIME_DIIZINKAN[String(mime || '')] || '';
}

export { MAX_GAMBAR };
