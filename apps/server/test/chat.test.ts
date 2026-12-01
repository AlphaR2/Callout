// Live chat (Callout, opened 28 Nov 2026; its predictions stay parked): real people only, on the call comments' rules,
// saved and sent to everyone in the room on its live socket. And bouts on the public Live list: anyone can watch a bout
// with others in it while it is on air; it still has no public page and no prediction markets.
import { serverMessage } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

async function setup() {
  const clock = { t: T0 };
  const a = await withMail({}, { clock: () => clock.t, liveTimers: false });
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bobo');
  const cy = await person(a, 'cy@example.com', 'cyan');
  /** Ada's bout with Bo, on air */
  async function bout(size = 2) {
    const room = await a.app.rooms.create(
      { edId: ada.id, name: '@ada' },
      {
        name: '@ada’s bout',
        play: 'paper',
        size,
        hostPlays: true,
        drum: { roundMin: 5, breakMin: 1, preshowMin: 0 },
        timing: { mode: 'now' },
        origin: { kind: 'bout', id: 'bt_' + size },
        rounds: 1,
      },
    );
    if (size > 1) {
      const pass = await a.app.rooms.invite(room.id, { name: '@bobo' });
      await a.call('POST', `/v1/invites/${pass.token}/join`, undefined, null, bo.h);
      await a.call('POST', `/v1/invites/${pass.token}/ready`, { camera: false, mic: false }, null, bo.h);
      await a.app.rooms.doors(room.id);
      await a.app.rooms.admit(room.id, pass.id);
    } else await a.app.rooms.doors(room.id);
    await a.app.rooms.ring(room.id);
    await wait();
    return room.id;
  }
  /** a viewer's socket on a room: the chat lines it hears */
  async function viewer(roomId: string) {
    const tok = (await a.call('POST', `/v1/watch/${roomId}/token`, {})).body.token as string;
    const ws = await a.app.injectWS(`/v1/rooms/${roomId}/live?token=${encodeURIComponent(tok)}`);
    const heard: string[] = [];
    ws.on('message', (d) => {
      const m = serverMessage.parse(JSON.parse(String(d)));
      if (m.t === 'frame' && m.ch === 'chat') heard.push(`${m.data.h}: ${m.data.txt}`);
    });
    return { heard, close: () => ws.terminate() };
  }
  return { a, clock, ada, bo, cy, bout, viewer };
}

describe('live chat', () => {
  test('real people, no links, one line at a time; saved, then sent to the room; blocked people are not read', async () => {
    const { a, clock, ada, bo, cy, bout, viewer } = await setup();
    const id = await bout();
    const v = await viewer(id);
    const say = (who: { h: Record<string, string> } | null, text: string) =>
      a.call('POST', `/v1/rooms/${id}/chat`, { text }, null, who?.h);

    expect((await say(null, 'hello')).status).toBe(401);
    const one = await say(bo, '  come on   ada ');
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    expect(one.body).toMatchObject({ h: 'bobo', txt: 'come on ada', mkt: null });
    expect((await say(bo, 'again')).status).toBe(429);
    clock.t += 2500;
    expect((await say(bo, 'see bit.ly/x')).status).toBe(400);
    expect((await say(bo, 'x'.repeat(141))).status).toBe(400);
    expect((await say(cy, 'who is up?')).status).toBe(200);
    await wait();
    /* everyone in the room heard both, as they were said */
    expect(v.heard).toEqual(['bobo: come on ada', 'cyan: who is up?']);

    /* opening the chat reads the latest lines; Ada blocks Cy, so Cy's line is not read by her */
    const lines = async (who: { h: Record<string, string> } | null) =>
      (await a.call('GET', `/v1/rooms/${id}/chat`, undefined, null, who?.h)).body.lines.map((l: { h: string }) => l.h);
    expect(await lines(null)).toEqual(['bobo', 'cyan']);
    expect((await a.call('POST', '/v1/users/cyan/block', {}, null, ada.h)).status).toBe(200);
    expect(await lines(ada)).toEqual(['bobo']);
    expect((await a.call('GET', '/v1/rooms/rm_0000000000nope/chat')).status).toBe(404);
    v.close();
  });
});

describe('bouts on Live', () => {
  test('a bout, a solo session too, is listed for anyone while it is on air, not for its own players', async () => {
    const { a, ada, bo, cy, bout } = await setup();
    const id = await bout(2);
    const list = async (who: { h: Record<string, string> } | null) =>
      (await a.call('GET', '/v1/upcoming', undefined, null, who?.h)).body.duels as {
        room: string;
        href: string;
        state: string;
      }[];
    const seen = await list(cy);
    expect(seen.find((x) => x.room === id)).toMatchObject({ state: 'live', href: `/w/${id}` });
    expect((await list(null)).some((x) => x.room === id)).toBe(true);
    /* its players are in it already (their own bout is their screen) */
    expect((await list(ada)).some((x) => x.room === id)).toBe(false);
    expect((await list(bo)).some((x) => x.room === id)).toBe(false);
    /* a solo session is listed too (1 Dec 2026), for others and not for its own player */
    const solo = await bout(1);
    expect((await list(cy)).find((x) => x.room === solo)).toMatchObject({ state: 'live', href: `/w/${solo}` });
    expect((await list(ada)).some((x) => x.room === solo)).toBe(false);
  });
});
