// Seam 8: his alerts and saved settings on our server. His store reads and writes the profile; an alert he sets goes to
// the server; one the server fires is shown once, through his own alertFire. A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { alertAdd, alertCheck } from '@/callout/core/alerts';
import { ST } from '@/callout/core/state';
import { store } from '@/callout/core/storage';
import { UI } from '@/callout/core/ui';
import type { AlertRule } from '@/callout/types/alerts';
import { connectAlerts } from '@/lib/callout/alerts';
import { connectMarket } from '@/lib/callout/market';

const API = 'https://api.example.com';
const T0 = Date.now();

class FakeSocket {
  onmessage = null;
  onclose = null;
  onopen = null;
  constructor(public url: string) {}
  close() {}
}

function server() {
  const asked: Array<{ method: string; path: string; body?: unknown }> = [];
  let alerts: object[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== 'GET') asked.push({ method, path, body });
    if (path === '/v1/prices')
      return Response.json({
        at: T0,
        markets: [{ sym: 'SOL', name: 'Solana', dec: 2, maxLeverage: 25, price: 100, vol: 0.001, stale: false }],
      });
    if (path.startsWith('/v1/markets/')) return Response.json({ sym: 'SOL', tf: '1m', candles: [] });
    if (path === '/v1/me/prefs' && method === 'GET')
      return Response.json({ prefs: { set: { voice: false, tick: true, kronos: true, vchart: false } } });
    if (path === '/v1/me/prefs') return Response.json({ ok: true });
    if (path === '/v1/me/alerts' && method === 'GET') return Response.json({ alerts });
    if (path === '/v1/me/alerts') {
      const v = {
        id: 'al_1',
        text: body.text,
        rule: body.rule,
        status: 'on',
        createdAt: T0,
        firedAt: null,
        fact: null,
      };
      alerts = [v];
      return Response.json(v);
    }
    return new Response('{}', { status: 404 });
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    asked,
    fire: () => (alerts = alerts.map((a) => ({ ...a, status: 'fired', firedAt: T0 + 1000, fact: 'SOL is above 101' }))),
  };
}

const stops: Array<() => void> = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
});

describe('his alerts and settings on our server', () => {
  test('settings come from the profile and are saved there; his alert goes to the server; a fired one shows once', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const a = connectAlerts({ api: API, fetch: s.fetch });
    await a.ready;
    stops.push(a.stop, m.stop);

    expect(store.get('set', null)).toEqual({ voice: false, tick: true, kronos: true, vchart: false });
    vi.useFakeTimers();
    store.set('coins', ['SOL']);
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    await vi.waitFor(() =>
      expect(s.asked.find((x) => x.path === '/v1/me/prefs')?.body).toMatchObject({ prefs: { coins: ['SOL'] } }),
    );

    /* his sheet sets an alert: it goes to the server; his browser check does nothing */
    const pair = (await import('@/callout/core/market')).PAIRS[0]!;
    const rule = { ok: true, k: 'price', pair, tf: '1m', px0: 100, v: 101, dir: 1 } as AlertRule;
    alertAdd('SOL above 101', rule);
    await vi.waitFor(() => expect(s.asked.some((x) => x.path === '/v1/me/alerts')).toBe(true));
    expect(s.asked.find((x) => x.path === '/v1/me/alerts')!.body).toEqual({
      text: 'SOL above 101',
      rule: { k: 'price', sym: 'SOL', tf: '1m', px0: 100, v: 101, dir: 1 },
    });
    pair.price = 105;
    alertCheck();
    expect(ST.alerts[0]!.status).toBe('on'); // only the server decides

    /* the server fires it: shown once, through his own note and toast */
    s.fire();
    await a.refresh();
    expect(UI.toast).toBe('Alert · SOL is above 101');
    expect(ST.alerts[0]!.status).toBe('fired');
    UI.toast = '';
    await a.refresh();
    expect(UI.toast).toBe('');
  });
});
