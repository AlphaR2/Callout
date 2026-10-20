// The app as deployed, on an in-memory PGlite database, driven with app.inject: no network, no ports.
import { afterEach } from 'vitest';
import { buildApp, type AppOptions } from '../src/app';
import { connectPglite } from '../src/db/client';
import { loadEnv } from '../src/core/env';

export const SECRET = 'test-only-room-signing-secret-0123456789abcdef'; // a test value, never a real secret
export const APP = 'https://app.example';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()!();
});

export interface Res<T = any> {
  status: number;
  body: T;
  headers: Record<string, string | string[] | number | undefined>;
}

export async function makeApp(
  o: { env?: Record<string, string> } & Partial<Omit<AppOptions, 'env' | 'database'>> = {},
) {
  const { env: extra, ...rest } = o;
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ROOM_SIGNING_SECRET: SECRET,
    APP_ORIGIN: APP,
    ED_NO_LIMITS: '1',
    ...extra,
  });
  const database = await connectPglite();
  const app = await buildApp({ env, database, logger: false, ...rest });
  await app.ready();
  open.push(async () => {
    await app.close();
    await database.close();
  });

  async function call<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    body?: unknown,
    token?: string | null,
    headers: Record<string, string> = {},
  ): Promise<Res<T>> {
    const r = await app.inject({
      method,
      url,
      ...(body !== undefined ? { payload: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
    });
    let parsed: unknown;
    try {
      parsed = r.body ? r.json() : null;
    } catch {
      parsed = r.body;
    }
    return { status: r.statusCode, body: parsed as T, headers: r.headers };
  }
  return { app, env, call, database };
}
export type Call = Awaited<ReturnType<typeof makeApp>>['call'];

/** decode a JWT's claims without checking it (tests read what a token says) */
export const claims = (t: string) => JSON.parse(Buffer.from(t.split('.')[1]!, 'base64url').toString());
