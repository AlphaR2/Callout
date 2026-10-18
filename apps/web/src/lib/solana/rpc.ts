// The few Solana calls the browser makes, all through our server (POST /v1/solana/rpc): the RPC provider's key stays on the
// server, the server allows only these methods, and a send only from the person's own registered wallet.
import { z } from 'zod';
import { api, data } from '@/lib/api';

export class RpcError extends Error {
  constructor(
    message: string,
    readonly kind: 'unavailable' | 'rejected' | 'malformed',
  ) {
    super(message);
  }
}

let nextId = 1;
const envelope = z.object({
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});

async function call<T>(method: string, params: unknown[], schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await data(api.solanaRpc({ body: { jsonrpc: '2.0', id: nextId++, method, params } }), 200);
  } catch (e) {
    throw new RpcError((e as Error).message || 'Could not reach the Solana network.', 'unavailable');
  }
  const env = envelope.safeParse(body);
  if (!env.success) throw new RpcError('The Solana network sent something unexpected.', 'malformed');
  if (env.data.error) throw new RpcError(env.data.error.message, 'rejected');
  const r = schema.safeParse(env.data.result);
  if (!r.success) throw new RpcError('The Solana network sent something unexpected.', 'malformed');
  return r.data;
}

/** an account as `jsonParsed` returns it; only the fields we read */
export const accountInfo = z.object({ lamports: z.number(), owner: z.string(), data: z.unknown() }).nullable();
export type AccountInfo = z.infer<typeof accountInfo>;

const context = <T extends z.ZodTypeAny>(v: T) => z.object({ value: v });

export const getMultipleAccounts = (addresses: string[]) =>
  call(
    'getMultipleAccounts',
    [addresses, { encoding: 'jsonParsed', commitment: 'confirmed' }],
    context(z.array(accountInfo)),
  ).then((r) => r.value);

export const simulate = (transactionBase64: string, accounts: string[]) =>
  call(
    'simulateTransaction',
    [
      transactionBase64,
      {
        encoding: 'base64',
        sigVerify: false,
        replaceRecentBlockhash: false,
        commitment: 'confirmed',
        accounts: { encoding: 'jsonParsed', addresses: accounts },
      },
    ],
    context(
      z.object({
        err: z.unknown().nullable(),
        logs: z.array(z.string()).nullable().optional(),
        accounts: z.array(accountInfo).nullable().optional(),
      }),
    ),
  ).then((r) => r.value);

export const sendTransaction = (transactionBase64: string) =>
  call(
    'sendTransaction',
    [transactionBase64, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 3 }],
    z.string(),
  );

export const signatureStatus = (signature: string) =>
  call(
    'getSignatureStatuses',
    [[signature], { searchTransactionHistory: false }],
    context(
      z.array(
        z.object({ err: z.unknown().nullable(), confirmationStatus: z.string().nullable().optional() }).nullable(),
      ),
    ),
  ).then((r) => r.value[0] ?? null);
