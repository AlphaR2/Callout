import { describe, expect, test } from 'vitest';
import { csp, origins, sentryReportUrl } from '../src/lib/csp';

const directive = (value: string, name: string) =>
  value
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.slice(name.length + 1)
    .split(' ');

describe('the Content-Security-Policy header', () => {
  const prod = {
    api: 'https://api.example.com/',
    sentryDsn: 'https://abc123@o42.ingest.sentry.io/77',
    video: 'wss://*.livekit.cloud https://*.livekit.cloud',
    media: 'https://media.example.com,https://customer-xyz.cloudflarestream.com/some/path',
    frames: 'https://venue.example.com/earnduel',
  };

  test('reports only until it is told to enforce', () => {
    expect(csp(prod).key).toBe('Content-Security-Policy-Report-Only');
    expect(csp({ ...prod, enforce: true }).key).toBe('Content-Security-Policy');
  });

  test('scripts only from this site; eval only in development', () => {
    expect(directive(csp(prod).value, 'script-src')).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directive(csp({ ...prod, dev: true }).value, 'script-src')).toContain("'unsafe-eval'");
  });

  test('connections: our server and its socket, video, media and Sentry, nothing else', () => {
    expect(directive(csp(prod).value, 'connect-src')).toEqual([
      "'self'",
      'https://api.example.com',
      'wss://api.example.com',
      'wss://*.livekit.cloud',
      'https://*.livekit.cloud',
      'https://media.example.com',
      'https://customer-xyz.cloudflarestream.com',
      'https://o42.ingest.sentry.io',
    ]);
  });

  test('frames only from the venues; no plugins; nobody frames us; no <base> rewrite', () => {
    const v = csp(prod).value;
    expect(directive(v, 'frame-src')).toEqual(['https://venue.example.com']);
    expect(directive(csp({ api: prod.api }).value, 'frame-src')).toEqual(["'none'"]);
    expect(directive(v, 'object-src')).toEqual(["'none'"]);
    expect(directive(v, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(v, 'base-uri')).toEqual(["'self'"]);
  });

  test('"Create a wallet" (CSP_PRIVY) opens Privy\'s frame and services, and only then', () => {
    const on = csp({ ...prod, privy: true }).value;
    expect(directive(on, 'frame-src')).toContain('https://auth.privy.io');
    expect(directive(on, 'connect-src')).toEqual(
      expect.arrayContaining(['https://auth.privy.io', 'https://*.rpc.privy.systems']),
    );
    expect(directive(csp(prod).value, 'connect-src')).not.toContain('https://auth.privy.io');
    expect(directive(csp({ api: prod.api, privy: true }).value, 'frame-src')).not.toContain("'none'");
  });

  test('violations go to Sentry when there is a DSN, and nowhere otherwise', () => {
    expect(sentryReportUrl(prod.sentryDsn)).toBe('https://o42.ingest.sentry.io/api/77/security/?sentry_key=abc123');
    expect(csp(prod).reportTo).toBe('https://o42.ingest.sentry.io/api/77/security/?sentry_key=abc123');
    expect(directive(csp(prod).value, 'report-to')).toEqual(['csp']);
    const quiet = csp({ api: prod.api });
    expect(quiet.reportTo).toBeNull();
    expect(quiet.value).not.toContain('report-');
  });

  test('a local server over http gets a ws:// socket', () => {
    expect(directive(csp({ api: 'http://localhost:4000' }).value, 'connect-src')).toEqual([
      "'self'",
      'http://localhost:4000',
      'ws://localhost:4000',
    ]);
  });

  test('a setting that is not an address stops the build instead of shipping a broken policy', () => {
    expect(() => origins('media.example.com')).toThrow(/not an address/);
    expect(() => csp({ api: prod.api, sentryDsn: 'https://o42.ingest.sentry.io/' })).toThrow(/not a Sentry DSN/);
    expect(origins('https://a.example.com https://a.example.com/x')).toEqual(['https://a.example.com']);
  });
});
