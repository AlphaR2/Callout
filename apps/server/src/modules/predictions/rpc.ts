// A few Solana RPC calls, through the server: the provider's key stays here and never reaches a browser. Only the calls a
// wallet flow needs are allowed (reading, simulating, sending), and a send is allowed only for a transaction whose fee payer
// is the signed-in person's own registered wallet (this is not a general relay).
import { parseTx } from '@earnduel/solana';
import { fail } from '../../core/errors';

const ALLOWED = new Set([
  'getLatestBlockhash',
  'getBlockHeight',
  'getBalance',
  'getAccountInfo',
  'getMultipleAccounts',
  'getSignatureStatuses',
  'simulateTransaction',
  'sendTransaction',
]);
const MAX_PARAM_BYTES = 8_000;

export interface RpcDeps {
  urls: string[];
  fetch?: typeof fetch;
}

export function createRpc(d: RpcDeps) {
  const f = d.fetch ?? globalThis.fetch;
  /** one request, on the first provider that answers */
  async function forward(body: unknown): Promise<unknown> {
    let last = 'no RPC provider is set';
    for (const url of d.urls) {
      try {
        const r = await f(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15_000),
        });
        if (r.ok) return (await r.json()) as unknown;
        last = `the provider answered ${r.status}`;
      } catch (e) {
        last = (e as Error).message;
      }
    }
    return fail(502, 'rpc_unavailable', `Solana could not be reached (${last})`);
  }
  return {
    /** The server's own reads (never a browser's request). */
    async read<T>(method: string, params: unknown[]): Promise<T> {
      const r = (await forward({ jsonrpc: '2.0', id: 1, method, params })) as {
        result?: T;
        error?: { message?: string };
      };
      if (r.result === undefined) fail(502, 'rpc_unavailable', r.error?.message ?? 'Solana did not answer');
      return r.result as T;
    },
    /** Forward one call. `wallet` is the signed-in person's registered wallet (a send must be from it). */
    async call(
      body: { jsonrpc: '2.0'; id: string | number; method: string; params?: unknown[] },
      wallet: string | null,
    ) {
      if (!ALLOWED.has(body.method)) fail(403, 'rpc_method', `${body.method} is not available here`);
      if (JSON.stringify(body.params ?? []).length > MAX_PARAM_BYTES)
        fail(413, 'rpc_too_big', 'that request is too large');
      if (body.method === 'sendTransaction') {
        const raw = body.params?.[0];
        const enc = (body.params?.[1] as { encoding?: string } | undefined)?.encoding;
        if (typeof raw !== 'string' || enc !== 'base64') fail(400, 'rpc_send', 'send a base64 transaction');
        let payer: string | undefined;
        try {
          payer = parseTx(Uint8Array.from(Buffer.from(raw as string, 'base64'))).accountKeys[0];
        } catch {
          fail(400, 'rpc_send', 'that is not a transaction');
        }
        if (!wallet || payer !== wallet)
          fail(403, 'rpc_send', 'you can only send transactions from your registered wallet');
      }
      return forward(body);
    },
  };
}
export type Rpc = ReturnType<typeof createRpc>;
