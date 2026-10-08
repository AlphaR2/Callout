// RFC 9421 HTTP Message Signatures with Ed25519, in the shape NectarFi's arena speaks them (their `arena/auth/signing.rs`):
//
//   Content-Digest:  sha-256=:<base64 sha256(body)>:                        (only when there is a body)
//   Signature-Input: sig1=("@method" "@target-uri" "content-digest");created=<s>;nonce="<hex>";keyid="<kid>";alg="ed25519"
//   Signature:       sig1=:<base64 ed25519 signature>:
//
// The signature covers the method, the full URL and the body's digest, a creation time (refused when more than five minutes
// off our clock) and a nonce (the receiver refuses one it has seen), so a request cannot be changed, redirected or replayed.
// The signed bytes are the signature base: one line per covered part, then the signature parameters.
//
// Pure functions (no I/O): who fetches keys and who remembers nonces is the caller's.
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  sign as edSign,
  verify as edVerify,
  type KeyObject,
} from 'node:crypto';

/** a signature further than this from our clock is stale */
export const MAX_SKEW_SECS = 300;
export const LABEL = 'sig1';

export interface HttpSigner {
  kid: string;
  sign(data: Uint8Array): Uint8Array;
}
export interface SignedHeaders {
  /** absent when the request has no body */
  'content-digest'?: string;
  'signature-input': string;
  signature: string;
}

export const contentDigest = (body: string | Uint8Array) =>
  `sha-256=:${createHash('sha256').update(body).digest('base64')}:`;

export const signatureParams = (withDigest: boolean, created: number, nonce: string, keyId: string) =>
  `${withDigest ? '("@method" "@target-uri" "content-digest")' : '("@method" "@target-uri")'};created=${created};nonce="${nonce}";keyid="${keyId}";alg="ed25519"`;

/** the exact bytes that are signed */
export function signatureBase(method: string, targetUri: string, digest: string | null, params: string) {
  let base = `"@method": ${method.toUpperCase()}\n"@target-uri": ${targetUri}\n`;
  if (digest) base += `"content-digest": ${digest}\n`;
  return base + `"@signature-params": ${params}`;
}

/** a signer from an Ed25519 private JWK (the key set in EARNDUEL_SIGNING_KEYS) */
export function signerOf(kid: string, privateJwk: Record<string, unknown>): HttpSigner {
  const key = createPrivateKey({ key: privateJwk as never, format: 'jwk' });
  return { kid, sign: (data) => edSign(null, Buffer.from(data), key) };
}

/** a public key from a JWK (a venue's published key) */
export const publicKeyOf = (jwk: Record<string, unknown>): KeyObject | null => {
  try {
    if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519') return null;
    return createPublicKey({ key: jwk as never, format: 'jwk' });
  } catch {
    return null;
  }
};

/** Signs a request. `body` is absent (or empty) for a request without a body: then no digest is made or covered. */
export function signRequest(
  signer: HttpSigner,
  method: string,
  targetUri: string,
  body?: string | Uint8Array | null,
  nowMs = Date.now(),
): SignedHeaders {
  const has = body != null && body.length > 0;
  const digest = has ? contentDigest(body!) : null;
  const params = signatureParams(has, Math.floor(nowMs / 1000), randomBytes(16).toString('hex'), signer.kid);
  const sig = signer.sign(Buffer.from(signatureBase(method, targetUri, digest, params)));
  return {
    ...(digest ? { 'content-digest': digest } : {}),
    'signature-input': `${LABEL}=${params}`,
    signature: `${LABEL}=:${Buffer.from(sig).toString('base64')}:`,
  };
}

export interface SignatureInput {
  label: string;
  params: string;
  components: string[];
  created: number;
  nonce: string;
  keyId: string;
  alg: string | null;
}

