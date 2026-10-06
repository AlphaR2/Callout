// @ts-check
// R415 · The launch token: how a guest's venue frame starts already signed in, without a password in the frame and without
// third-party cookies. EarnDuel signs a short-lived token (Ed25519, a compact JWT) for one seat in one contest; the venue's
// server checks it against our public key (GET /v1/launch/jwks.json) and starts a session limited to that seat's contest account.
// The token never goes in a URL path or query: the guest page puts it in the frame's fragment (#launch=…).
// Keys: EARNDUEL_LAUNCH_PRIVATE_KEY (a PEM, kept in the vault). Without it a key is made at start-up (fine for local runs; every
// restart changes it, so a venue that cached the key must re-read the JWKS).
import { generateKeyPairSync, createPrivateKey, createPublicKey, createHash, sign as edSign, verify as edVerify, randomBytes } from 'node:crypto';

const b64 = o => Buffer.from(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)).toString('base64url');
export function launchService(env = process.env, clock = () => Date.now()) {
  const pem = env.EARNDUEL_LAUNCH_PRIVATE_KEY;
  const priv = pem ? createPrivateKey(pem.replace(/\\n/g, '\n')) : generateKeyPairSync('ed25519').privateKey, pub = createPublicKey(priv);
  const jwk = /** @type {any} */ (pub.export({ format: 'jwk' })), kid = createHash('sha256').update(String(jwk.x)).digest('base64url').slice(0, 12);
  const jwks = { keys: [{ ...jwk, kid, use: 'sig', alg: 'EdDSA' }] };
  /** @param {{ aud: string, sub: string, contest: string, seat: string, mode?: string, ttlSec?: number }} c */
  function mint(c) {
    const now = Math.floor(clock() / 1000), head = { alg: 'EdDSA', typ: 'JWT', kid }, body = { iss: 'earnduel', aud: c.aud, sub: c.sub, contest: c.contest, seat: c.seat, mode: c.mode || 'player', iat: now, exp: now + (c.ttlSec || 120), jti: randomBytes(9).toString('base64url') };
    const input = b64(head) + '.' + b64(body);
    return { token: input + '.' + edSign(null, Buffer.from(input), priv).toString('base64url'), exp: body.exp, claims: body };
  }
  /** what a venue does with a token (used by the tests and the check script) */
  function verify(token, aud) {
    const [h, p, s] = String(token).split('.'); if (!h || !p || !s) return null;
    if (!edVerify(null, Buffer.from(h + '.' + p), pub, Buffer.from(s, 'base64url'))) return null;
    const c = JSON.parse(Buffer.from(p, 'base64url').toString()); if (c.aud !== aud || c.exp < Math.floor(clock() / 1000)) return null; return c;
  }
  return { mint, verify, jwks, kid };
}
