// You in his app (lib/callout/me.ts, added 27 Nov 2026): your name and photo for his You header from our server (a photo
// only when this server keeps it), and the account actions his Settings sheet lists with our server: your profile, Find
// people, your contests and signing out. A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SEAMS } from '@/callout/seams';
import { connectMe, onBoutGuide, onFindPeople, onProfileUnfinished } from '@/lib/callout/me';

const API = 'https://api.example.com';

function server(image: string | null) {
  const asked: string[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    asked.push(`${init?.method ?? 'GET'} ${url.replace(API, '')}`);
    if (url === `${API}/v1/me`)
      return Response.json({ user: { name: 'ada', image }, profile: { handle: 'ada', displayName: 'Ada Lovelace' } });
    return Response.json({ ok: true });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, asked };
}

const stops: Array<() => void> = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
});

describe('you, in his app', () => {
  test('your name and our photo; a photo from elsewhere is not used', async () => {
    const s = server(`${API}/v1/avatars/u1.webp`);
    const me = connectMe({ api: API, fetch: s.fetch, go: () => {} });
    stops.push(me.stop);
    await me.ready;
    expect(SEAMS.me).toMatchObject({ name: 'Ada Lovelace', handle: 'ada', photo: `${API}/v1/avatars/u1.webp` });
    me.stop();

    const g = server('https://lh3.googleusercontent.com/a/x');
    const me2 = connectMe({ api: API, fetch: g.fetch, go: () => {} });
    stops.push(me2.stop);
    await me2.ready;
    expect(SEAMS.me?.photo).toBeNull();
  });

  test('a signed-in person who has not finished the first step is sent to it (a Google sign-in lands in the app)', async () => {
    const reply = (ready: boolean) =>
      vi.fn(async () =>
        Response.json({ user: { name: 'ada' }, profile: { handle: null, displayName: '', ready } }),
      ) as unknown as typeof globalThis.fetch;
    let sent = 0;
    const off = onProfileUnfinished(() => sent++);
    const a = connectMe({ api: API, fetch: reply(false), go: () => {} });
    stops.push(a.stop);
    await a.ready;
    expect(sent).toBe(1);
    a.stop();
    const b = connectMe({ api: API, fetch: reply(true), go: () => {} });
    stops.push(b.stop);
    await b.ready;
    expect(sent).toBe(1);
    off();
  });

  test('the account actions: profile, contests, Find people, sign out (then the landing page)', async () => {
    const s = server(null);
    const went: string[] = [];
    const me = connectMe({ api: API, fetch: s.fetch, go: (h) => went.push(h) });
    stops.push(me.stop);
    await me.ready;
    let found = 0;
    const off = onFindPeople(() => found++);
    SEAMS.me!.profile();
    SEAMS.me!.contests();
    SEAMS.me!.findPeople();
    off();
    SEAMS.me!.findPeople();
    expect(found).toBe(1);
    /* his Bouts tab's "How Edge works" opens EarnDuel's guide in the page */
    let guided = 0;
    const offGuide = onBoutGuide(() => guided++);
    SEAMS.me!.guide();
    offGuide();
    SEAMS.me!.guide();
    expect(guided).toBe(1);
    await SEAMS.me!.signOut();
    expect(s.asked).toContain('POST /v1/auth/sign-out');
    expect(went).toEqual(['/me/settings', '/you/bouts', '/']);
  });
});
