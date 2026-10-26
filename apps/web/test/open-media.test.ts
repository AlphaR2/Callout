import { expect, test } from 'vitest';
import { openMedia, problemOf } from '../src/components/guest/open-media';

/** a stand-in stream: just its tracks */
function stream(kinds: Array<'video' | 'audio'>) {
  const tracks = kinds.map((kind) => ({ kind }));
  return {
    tracks,
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
    addTrack: (t: { kind: 'video' | 'audio' }) => void tracks.push(t),
  } as unknown as MediaStream & { tracks: Array<{ kind: string }> };
}
const err = (name: string, message = '') => Object.assign(new Error(message), { name });

/** a browser with these devices; `busy` ones are held by another app */
function browser(o: { cam?: boolean; mic?: boolean; busy?: Array<'cam' | 'mic'>; deny?: string }) {
  const asked: MediaStreamConstraints[] = [];
  const gum = async (c: MediaStreamConstraints) => {
    asked.push(c);
    if (o.deny) throw err('NotAllowedError', o.deny);
    const kinds: Array<'video' | 'audio'> = [];
    for (const [k, have, kind] of [
      ['cam', o.cam, 'video'],
      ['mic', o.mic, 'audio'],
    ] as const) {
      if (!c[kind]) continue;
      const v = c[kind] as { deviceId?: { exact: string } } | true;
      if (!have || (v !== true && v.deviceId && v.deviceId.exact === 'gone')) throw err('NotFoundError');
      if (o.busy?.includes(k)) throw err('NotReadableError');
      kinds.push(kind);
    }
    return stream(kinds);
  };
  return { gum, asked };
}
const kinds = (r: Awaited<ReturnType<typeof openMedia>>) =>
  'stream' in r ? (r.stream as unknown as { tracks: Array<{ kind: string }> }).tracks.map((t) => t.kind) : r.problem;

test('both there: one ask, both kept', async () => {
  const b = browser({ cam: true, mic: true });
  expect(kinds(await openMedia(b.gum, { cam: null, mic: null }))).toEqual(['video', 'audio']);
  expect(b.asked).toHaveLength(1);
});

test('a mic and no webcam (or the other way) keeps the one that is there, instead of "nothing found"', async () => {
  expect(kinds(await openMedia(browser({ mic: true }).gum, { cam: null, mic: null }))).toEqual(['audio']);
  expect(kinds(await openMedia(browser({ cam: true }).gum, { cam: null, mic: null }))).toEqual(['video']);
});

test('a camera another app holds: the mic still opens; both held says so', async () => {
  expect(
    kinds(await openMedia(browser({ cam: true, mic: true, busy: ['cam'] }).gum, { cam: null, mic: null })),
  ).toEqual(['audio']);
  const r = await openMedia(browser({ cam: true, mic: true, busy: ['cam', 'mic'] }).gum, { cam: null, mic: null });
  expect(r).toEqual({ problem: 'busy', detail: 'NotReadableError' });
});

test('a remembered device that is gone falls back to the browser’s choice', async () => {
  const b = browser({ cam: true, mic: true });
  expect(kinds(await openMedia(b.gum, { cam: 'gone', mic: null }))).toEqual(['video', 'audio']);
});

test('nothing at all, no browser support, a refusal and a system block each say what they are', async () => {
  expect(await openMedia(browser({}).gum, { cam: null, mic: null })).toEqual({
    problem: 'none',
    detail: 'NotFoundError',
  });
  expect(await openMedia(undefined, { cam: null, mic: null })).toMatchObject({ problem: 'unsupported' });
  const denied = browser({ cam: true, mic: true, deny: 'Permission denied' });
  expect(await openMedia(denied.gum, { cam: null, mic: null })).toMatchObject({ problem: 'blocked' });
  expect(denied.asked).toHaveLength(1); // a refusal is not asked again
  expect(problemOf(err('NotAllowedError', 'Permission denied by system'))).toBe('system');
  expect(problemOf(err('SecurityError'))).toBe('unsupported');
  expect(problemOf(err('TypeError'))).toBe('other');
});
