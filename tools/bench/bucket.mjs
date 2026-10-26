// The bucket the broadcast writes to: the local MinIO of the room test, or a real R2 bucket for a test on a rented server.
//
// Locally nothing is needed: MinIO's public policy allows anonymous listing. For R2, listing needs the bucket's keys (the public
// address cannot list), so give them in the environment of THIS command only (never to `pnpm bench`, whose app would then read
// them too):
//   BENCH_S3_ENDPOINT   https://<account>.r2.cloudflarestorage.com
//   BENCH_S3_BUCKET     the bucket name
//   BENCH_S3_KEY / BENCH_S3_SECRET   a read-only key for it
//   BENCH_S3_REGION     auto (R2, the default); us-east-1 for the local MinIO
//   BENCH_PLAY_URL      the bucket's public address (where playlists and segments are fetched), e.g. https://media.example.com
import { createHash, createHmac } from 'node:crypto';

const env = process.env;
const SIGNED = env.BENCH_S3_ENDPOINT && env.BENCH_S3_BUCKET && env.BENCH_S3_KEY && env.BENCH_S3_SECRET;
/** where playlists and segments are fetched from (and ffprobed) */
export const BUCKET = env.BENCH_PLAY_URL?.replace(/\/$/, '') ?? 'http://localhost:9000/earnduel';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** AWS signature version 4 for a GET with no body (S3 and R2 accept it) */
function signedGet(url) {
  const u = new URL(url);
  const now = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const day = now.slice(0, 8);
  const region = env.BENCH_S3_REGION ?? 'auto';
  const payload = sha('');
  const headers = { host: u.host, 'x-amz-content-sha256': payload, 'x-amz-date': now };
  const names = Object.keys(headers).sort();
  const query = [...u.searchParams.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .join('&');
  const canonical = [
    'GET',
    u.pathname,
    query,
    names.map((n) => `${n}:${headers[n]}\n`).join(''),
    names.join(';'),
    payload,
  ].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', now, scope, sha(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + env.BENCH_S3_SECRET, day), region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', key).update(toSign).digest('hex');
  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${env.BENCH_S3_KEY}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
  };
}

/** every object under a prefix: [{ key, size, at }] (`at` is the upload time in ms; the bucket gives whole seconds) */
export async function listAll(prefix) {
  const base = SIGNED ? `${env.BENCH_S3_ENDPOINT.replace(/\/$/, '')}/${env.BENCH_S3_BUCKET}` : BUCKET;
  const out = [];
  let token = null;
  do {
    const q = new URLSearchParams({ 'list-type': '2', prefix });
    if (token) q.set('continuation-token', token);
    const url = `${base}/?${q}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), ...(SIGNED ? { headers: signedGet(url) } : {}) });
    const xml = await res.text();
    if (!res.ok) throw new Error(`listing ${prefix}: ${res.status} ${xml.slice(0, 200)}`);
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = /<Key>([^<]+)<\/Key>/.exec(m[1])?.[1];
      const at = Date.parse(/<LastModified>([^<]+)<\/LastModified>/.exec(m[1])?.[1] ?? '');
      const size = Number(/<Size>(\d+)<\/Size>/.exec(m[1])?.[1]);
      if (key && Number.isFinite(at) && Number.isFinite(size)) out.push({ key, size, at });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
      ? (/<NextContinuationToken>([^<]+)</.exec(xml)?.[1] ?? null)
      : null;
  } while (token);
  return out;
}

/** a show's HLS segments, per recorder try (one folder per try): [{ stamp, segments: [{ n, size, at }] }] in order */
export async function segmentsOf(room) {
  const by = new Map();
  for (const o of await listAll(`live/${room}/`)) {
    const m = /^live\/[^/]+\/([^/]+)\/seg_(\d+)\.ts$/.exec(o.key);
    if (!m) continue;
    if (!by.has(m[1])) by.set(m[1], []);
    by.get(m[1]).push({ n: Number(m[2]), size: o.size, at: o.at });
  }
  return [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([stamp, segments]) => ({ stamp, segments: segments.sort((a, b) => a.n - b.n) }));
}

/** segments uploaded long after the ones that follow them: the recorder keeps going while a failed upload waits to be tried
 *  again, and the playlist cannot move past that segment, so a viewer at the live edge freezes for as long. */
export function lateUploads(segments, minLateSec = 5) {
  const late = [];
  for (let i = 0; i < segments.length - 1; i++) {
    const lateBy = (segments[i].at - segments[i + 1].at) / 1000;
    if (lateBy >= minLateSec) late.push({ n: segments[i].n, at: segments[i].at, lateSec: Math.round(lateBy) });
  }
  return late;
}
