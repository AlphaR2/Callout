// EarnDuel's signing keys: one Ed25519 key per purpose, each with a key id that names it.
//
//   launch-<suffix>   launch tokens: a guest's venue frame starts signed in (EdDSA JWT, one seat, one contest)
//   assert-<suffix>   the OAuth client assertion at a venue's token endpoint (private_key_jwt)
//   control-<suffix>  our RFC 9421 signatures on control calls to a venue (lib/httpsig.ts)
//
// All three public keys are published at GET /v1/launch/jwks.json. The result key (a fourth, for signing a show's public
// result: modules/predictions) is published on its own at GET /v1/results/jwks.json, so a partner's view of the three is unchanged.
// (Next sentence is about the three.) Each signing path uses only its own key and sends that
// key's id, so a venue can trust a key for one use only (NectarFi: ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict).
//
// Keys: ED_LAUNCH_KEY, ED_ASSERT_KEY, ED_CONTROL_KEY, each an Ed25519 private JWK, or a JWK Set whose first key signs and
// whose others stay published (rotation). ED_LAUNCH_KID, ED_ASSERT_KID, ED_CONTROL_KID name the signing key when the JWK has
// no kid. Every kid must start with its purpose. Without keys (local runs, tests) the three are derived from ED_DEV_KEY_SEED,
// or from a seed made at start-up (every restart changes them). Production refuses to start without all three (env.ts).
import { createHash, createPrivateKey, randomBytes } from 'node:crypto';
import { signerOf, type HttpSigner } from './httpsig';
import { calculateJwkThumbprint, CompactSign, importJWK, jwtVerify, SignJWT, type JWK } from 'jose';

export const PURPOSES = ['launch', 'assert', 'control'] as const;
export type Purpose = (typeof PURPOSES)[number];
/** the result key signs each show's public result (modules/predictions): not a venue's concern, so it is not one of the
 *  three purposes a venue trusts, but it is published in the same JWKS and its id starts with `result-` */
type KeyPurpose = Purpose | 'result';

export interface KeyConfig {
  ED_LAUNCH_KEY?: string | undefined;
  ED_ASSERT_KEY?: string | undefined;
  ED_CONTROL_KEY?: string | undefined;
  ED_LAUNCH_KID?: string | undefined;
  ED_ASSERT_KID?: string | undefined;
  ED_CONTROL_KID?: string | undefined;
  ED_RESULT_KEY?: string | undefined;
  ED_RESULT_KID?: string | undefined;
  ED_DEV_KEY_SEED?: string | undefined;
  NODE_ENV?: string | undefined;
}

interface SigningKey {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JWK;
  privateJwk: JWK;
}

const envName = (p: KeyPurpose) => `ED_${p.toUpperCase()}_KEY`;
const kidName = (p: KeyPurpose) => `ED_${p.toUpperCase()}_KID`;

/** an Ed25519 private JWK from a 32-byte seed (dev and tests only) */
function derivedJwk(seed: string, p: KeyPurpose): JWK {
  const raw = createHash('sha256').update(`earnduel:${p}:${seed}`).digest();
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), raw]);
  return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }).export({ format: 'jwk' }) as JWK;
}

async function loadPurpose(p: KeyPurpose, raw: string | undefined, kidEnv: string | undefined, seed: string) {
  const jwks: JWK[] = [];
  if (raw) {
    let parsed: { keys?: JWK[] } | JWK[] | JWK;
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      throw new Error(`${envName(p)} is not JSON (an Ed25519 private JWK, or a JWK Set)`);
    }
    jwks.push(
      ...(Array.isArray(parsed)
        ? parsed
        : 'keys' in parsed && Array.isArray(parsed.keys)
          ? parsed.keys
          : [parsed as JWK]),
    );
    if (!jwks.length) throw new Error(`${envName(p)} has no keys`);
  } else jwks.push(derivedJwk(seed, p));
  const keys = await Promise.all(
    jwks.map(async (jwk, i): Promise<SigningKey> => {
      if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || !jwk.d)
        throw new Error(`${envName(p)}: each key must be an Ed25519 private JWK`);
      const { d: _d, ...pub } = jwk;
      const kid =
        (i === 0 ? kidEnv : undefined) ?? jwk.kid ?? `${p}-${(await calculateJwkThumbprint(pub)).slice(0, 16)}`;
      if (!kid.startsWith(p + '-') || kid.length <= p.length + 1)
        throw new Error(`${envName(p)}: key id "${kid}" must start with "${p}-" (set ${kidName(p)} or the JWK's kid)`);
      return {
        kid,
        privateKey: (await importJWK({ ...jwk, alg: 'EdDSA' }, 'EdDSA')) as CryptoKey,
        publicJwk: { kty: pub.kty, crv: pub.crv, x: pub.x, kid, use: 'sig', alg: 'EdDSA' },
        privateJwk: jwk,
      };
    }),
  );
  return keys;
}