/** Parses `<label>=(...);created=..;nonce="..";keyid="..";alg=".."`. */
export function parseSignatureInput(header: string): SignatureInput | null {
  const h = header.trim();
  const eq = h.indexOf('=');
  if (eq < 1) return null;
  const label = h.slice(0, eq);
  if (!/^[A-Za-z0-9_.*-]{1,32}$/.test(label)) return null;
  const params = h.slice(eq + 1);
  if (!params.startsWith('(')) return null;
  const close = params.indexOf(')');
  if (close < 0) return null;
  const components = params
    .slice(1, close)
    .split(/\s+/)
    .filter(Boolean)
    .map((c) => c.replace(/^"|"$/g, ''));
  let created: number | null = null,
    nonce: string | null = null,
    keyId: string | null = null,
    alg: string | null = null;
  for (const part of params.slice(close + 1).split(';')) {
    if (!part) continue;
    const i = part.indexOf('=');
    if (i < 0) return null;
    const k = part.slice(0, i),
      v = part.slice(i + 1).replace(/^"|"$/g, '');
    if (k === 'created') created = /^-?\d+$/.test(v) ? Number(v) : null;
    else if (k === 'nonce') nonce = v;
    else if (k === 'keyid') keyId = v;
    else if (k === 'alg') alg = v;
  }
  if (created == null || nonce == null || keyId == null) return null;
  return { label, params, components, created, nonce, keyId, alg };
}

/** the bytes of `<label>=:<base64>:` */
export function parseSignature(header: string, label: string): Buffer | null {
  const m = new RegExp(`^${label.replace(/[.*]/g, '\\$&')}=:([A-Za-z0-9+/=]+):$`).exec(header.trim());
  return m ? Buffer.from(m[1]!, 'base64') : null;
}

export type VerifyFailure =
  | 'malformed'
  | 'missing_component'
  | 'bad_digest'
  | 'stale'
  | 'bad_nonce'
  | 'bad_algorithm'
  | 'unknown_key'
  | 'bad_signature';
export type Verified =
  { ok: true; keyId: string; nonce: string; created: number } | { ok: false; reason: VerifyFailure };

/** Checks a signed request. The caller must still refuse a nonce it has seen. */
export async function verifyRequest(o: {
  method: string;
  /** the full URL the sender signed: built from OUR public address, never from a Host header */
  targetUri: string;
  /** the raw body, or null for none */
  body: string | null;
  digestHeader?: string | null;
  signatureInput: string;
  signature: string;
  nowMs: number;
  keyFor(kid: string): Promise<KeyObject | null>;
}): Promise<Verified> {
  const input = parseSignatureInput(o.signatureInput);
  if (!input) return { ok: false, reason: 'malformed' };
  const sig = parseSignature(o.signature, input.label);
  if (!sig) return { ok: false, reason: 'malformed' };
  const has = (c: string) => input.components.includes(c);
  if (!has('@method') || !has('@target-uri')) return { ok: false, reason: 'missing_component' };
  let digest: string | null = null;
  if (o.body != null && o.body.length > 0) {
    if (!has('content-digest')) return { ok: false, reason: 'missing_component' };
    if (!o.digestHeader || o.digestHeader.trim() !== contentDigest(o.body)) return { ok: false, reason: 'bad_digest' };
    digest = o.digestHeader.trim();
  } else if (o.digestHeader && has('content-digest')) digest = o.digestHeader.trim();
  if (Math.abs(o.nowMs / 1000 - input.created) > MAX_SKEW_SECS) return { ok: false, reason: 'stale' };
  if (input.nonce.length < 16 || input.nonce.length > 128) return { ok: false, reason: 'bad_nonce' };
  if (input.alg != null && input.alg !== 'ed25519') return { ok: false, reason: 'bad_algorithm' };
  const key = await o.keyFor(input.keyId);
  if (!key) return { ok: false, reason: 'unknown_key' };
  const base = signatureBase(o.method, o.targetUri, digest, input.params);
  let good: boolean;
  try {
    good = edVerify(null, Buffer.from(base), key, sig);
  } catch {
    good = false;
  }
  return good
    ? { ok: true, keyId: input.keyId, nonce: input.nonce, created: input.created }
    : { ok: false, reason: 'bad_signature' };
}
