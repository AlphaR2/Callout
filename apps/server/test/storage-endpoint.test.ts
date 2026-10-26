import { describe, expect, it } from 'vitest';
import { loadEnv, privateHost } from '../src/core/env';
import { storageService } from '../src/modules/storage/r2';

const base = { R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY: 'k', R2_SECRET: 's', R2_BUCKET: 'b' };

describe('storage endpoint', () => {
  it('uses the R2 address of the account by default', () => {
    expect(storageService(base).upload?.endpoint).toBe('https://acct.r2.cloudflarestorage.com');
  });
  it('uses R2_ENDPOINT (a local MinIO) when set, without a trailing slash', async () => {
    const s = storageService({ ...base, R2_ENDPOINT: 'http://localhost:9000/' });
    expect(s.upload?.endpoint).toBe('http://localhost:9000');
    expect(await s.signedUrl('live/r/a.mp4')).toMatch(/^http:\/\/localhost:9000\/b\/live\/r\/a\.mp4\?/);
  });
  it('gives Egress its own address when it reaches the bucket another way; download links keep the server’s', async () => {
    const s = storageService({
      ...base,
      R2_ENDPOINT: 'http://localhost:9000',
      R2_EGRESS_ENDPOINT: 'http://host.docker.internal:9000/',
    });
    expect(s.upload?.endpoint).toBe('http://host.docker.internal:9000');
    expect(await s.signedUrl('recordings/r/a.mp4')).toMatch(/^http:\/\/localhost:9000\//);
  });
  it('tells whether a file is there yet (404: no; 2xx: yes; anything else, or no answer: cannot tell)', async () => {
    const answer = (status: number) => storageService(base, async () => new Response(null, { status }));
    expect(await answer(200).exists('live/r/x/live.m3u8')).toBe(true);
    expect(await answer(404).exists('live/r/x/live.m3u8')).toBe(false);
    expect(await answer(503).exists('live/r/x/live.m3u8')).toBeNull();
    const down = storageService(base, async () => {
      throw new Error('refused');
    });
    expect(await down.exists('live/r/x/live.m3u8')).toBeNull();
  });
  it('is not ready without credentials', () => {
    expect(storageService({ R2_ENDPOINT: 'http://x:9000' }).upload).toBeNull();
  });
});

describe('the media test’s settings never reach a deploy', () => {
  const prod = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://x.example/db',
    ROOM_SIGNING_SECRET: 'x'.repeat(32),
    BETTER_AUTH_SECRET: 'y'.repeat(32),
    ED_AUTH_URL: 'https://api.app.example',
    APP_ORIGIN: 'https://app.example',
  };
  it('refuses the bench strip, plain-http storage and a public egress health address in production', () => {
    expect(() => loadEnv({ ...prod, ED_STAGE_BENCH: '1' })).toThrow(/ED_STAGE_BENCH paints a test strip/);
    expect(() => loadEnv({ ...prod, R2_ENDPOINT: 'http://minio.example:9000' })).toThrow(/R2_ENDPOINT must be https/);
    expect(() => loadEnv({ ...prod, R2_EGRESS_ENDPOINT: 'http://x:9000' })).toThrow(/R2_EGRESS_ENDPOINT must be https/);
    expect(() => loadEnv({ ...prod, ED_EGRESS_HEALTH_URL: 'http://203.0.113.9:9091' })).toThrow(
      /ED_EGRESS_HEALTH_URL must be a private address/,
    );
  });
  it('a private network is a private address', () => {
    for (const ok of [
      'http://localhost:9091',
      'http://127.0.0.1:9091',
      'http://10.0.0.5:9091',
      'http://172.20.1.2:9091',
      'http://192.168.0.110:9091',
      'http://100.101.1.2:9091',
      'http://egress.internal:9091',
    ])
      expect(privateHost(ok), ok).toBe(true);
    for (const no of [
      'http://203.0.113.9:9091',
      'http://egress.example.com:9091',
      'http://172.32.0.1:9091',
      'not a url',
    ])
      expect(privateHost(no), no).toBe(false);
  });
});