export async function launchService(cfg: KeyConfig = {}, clock: () => number = Date.now) {
  const seed = cfg.ED_DEV_KEY_SEED ?? randomBytes(32).toString('hex');
  const sets = {} as Record<Purpose, SigningKey[]>;
  for (const p of PURPOSES)
    sets[p] = await loadPurpose(
      p,
      cfg[envName(p) as keyof KeyConfig] || undefined,
      cfg[kidName(p) as keyof KeyConfig] || undefined,
      seed,
    );
  /* the result key: set in production, or derived off production; a production server with none signs nothing (a key made
     at start-up would change on every restart, and no signature made earlier would verify against the published keys) */
  const resultKeys =
    cfg.ED_RESULT_KEY || cfg.NODE_ENV !== 'production' || cfg.ED_DEV_KEY_SEED
      ? await loadPurpose('result', cfg.ED_RESULT_KEY || undefined, cfg.ED_RESULT_KID || undefined, seed)
      : [];
  const all = PURPOSES.flatMap((p) => sets[p]);
  const kids = [...all, ...resultKeys].map((k) => k.kid);
  if (new Set(kids).size !== kids.length) throw new Error('the signing keys need distinct key ids');
  const xs = [...PURPOSES.map((p) => sets[p][0]!.publicJwk.x), ...resultKeys.slice(0, 1).map((k) => k.publicJwk.x)];
  if (new Set(xs).size !== xs.length)
    throw new Error('ED_LAUNCH_KEY, ED_ASSERT_KEY, ED_CONTROL_KEY and ED_RESULT_KEY must be different keys');
  const launchKey = sets.launch[0]!,
    assertKey = sets.assert[0]!,
    controlKey = sets.control[0]!;
  const jwks = { keys: all.map((k) => k.publicJwk) };
  /* the result key is published on its own (GET /v1/results/jwks.json), so the set a partner venue reads stays the three it
     was told about */
  const resultJwks = { keys: resultKeys.map((k) => k.publicJwk) };
  /* only the launch keys verify a launch token (a token signed with another purpose's key is not one) */
  const launchJwks = { keys: sets.launch.map((k) => k.publicJwk) };
  const signer: HttpSigner = signerOf(controlKey.kid, controlKey.privateJwk as Record<string, unknown>);
  return {
    jwks,
    resultJwks,
    /** the signing key id of each purpose */
    kids: { launch: launchKey.kid, assert: assertKey.kid, control: controlKey.kid } as Record<Purpose, string>,
    /** signs our control calls to a venue (RFC 9421): the control key only */
    signer,
    /** A show's public result as a compact JWS (EdDSA) whose payload is exactly `json`: the result key only. Null when this
     *  server has no result key. */
    async signResult(json: string): Promise<{ jws: string; kid: string } | null> {
      const key = resultKeys[0];
      if (!key) return null;
      const jws = await new CompactSign(new TextEncoder().encode(json))
        .setProtectedHeader({ alg: 'EdDSA', typ: 'application/json', kid: key.kid })
        .sign(key.privateKey);
      return { jws, kid: key.kid };
    },
    /** The client assertion that proves who we are at a venue's token endpoint (OAuth `private_key_jwt`): iss and sub are
     *  our client id, aud is that endpoint's address, a fresh jti, a few minutes long. The assertion key only. */
    async assertion(c: { clientId: string; aud: string; ttlSec?: number }) {
      const now = Math.floor(clock() / 1000);
      return new SignJWT({})
        .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid: assertKey.kid })
        .setIssuer(c.clientId)
        .setSubject(c.clientId)
        .setAudience(c.aud)
        .setIssuedAt(now)
        .setExpirationTime(now + (c.ttlSec ?? 120))
        .setJti(randomBytes(12).toString('base64url'))
        .sign(assertKey.privateKey);
    },
    /** a launch token for one seat in one contest: the launch key only */
    async mint(c: { aud: string; sub: string; contest: string; seat: string; mode?: string; ttlSec?: number }) {
      const now = Math.floor(clock() / 1000);
      const claims = { contest: c.contest, seat: c.seat, mode: c.mode ?? 'player' };
      const exp = now + (c.ttlSec ?? 120);
      const token = await new SignJWT(claims)
        .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid: launchKey.kid })
        .setIssuer('earnduel')
        .setAudience(c.aud)
        .setSubject(c.sub)
        .setIssuedAt(now)
        .setExpirationTime(exp)
        .setJti(randomBytes(12).toString('base64url'))
        .sign(launchKey.privateKey);
      return { token, exp };
    },
    /** What a venue does with a launch token (tests and the check script): only a launch key verifies it. */
    async verify(token: string, aud: string) {
      const { createLocalJWKSet } = await import('jose');
      try {
        const { payload } = await jwtVerify(token, createLocalJWKSet(launchJwks), {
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
