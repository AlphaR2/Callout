// Ids, pass tokens and room capability tokens.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const newId = (prefix: string, n = 16) => prefix + '_' + [...randomBytes(n)].map((b) => B36[b % 36]).join('');
/** 192 bits, 32 characters of base64url. */
export const newToken = () => randomBytes(24).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** The store keeps only this: a leaked table opens no seat. */
export const tokenHash = (t: string) => sha256('pass:' + t);

export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(sha256(a)),
    y = Buffer.from(sha256(b));
  return timingSafeEqual(x, y);
};

/** host: runs the room · seat: one pass's seat · viewer / stage: read-only roles for the live socket (M2, M5). */
export type Role = 'host' | 'seat' | 'viewer' | 'stage';
export interface Capability {
  /** the room */
  r: string;
  role: Role;
  /** the host's id, or the pass id for a seat */
  sub: string;
  seat?: string | null;
}

const ISSUER = 'earnduel';
const AUDIENCE = 'earnduel-room';

/** A room capability: an HS256 JWT for one room and one role, signed with ROOM_SIGNING_SECRET. */
export function capabilities(secret: string) {
  const key = new TextEncoder().encode(secret);
  return {
    async sign(c: Capability, ttlSec = 12 * 3600): Promise<string> {
      return new SignJWT({ r: c.r, role: c.role, ...(c.seat !== undefined ? { seat: c.seat } : {}) })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(c.sub)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSec)
        .sign(key);
    },
    async verify(token: string | undefined | null): Promise<Capability | null> {
      if (!token || token.length > 2048) return null;
      try {
        const { payload } = await jwtVerify(token, key, { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
        if (typeof payload.r !== 'string' || typeof payload.sub !== 'string') return null;
        if (!['host', 'seat', 'viewer', 'stage'].includes(payload.role as string)) return null;
        return {
          r: payload.r,
          role: payload.role as Role,
          sub: payload.sub,
          seat: (payload.seat as string | null | undefined) ?? null,
        };
      } catch {
        return null;
      }
    },
  };
}
export type Capabilities = ReturnType<typeof capabilities>;
