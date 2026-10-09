// Sealing a secret before it is stored (AES-256-GCM). Used for what a host hands us that we must keep for a while but must
// never show back: a streaming service's address and key. The sealing key is derived from the server's own secret with
// HKDF and a fixed purpose string, so it is not the room-signing key itself and one use of a secret cannot unlock another.
// Consequence: changing ROOM_SIGNING_SECRET makes sealed values unreadable (a stored stream key is only needed between
// "save" and "go live", and the host can enter it again).
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const PREFIX = 'v1.';
const keyOf = (secret: string, purpose: string) =>
  Buffer.from(hkdfSync('sha256', secret, 'earnduel-seal', purpose, 32));

/** `v1.<iv>.<tag>.<ciphertext>` (base64url) */
export function seal(secret: string, purpose: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyOf(secret, purpose), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}

/** the plain text, or null when the value cannot be opened (a different secret, a damaged value). A value that was never
 *  sealed (stored before this existed) is returned as it is. */
export function unseal(secret: string, purpose: string, stored: string): string | null {
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const [iv, tag, ct] = stored
      .slice(PREFIX.length)
      .split('.')
      .map((s) => Buffer.from(s, 'base64url'));
    if (!iv || !tag || !ct) return null;
    const d = createDecipheriv('aes-256-gcm', keyOf(secret, purpose), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
