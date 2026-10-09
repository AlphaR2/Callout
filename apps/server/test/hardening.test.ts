// The helpers every provider call now goes through: retrying what is transient, bounding what hangs, sealing what is stored.
import { expect, test } from 'vitest';
import { isTransient, withRetry, withTimeout } from '../src/core/retry';
import { seal, unseal } from '../src/core/seal';
import { mailService } from '../src/modules/mail/resend';

const SECRET = 'seal-test-secret-0123456789-abcdefghijklmnop';

test('what is transient: no answer, a timeout, a 5xx, a rate limit; a refusal is not', () => {
  expect(isTransient({ status: 503 })).toBe(true);
  expect(isTransient({ status: 429 })).toBe(true);
  expect(isTransient({ status: 400 })).toBe(false);
  expect(isTransient({ status: 404 })).toBe(false);
  expect(isTransient({ code: 'ECONNRESET' })).toBe(true);
  expect(isTransient({ code: 'unavailable' })).toBe(true);
  expect(isTransient(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe(true);
  expect(isTransient(new TypeError('fetch failed'))).toBe(true);
  expect(isTransient(new Error('bad stream key'))).toBe(false);
  expect(isTransient({ cause: { code: 'ETIMEDOUT' } })).toBe(true);
});

test('withRetry asks again on a transient failure, and not on a refusal', async () => {
  let n = 0;
  const ok = await withRetry(
    async () => {
      if (++n < 3) throw Object.assign(new Error('down'), { status: 503 });
      return 'done';
    },
    { tries: 3, baseMs: 1 },
  );
  expect(ok).toBe('done');
  expect(n).toBe(3);

  let m = 0;
  await expect(
    withRetry(
      async () => {
        m++;
        throw Object.assign(new Error('refused'), { status: 400 });
      },
      { tries: 3, baseMs: 1 },
    ),
  ).rejects.toThrow('refused');
  expect(m).toBe(1);

  let k = 0;
  await expect(
    withRetry(
      async () => {
        k++;
        throw Object.assign(new Error('still down'), { status: 500 });
      },
      { tries: 2, baseMs: 1 },
    ),
  ).rejects.toThrow('still down');
  expect(k).toBe(2);
});

test('withTimeout gives up on a hung call with a transient error', async () => {
  const hung = new Promise<never>(() => {});
  const e = await withTimeout(hung, 20, 'the test call').catch((x) => x as Error);
  expect(e.message).toContain('timed out');
  expect(isTransient(e)).toBe(true);
  expect(await withTimeout(Promise.resolve(7), 50)).toBe(7);
});

test('a sealed value opens only with the same secret and purpose; an old plain value passes through', () => {
  const s = seal(SECRET, 'rtmp', 'rtmp://a.rtmp.youtube.com/live2/abcd-efgh');
  expect(s.startsWith('v1.')).toBe(true);
  expect(s).not.toContain('youtube');
  expect(unseal(SECRET, 'rtmp', s)).toBe('rtmp://a.rtmp.youtube.com/live2/abcd-efgh');
  expect(unseal(SECRET + 'x', 'rtmp', s)).toBeNull();
  expect(unseal(SECRET, 'other', s)).toBeNull();
  expect(unseal(SECRET, 'rtmp', s.slice(0, -3) + 'AAA')).toBeNull();
  expect(unseal(SECRET, 'rtmp', 'rtmp://plain/key')).toBe('rtmp://plain/key');
  expect(seal(SECRET, 'rtmp', 'x')).not.toBe(seal(SECRET, 'rtmp', 'x')); // a fresh iv each time
});

test('the mail service says which failures are worth asking about again, and sends an idempotency key', async () => {
  const seen: Array<Record<string, string>> = [];
  const answer = (status: number, body: object = {}) =>
    (async (_url: unknown, init?: RequestInit) => {
      seen.push(init!.headers as Record<string, string>);
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
  const mail = { to: 'a@example.com', subject: 's', html: 'h', text: 't', idempotencyKey: 'pass-r-p-1' };

  const down = await mailService(
    { RESEND_API_KEY: 're_test', ED_MAIL_FROM: 'EarnDuel <hi@example.com>' },
    answer(503),
  ).send(mail);
  expect(down).toMatchObject({ status: 'failed', retryable: true });
  const limited = await mailService({ RESEND_API_KEY: 're_test', ED_MAIL_FROM: 'hi@example.com' }, answer(429)).send(
    mail,
  );
  expect(limited).toMatchObject({ status: 'failed', retryable: true });
  const bad = await mailService(
    { RESEND_API_KEY: 're_test', ED_MAIL_FROM: 'hi@example.com' },
    answer(422, { message: 'invalid to' }),
  ).send(mail);
  expect(bad).toMatchObject({ status: 'failed', retryable: false });
  const ok = await mailService(
    { RESEND_API_KEY: 're_test', ED_MAIL_FROM: 'hi@example.com' },
    answer(200, { id: 'e_1' }),
  ).send(mail);
  expect(ok).toEqual({ status: 'sent', id: 'e_1' });
  expect(seen.every((h) => h['idempotency-key'] === 'pass-r-p-1')).toBe(true);
});

test('Cloudflare Stream: a live input gives the ingest address and the playback address; a refusal is not retried', async () => {
  const { cloudflareStream } = await import('../src/modules/video/cloudflare-stream');
  const calls: Array<{ url: string; body: Record<string, unknown> | null }> = [];
  const f = (async (url: unknown, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    });
    return new Response(
      JSON.stringify({
        success: true,
        result: { uid: 'abc123', rtmps: { url: 'rtmps://live.cloudflare.com:443/live/', streamKey: 'KEY' } },
      }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
  const s = cloudflareStream(
    {
      CF_STREAM_API_TOKEN: 't',
      CF_STREAM_ACCOUNT_ID: 'acct',
      CF_STREAM_CUSTOMER_CODE: 'customer-xyz.cloudflarestream.com',
    },
    f,
  );
  expect(s.ready).toBe(true);
  const input = await s.createInput('rm_1');
  expect(input.rtmp).toBe('rtmps://live.cloudflare.com:443/live/KEY');
  expect(input.hls).toBe('https://customer-xyz.cloudflarestream.com/abc123/manifest/video.m3u8?protocol=llhls');
  expect(calls[0]!.url).toContain('/accounts/acct/stream/live_inputs');
  expect(calls[0]!.body).toMatchObject({
    preferLowLatency: true,
    recording: { mode: 'automatic' },
    deleteRecordingAfterDays: 30,
  });

  const plain = cloudflareStream(
    {
      CF_STREAM_API_TOKEN: 't',
      CF_STREAM_ACCOUNT_ID: 'a',
      CF_STREAM_CUSTOMER_CODE: 'xyz',
      CF_STREAM_LOW_LATENCY: false,
    },
    f,
  );
  expect((await plain.createInput('rm_2')).hls).toBe(
    'https://customer-xyz.cloudflarestream.com/abc123/manifest/video.m3u8',
  );
  expect(calls[1]!.body).toMatchObject({ preferLowLatency: false, recording: { mode: 'off' } });

  let n = 0;
  const refused = cloudflareStream(
    { CF_STREAM_API_TOKEN: 't', CF_STREAM_ACCOUNT_ID: 'a', CF_STREAM_CUSTOMER_CODE: 'x' },
    (async () => {
      n++;
      return new Response(JSON.stringify({ success: false, errors: [{ message: 'no permission' }] }), { status: 403 });
    }) as unknown as typeof fetch,
  );
  await expect(refused.createInput('rm_3')).rejects.toThrow('no permission');
  expect(n).toBe(1);
  expect(cloudflareStream({}).ready).toBe(false);
});

test('logged request lines carry no token: query credentials and token-shaped path segments are masked, room ids stay', async () => {
  const { scrubUrl } = await import('../src/core/log');
  expect(scrubUrl('/v1/rooms/rm_abcdefghij12/live?token=eyJhbGciOi.abc.def&x=1')).toBe(
    '/v1/rooms/rm_abcdefghij12/live?token=…&x=1',
  );
  expect(scrubUrl('/v1/invites/8KEu5FWvHZbKeGofE976ZlsacQLDvVAw/open')).toBe('/v1/invites/[token]/open');
  expect(scrubUrl('/stage/rm_abcdefghij12?st=abc&o=def')).toBe('/stage/rm_abcdefghij12?st=…&o=…');
  expect(scrubUrl('/v1/health')).toBe('/v1/health');
  expect(scrubUrl(undefined)).toBe('');
});

test('a secret pasted into a dashboard with quotes or spaces around it is read as what it is', async () => {
  const { loadEnv } = await import('../src/core/env');
  const base = { NODE_ENV: 'test', ROOM_SIGNING_SECRET: SECRET };
  const hash = 'scrypt$32768$8$1$c2FsdA==$aGFzaA==';
  /* the colon form (what admin:hash prints now) is accepted as it is */
  expect(loadEnv({ ...base, ADMIN_PASSCODE_HASH: 'scrypt:32768:8:1:c2FsdA==:aGFzaA==' }).ADMIN_PASSCODE_HASH).toBe(
    'scrypt:32768:8:1:c2FsdA==:aGFzaA==',
  );
  for (const pasted of [hash, `"${hash}"`, `'${hash}'`, `  ${hash}  `, ` "${hash}" `]) {
    const e = loadEnv({
      ...base,
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: pasted,
      ADMIN_SIGNING_SECRET: 'x'.repeat(40),
    });
    expect(e.ADMIN_PASSCODE_HASH).toBe(hash);
  }
  /* something that is not the hash says what it should be */
  expect(() => loadEnv({ ...base, ADMIN_PASSCODE_HASH: 'hunter2' })).toThrow(/starts with "hunter2"/);
  /* blank is unset */
  expect(loadEnv({ ...base, ADMIN_PASSCODE_HASH: '  ' }).ADMIN_PASSCODE_HASH).toBeUndefined();
});
