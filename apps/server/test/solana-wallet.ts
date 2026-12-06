import { generateKeyPairSync, sign } from 'node:crypto';
import { PROGRAMS, compileV0, encode, parseTx } from '@earnduel/solana';

/** an Ed25519 key as a Solana wallet: its address, and the two kinds of proof it can give */
export function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const address = encode(Uint8Array.from(Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url')));
  const signBytes = (b: Uint8Array) => Uint8Array.from(sign(null, Buffer.from(b), privateKey));
  return {
    address,
    /** raw bytes signed */
    sign: signBytes,
    /** the challenge's own bytes, signed (Phantom, Mobile Wallet Adapter, in-app browsers) */
    plain(message: string) {
      const body = new TextEncoder().encode(message);
      return {
        kind: 'message' as const,
        signature: encode(signBytes(body)),
        signed: Buffer.from(body).toString('base64'),
      };
    },
    message(message: string) {
      const body = new TextEncoder().encode(message);
      const signed = Uint8Array.from([
        0xff,
        ...Buffer.from('solana offchain'),
        1,
        0,
        0,
        body.length & 0xff,
        body.length >> 8,
        ...body,
      ]);
      return {
        kind: 'message' as const,
        signature: encode(signBytes(signed)),
        signed: Buffer.from(signed).toString('base64'),
      };
    },
    transaction(message: string) {
      const bytes = compileV0({
        payer: address,
        blockhash: '11111111111111111111111111111111',
        allowed: [PROGRAMS.memo],
        instructions: [{ programId: PROGRAMS.memo, accounts: [], data: new TextEncoder().encode(message) }],
      });
      const tx = parseTx(bytes);
      bytes.set(signBytes(tx.message), 1);
      return { kind: 'transaction' as const, transaction: Buffer.from(bytes).toString('base64') };
    },
  };
}
