// RFC 9421 signing the way NectarFi's arena does it (their `auth/signing.rs`): the signature base, the digest rule, the nonce
// and clock checks. The base is built here again, by hand, from their documented format, so a mistake in lib/httpsig.ts
// cannot hide behind itself.
import { createHash, createPrivateKey, generateKeyPairSync, sign as edSign } from 'node:crypto';
import { expect, test } from 'vitest';
import {
  contentDigest,
  parseSignatureInput,
  publicKeyOf,
  signatureBase,
  signerOf,
  signRequest,
  verifyRequest,
} from '../src/modules/venues/httpsig';

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    pub: publicKey.export({ format: 'jwk' }) as Record<string, unknown>,
    priv: privateKey.export({ format: 'jwk' }) as Record<string, unknown>,
  };
};
const URL_ = 'https://arena-api.nectarfi.finance/arena/v1/venues/earnduel/contests/rm_x/accounts';
const NOW = 1_800_000_000_000;

test('a signed POST: sig1, the three covered parts, a hex nonce, ed25519, and a signature that verifies over the documented base', async () => {
  const k = pair();
  const body = JSON.stringify({ seat: 'C-02', handle: 'Tunde', player: 'p_1' });
  const h = signRequest(signerOf('t1', k.priv), 'post', URL_, body, NOW);
  expect(h['content-digest']).toBe(`sha-256=:${createHash('sha256').update(body).digest('base64')}:`);
  const m =
    /^sig1=\("@method" "@target-uri" "content-digest"\);created=1800000000;nonce="([0-9a-f]{32})";keyid="t1";alg="ed25519"$/.exec(
      h['signature-input'],
    );
  expect(m, h['signature-input']).toBeTruthy();
  /* the base, by hand */
  const params = h['signature-input'].slice('sig1='.length);
  const base = `"@method": POST\n"@target-uri": ${URL_}\n"content-digest": ${h['content-digest']}\n"@signature-params": ${params}`;
  expect(base).toBe(signatureBase('POST', URL_, h['content-digest']!, params));
  const sig = Buffer.from(/^sig1=:(.+):$/.exec(h.signature)![1]!, 'base64');
  expect(sig).toHaveLength(64);
  const r = await verifyRequest({
    method: 'POST',
    targetUri: URL_,
    body,
    digestHeader: h['content-digest']!,
    signatureInput: h['signature-input'],
    signature: h.signature,
    nowMs: NOW + 1000,
    keyFor: async (kid) => (kid === 't1' ? publicKeyOf(k.pub) : null),
  });
  expect(r).toMatchObject({ ok: true, keyId: 't1' });
});

test('a request without a body signs no digest and covers only the method and the address', async () => {
  const k = pair();
  const url = 'https://arena-api.nectarfi.finance/arena/v1/venues/earnduel/accounts/nacc_1/events?after=4';
  const h = signRequest(signerOf('t1', k.priv), 'GET', url, undefined, NOW);
  expect(h['content-digest']).toBeUndefined();
  expect(parseSignatureInput(h['signature-input'])?.components).toEqual(['@method', '@target-uri']);
  const ok = await verifyRequest({
    method: 'GET',
    targetUri: url,
    body: null,
    signatureInput: h['signature-input'],
    signature: h.signature,
    nowMs: NOW,
    keyFor: async () => publicKeyOf(k.pub),
  });
  expect(ok.ok).toBe(true);
  /* the query is part of what is signed */
  const other = await verifyRequest({
    method: 'GET',
    targetUri: url.replace('after=4', 'after=0'),
    body: null,
    signatureInput: h['signature-input'],
    signature: h.signature,
    nowMs: NOW,
    keyFor: async () => publicKeyOf(k.pub),
  });
  expect(other).toEqual({ ok: false, reason: 'bad_signature' });
});

test('what is refused: a changed body, another address, another key, an unknown key, a stale time, a bad nonce, another algorithm', async () => {
  const k = pair(),
    stranger = pair();
  const body = '{"a":1}';
  const h = signRequest(signerOf('t1', k.priv), 'POST', URL_, body, NOW);
  const check = (over: Partial<Parameters<typeof verifyRequest>[0]> = {}) =>
    verifyRequest({
      method: 'POST',
      targetUri: URL_,
      body,
      digestHeader: h['content-digest']!,
      signatureInput: h['signature-input'],
      signature: h.signature,
      nowMs: NOW,
      keyFor: async () => publicKeyOf(k.pub),
      ...over,
    });
  expect((await check()).ok).toBe(true);
  expect(await check({ body: '{"a":2}' })).toEqual({ ok: false, reason: 'bad_digest' });
  expect(await check({ targetUri: URL_ + '/x' })).toEqual({ ok: false, reason: 'bad_signature' });
  expect(await check({ keyFor: async () => publicKeyOf(stranger.pub) })).toEqual({
    ok: false,
    reason: 'bad_signature',
  });
  expect(await check({ keyFor: async () => null })).toEqual({ ok: false, reason: 'unknown_key' });
  expect(await check({ nowMs: NOW + 301_000 })).toEqual({ ok: false, reason: 'stale' });
  expect(await check({ nowMs: NOW - 301_000 })).toEqual({ ok: false, reason: 'stale' });
  expect(await check({ signatureInput: h['signature-input'].replace(/nonce="[0-9a-f]+"/, 'nonce="short"') })).toEqual({
    ok: false,
    reason: 'bad_nonce',
  });
  expect(await check({ signatureInput: h['signature-input'].replace('ed25519', 'rsa-pss') })).toEqual({
    ok: false,
    reason: 'bad_algorithm',
  });
  expect(await check({ signature: 'nope' })).toEqual({ ok: false, reason: 'malformed' });
  /* a body without its digest covered is refused: it could be swapped */
  const bare = signRequest(signerOf('t1', k.priv), 'POST', URL_, undefined, NOW);
  expect(
    await check({ signatureInput: bare['signature-input'], signature: bare.signature, digestHeader: null }),
  ).toEqual({ ok: false, reason: 'missing_component' });
});

test('a signature made by another implementation (the documented format, built by hand) verifies', async () => {
  const k = pair();
  const body = '{"x":1}';
  const digest = contentDigest(body);
  const params = `("@method" "@target-uri" "content-digest");created=1800000000;nonce="00112233445566778899aabbccddeeff";keyid="nfi_k1";alg="ed25519"`;
  const base = `"@method": POST\n"@target-uri": ${URL_}\n"content-digest": ${digest}\n"@signature-params": ${params}`;
  const sig = edSign(null, Buffer.from(base), createPrivateKey({ key: k.priv as never, format: 'jwk' })).toString(
    'base64',
  );
  const r = await verifyRequest({
    method: 'POST',
    targetUri: URL_,
    body,
    digestHeader: digest,
    signatureInput: `sig1=${params}`,
    signature: `sig1=:${sig}:`,
    nowMs: NOW,
    keyFor: async (kid) => (kid === 'nfi_k1' ? publicKeyOf(k.pub) : null),
  });
  expect(r).toMatchObject({ ok: true, keyId: 'nfi_k1', created: 1_800_000_000 });
});
