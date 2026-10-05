// @ts-check
// Ids, tokens and signatures for the room API. Secrets come from the environment only (scripts/secrets.sh run --).
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const B32 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const newId = (prefix, n = 16) => prefix + '_' + [...randomBytes(n)].map(b => B32[b % 36]).join('');
export const newToken = () => randomBytes(24).toString('base64url'); // 192 bits, 32 characters
export const sha256 = s => createHash('sha256').update(s).digest('hex');
export const tokenHash = t => sha256('pass:' + t); // the store keeps only this; a leaked table opens no seat

// the ledger chain: the same hash as contract/fixtures/make.mjs and the browser's LEDGER7 shape (R219)
export const chainHash = (prev, e) => sha256(prev + '|' + e.seq + '|' + e.at + '|' + e.type + '|' + e.room + '|' + JSON.stringify(e.data));

function key() {
  const k = process.env.ROOM_SIGNING_SECRET;
  if (!k || k.length < 32) throw Object.assign(new Error('ROOM_SIGNING_SECRET is not set'), { status: 500, code: 'no_signing_secret' });
  return k;
}
// A capability: { r: roomId, role, sub, exp } signed with HMAC-SHA256. Used for the host until Privy (P2) and for seats.
export function sign(claims, ttlMs = 12 * 3600e3) {
  const body = Buffer.from(JSON.stringify({ ...claims, exp: Date.now() + ttlMs })).toString('base64url');
  return body + '.' + createHmac('sha256', key()).update(body).digest('base64url');
}
export function verify(tok) {
  if (typeof tok !== 'string' || tok.length > 2048 || !tok.includes('.')) return null;
  const [body, mac] = tok.split('.');
  const want = createHmac('sha256', key()).update(body).digest();
  let got; try { got = Buffer.from(mac, 'base64url'); } catch { return null; }
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  let c; try { c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  return c && typeof c.exp === 'number' && c.exp > Date.now() ? c : null;
}
