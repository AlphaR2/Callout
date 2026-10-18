// Sign, send, and wait for it to land. The wallet only ever signs (never signs-and-sends): that way the signature can be
// compared with the bytes that were checked, and the same signed bytes can be sent again if the network drops them. A wallet
// that returns different bytes from the ones it was handed is refused.
import { encode, parseTx } from '@earnduel/solana';
import { Blocked } from './check';
import { sendTransaction, signatureStatus } from './rpc';

export interface Signer {
  address: string;
  signTransaction(transaction: Uint8Array): Promise<Uint8Array>;
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Ask the wallet to sign the checked bytes, make sure it signed exactly those, and send them. Returns the signature. */
export async function signAndSend(transaction: string, signer: Signer): Promise<{ signature: string; signed: string }> {
  const bytes = Uint8Array.from(atob(transaction), (c) => c.charCodeAt(0));
  const checked = parseTx(bytes);
  const signedBytes = await signer.signTransaction(bytes);
  const signed = parseTx(signedBytes);
  if (!same(signed.message, checked.message))
    throw new Blocked('Your wallet signed something different from what was checked, so it was not sent.');
  const sig = signed.signatures[0];
  if (!sig || sig.every((b) => b === 0)) throw new Blocked('Your wallet did not sign.');
  const signature = encode(sig);
  const sent = await sendTransaction(b64(signedBytes));
  if (sent !== signature)
    throw new Blocked('The network took a different transaction from the one signed, so it is not trusted.');
  return { signature, signed: b64(signedBytes) };
}

/** Wait until the signature is confirmed on the chain (sending the same bytes again now and then); throws if it fails or never lands. */
export async function landed(
  signature: string,
  signed: string,
  o: { signal?: AbortSignal; ms?: number } = {},
): Promise<void> {
  const until = Date.now() + (o.ms ?? 90_000);
  let last = 0;
  while (Date.now() < until) {
    if (o.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const s = await signatureStatus(signature).catch(() => null);
    if (s?.err) throw new Blocked('The transaction failed on the network. Nothing was taken.');
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return;
    if (Date.now() - last > 4_000) {
      last = Date.now();
      void sendTransaction(signed).catch(() => undefined);
    }
    await sleep(2_000);
  }
  throw new Blocked('The transaction has not landed yet. Check your wallet; it may still go through.');
}
