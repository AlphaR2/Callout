// The launch token: how a guest's venue frame starts already signed in, with no password in the frame and no third-party
// cookies. EarnDuel signs a short-lived token (EdDSA / Ed25519 JWT) for one seat in one contest; the venue checks it against
// our public keys (GET /v1/launch/jwks.json). Every token carries a fresh jti so a venue can refuse a replay.
// Keys: EARNDUEL_SIGNING_KEYS, a JSON Web Key Set of Ed25519 private keys. The first signs; all are published, so a key can
// be rotated by putting the new one first and dropping the old one once tokens signed with it have expired.
// Without it a key is made at start-up (local runs: every restart changes it).
import { randomBytes } from 'node:crypto';
import { calculateJwkThumbprint, exportJWK, generateKeyPair, importJWK, jwtVerify, SignJWT, type JWK } from 'jose';

interface SigningKey {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JWK;
}

async function loadKeys(raw: string | undefined): Promise<SigningKey[]> {
  const jwks: JWK[] = [];
  if (raw) {
    const parsed = JSON.parse(raw) as { keys?: JWK[] } | JWK[];
    jwks.push(...(Array.isArray(parsed) ? parsed : (parsed.keys ?? [])));
    if (!jwks.length) throw new Error('EARNDUEL_SIGNING_KEYS has no keys');
  } else {
    const { privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
    jwks.push(await exportJWK(privateKey));
  }
  return Promise.all(
    jwks.map(async (jwk) => {
      if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || !jwk.d)
        throw new Error('EARNDUEL_SIGNING_KEYS: each key must be an Ed25519 private JWK');
      const { d: _d, ...pub } = jwk;
      const kid = jwk.kid ?? (await calculateJwkThumbprint(pub)).slice(0, 16);
      return {
        kid,
        privateKey: (await importJWK({ ...jwk, alg: 'EdDSA' }, 'EdDSA')) as CryptoKey,
        publicJwk: { kty: pub.kty, crv: pub.crv, x: pub.x, kid, use: 'sig', alg: 'EdDSA' },
      };
    }),
  );
}

export async function launchService(raw: string | undefined, clock: () => number = Date.now) {
  const keys = await loadKeys(raw);
  const signer = keys[0]!;
  const jwks = { keys: keys.map((k) => k.publicJwk) };
  return {
    jwks,
    kid: signer.kid,
    async mint(c: { aud: string; sub: string; contest: string; seat: string; mode?: string; ttlSec?: number }) {
      const now = Math.floor(clock() / 1000);
      const claims = { contest: c.contest, seat: c.seat, mode: c.mode ?? 'player' };
      const exp = now + (c.ttlSec ?? 120);
      const token = await new SignJWT(claims)
        .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid: signer.kid })
        .setIssuer('earnduel')
        .setAudience(c.aud)
        .setSubject(c.sub)
        .setIssuedAt(now)
        .setExpirationTime(exp)
        .setJti(randomBytes(12).toString('base64url'))
        .sign(signer.privateKey);
      return { token, exp };
    },
    /** What a venue does with a token (tests and the check script). */
    async verify(token: string, aud: string) {
      const { createLocalJWKSet } = await import('jose');
      try {
        const { payload } = await jwtVerify(token, createLocalJWKSet(jwks), {
          issuer: 'earnduel',
          audience: aud,
          currentDate: new Date(clock()),
        });
        return payload;
      } catch {
        return null;
      }
    },
  };
}
export type LaunchService = Awaited<ReturnType<typeof launchService>>;
