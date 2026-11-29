// What a group needs (28 Nov 2026): the Live chat (lines from the server only, each once, yours as `you`; sending asks the
// server and adds nothing itself), the server's notifications in his bell (only what his engine does not note itself;
// opening the sheet marks them read), and share links made by the server for our own pages. A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { emit } from '@/callout/core/bus';
import { chatOf, chatSend } from '@/callout/core/predictions';
import { THREAD } from '@/callout/core/thread';
import { UI } from '@/callout/core/ui';
import { notesAll } from '@/callout/core/you';
import { SEAMS } from '@/callout/seams';
import type { ChatShow } from '@/callout/types/predictions';
import { chatAttach, chatTake, connectChat } from '@/lib/callout/chat';
import { connectNotes, openHref } from '@/lib/callout/notes';
import { connectShare } from '@/lib/callout/share';

const API = 'https://api.example.com';
const T0 = Date.now();
const flush = () => new Promise((r) => setTimeout(r, 0));
const stops: Array<() => void> = [];
afterEach(() => {
  stops.splice(0).forEach((f) => f());
  SEAMS.me = null;
  SEAMS.live = false;
});

function fake(routes: Record<string, (body: unknown) => Response>) {
  const asked: Array<{ method: string; path: string; body: unknown }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    asked.push({ method, path, body });
    const f = routes[`${method} ${path}`];
    return f ? f(body) : new Response('{}', { status: 404 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, asked };
}
const line = (id: string, h: string, txt: string) => ({ id, h, txt, mkt: null, at: T0 });

describe('the Live chat', () => {
  test('a real room’s lines come from the server, each once, yours as you; sending only asks the server', async () => {
    SEAMS.live = true;
    SEAMS.me = { handle: 'ada' } as unknown as NonNullable<typeof SEAMS.me>;
    let status = 200;
    const s = fake({
      'GET /v1/rooms/rm_1/chat': () =>
        Response.json({ lines: [line('ch_1', 'bobo', 'come on'), line('ch_2', 'ada', 'here')] }),
      'POST /v1/rooms/rm_1/chat': (b) =>
        status === 200
          ? Response.json(line('ch_3', 'ada', (b as { text: string }).text))
          : Response.json({ error: { code: 'slow_down', message: 'One line at a time' } }, { status }),
    });
    stops.push(connectChat({ api: API, fetch: s.fetch }).stop);
    const sh = {
      cfg: { title: 'Ada’s bout', gp: 'SOL', remote: {} },
      S: { round: 1 },
      CAP: 10_000,
    } as unknown as ChatShow;
    stops.push(chatAttach('rm_1', () => sh));
    await flush();
    await flush();
    expect(chatOf(sh).map((m) => `${m.h}: ${m.txt}`)).toEqual(['bobo: come on', 'you: here']);

    /* a frame heard twice (a reconnect replays it) shows once */
    chatTake('rm_1', line('ch_2', 'ada', 'here'));
    chatTake('rm_1', line('ch_4', 'cyan', 'who is up?'));
    chatTake('rm_1', { id: 'bad' });
    expect(chatOf(sh).map((m) => m.txt)).toEqual(['come on', 'here', 'who is up?']);

    /* you say something: the server is asked; nothing is added until its frame comes back */
    chatSend(sh, '  nice ');
    await flush();
    expect(s.asked.at(-1)).toMatchObject({ method: 'POST', path: '/v1/rooms/rm_1/chat', body: { text: 'nice' } });
    expect(chatOf(sh)).toHaveLength(3);
    chatTake('rm_1', line('ch_3', 'ada', 'nice'));
    expect(chatOf(sh).at(-1)).toMatchObject({ h: 'you', txt: 'nice' });

    /* refused: the server's reason, and still nothing added */
    status = 429;
    chatSend(sh, 'again');
    await flush();
    await flush();
    expect(UI.toast).toBe('One line at a time');
    expect(chatOf(sh)).toHaveLength(4);
  });
});

describe('the bell', () => {
  test('only what his engine does not note itself; Open goes where the server points; opening the sheet reads them', async () => {
    const n = (id: number, kind: string, title: string, read = false, href = '/u/bobo') => ({
      id,
      kind,
      title,
      body: '',
      href,
      at: T0 - id,
      read,
    });
    const s = fake({
      'GET /v1/me/notifications': () =>
        Response.json({
          items: [
            n(3, 'follow', '@bobo started following you'),
            n(2, 'bout.invite', '@bobo called you out'),
            n(1, 'follow', '@cyan started following you', true),
          ],
          unread: 2,
        }),
      'POST /v1/me/notifications/read': () => Response.json({ unread: 1 }),
    });
    const before = THREAD.length;
    const c = connectNotes({ api: API, fetch: s.fetch });
    stops.push(c.stop);
    await c.ready;
    const mine = notesAll().filter((m) => m.id >= before);
    /* the invite is his own (his invites list); the read one was seen before */
    expect(mine.map((m) => m.title)).toEqual(['@bobo started following you']);
    expect(mine[0]!.actions?.[0]).toMatchObject({ label: 'Open', primary: true });
    /* nothing new: nothing posted twice */
    await c.refresh();
    expect(notesAll().filter((m) => m.id >= before)).toHaveLength(1);

    emit('sheet', 'shNotes');
    await flush();
    expect(s.asked.at(-1)).toMatchObject({ method: 'POST', path: '/v1/me/notifications/read', body: { ids: [3] } });

    /* a page outside his app is opened as a page; a screen of his app is not */
    const go = vi.fn();
    openHref('/pass/abc', go);
    expect(go).toHaveBeenCalledWith('/pass/abc');
    go.mockClear();
    openHref('/you/bouts', go);
    expect(go).not.toHaveBeenCalled();
  });
});

describe('share links', () => {
  test('the server makes the link to our own page; a demo call has none', async () => {
    const s = fake({ 'POST /v1/shares': () => Response.json({ id: 'abc', path: '/t/abc' }) });
    stops.push(connectShare({ api: API, fetch: s.fetch }).stop);
    const open = vi.fn();
    SEAMS.share!.make('trade', { id: 4 }, open);
    await flush();
    await flush();
    expect(s.asked.at(-1)).toMatchObject({ method: 'POST', path: '/v1/shares', body: { kind: 'trade', ref: 't4' } });
    expect(open).toHaveBeenCalledWith(window.location.host + '/t/abc');
    expect(SEAMS.share!.url('example.com/t/abc')).toBe(window.location.protocol + '//example.com/t/abc');

    open.mockClear();
    SEAMS.share!.make('call', { id: 1 }, open);
    await flush();
    expect(open).not.toHaveBeenCalled();
    expect(UI.toast).toBe('A demo call cannot be shared');
  });
});
