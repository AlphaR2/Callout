// Growth and engagement for the admin area: where people first came from (set once, never themselves), visit counters that keep
// nothing about a visitor, the days people are active, the funnel from joining to coming back, weekly retention (a window counts
// only once it is over), and what people do. Everything is an aggregate.
import { eq } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { activeDays, siteHits, users } from '../src/db/schema';
import { dayNumber } from '../src/modules/users/activity';
import { person, withMail } from './seed';

const SUPER = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130' };
const DAY = 86_400_000;

async function setup() {
  const a = await withMail({
    ADMIN_EMAIL: SUPER,
    ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE),
    ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
  });
  const sup = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
  const db = a.database.db;
  const growth = async () => (await a.call('GET', '/v1/admin/growth', undefined, sup)).body;
  /** the fire-and-forget writes (an active day) land before the next read */
  const settle = () => new Promise((r) => setTimeout(r, 60));
  return { a, sup, db, growth, settle };
}

test('the first note of where someone came from counts; a later one, a bad tag and their own link change nothing', async () => {
  const s = await setup();
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const ben = await person(s.a, 'ben@example.com', 'ben');
  const note = (who: typeof ada, body: Record<string, unknown>) =>
    s.a.call('POST', '/v1/me/attribution', body, null, who.h);

  expect((await note(ben, { src: 'x-launch', ref: 'ada' })).status).toBe(200);
  /* the second note (another link, another browser) does not overwrite the first */
  expect((await note(ben, { src: 'youtube', ref: 'someone_else' })).status).toBe(200);
  /* a tag with capitals or spaces is refused; nobody can refer themselves */
  expect((await note(ada, { src: 'Bad Tag!' })).status).toBe(400);
  expect((await note(ada, { src: 'organic', ref: 'ada' })).status).toBe(200);
  /* signed out: no note */
  expect((await s.a.call('POST', '/v1/me/attribution', { src: 'x' })).status).toBe(401);

  const g = await s.growth();
  expect(g.sources).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ src: 'x-launch', joined: 1, onboarded: 1 }),
      expect.objectContaining({ src: 'organic', joined: 1 }),
    ]),
  );
  expect(g.sources.map((x: { src: string }) => x.src)).not.toContain('youtube');
  /* ben came by ada's link: she is the one top referrer; ada did not refer herself */
  expect(g.referrals).toMatchObject({
    referred: 1,
    joined: 2,
    top: [expect.objectContaining({ handle: 'ada', joined: 1 })],
  });
});

test('visit counters hold a count per day, page kind and source, and nothing about the visitor; programs are not counted', async () => {
  const s = await setup();
  const hit = (page: string, src?: string, fresh = true, ua: Record<string, string> = UA) =>
    s.a.call('POST', '/v1/hit', { page, ...(src ? { src } : {}), fresh }, null, ua);
  expect((await hit('home', 'x-launch')).status).toBe(200);
  expect((await hit('home', 'x-launch', false)).status).toBe(200);
  expect((await hit('watch')).status).toBe(200);
  /* a program, an address instead of a page kind, and a bad tag are not counted or are refused */
  expect((await hit('home', 'x-launch', true, { 'user-agent': 'Googlebot/2.1' })).status).toBe(200);
  expect((await hit('/pass/SECRETTOKEN')).status).toBe(400);
  expect((await hit('home', 'Has Spaces')).status).toBe(400);

  const rows = await s.db.select().from(siteHits);
  expect(rows).toHaveLength(2);
  expect(rows.find((r) => r.path === 'home')).toMatchObject({ src: 'x-launch', views: 2, visitors: 1 });
  expect(rows.find((r) => r.path === 'watch')).toMatchObject({ src: 'direct', views: 1, visitors: 1 });
  /* the table has no column that could name a visitor */
  expect(Object.keys(rows[0]!).sort()).toEqual(['day', 'path', 'src', 'views', 'visitors']);

  const v = (await s.growth()).visits;
  expect(v).toMatchObject({ views7: 3, visitors7: 2, views30: 3 });
  expect(v.byPage).toEqual([
    { page: 'home', views: 2 },
    { page: 'watch', views: 1 },
  ]);
  expect(v.bySource[0]).toMatchObject({ src: 'x-launch', views: 2, visitors: 1 });
  expect(v.perDay.at(-1)).toMatchObject({ views: 3, visitors: 2 });
});

test('a signed-in person is counted active once a day; today’s active people are counted, and "since" says how far the data goes back', async () => {
  const s = await setup();
  const ada = await person(s.a, 'ada@example.com', 'ada');
  await person(s.a, 'ben@example.com', 'ben');
  for (let i = 0; i < 3; i++) await s.a.call('GET', '/v1/me', undefined, null, ada.h);
  await s.settle();
  const rows = await s.db.select().from(activeDays);
  expect(rows.filter((r) => r.userId === ada.id)).toHaveLength(1); // three requests, one row
  const g = await s.growth();
  expect(g.active.dau).toBeGreaterThanOrEqual(1);
  expect(g.active.wau).toBe(g.active.mau);
  expect(g.active.stickiness).toBeNull(); // not a month of data yet
  expect(g.active.since).toBe(new Date().toISOString().slice(0, 10));
  expect(g.active.perDay).toHaveLength(30);
  expect(g.people).toHaveLength(90);
  expect(g.people.at(-1)).toMatchObject({ joined: 2, total: 2 });
});

test('the funnel and the weekly retention count who came back, and a window counts only once it is over', async () => {
  const s = await setup();
  const people = [];
  for (const n of ['aa', 'bb', 'cc', 'dd']) people.push(await person(s.a, `${n}@example.com`, `t_${n}`));
  const today = dayNumber(Date.now());
  /* they all joined 20 days ago (one cohort, long over for the 1 and 7 day windows, not yet the 30 day one) */
  const joined = new Date(Date.now() - 20 * DAY);
  /* signing in just now counted them active today: start from a clean record of who came back */
  await s.settle();
  await s.db.delete(activeDays);
  for (const p of people) await s.db.update(users).set({ createdAt: joined }).where(eq(users.id, p.id));
  const cd = dayNumber(joined.getTime());
  await s.db.insert(activeDays).values([
    { userId: people[0]!.id, day: cd }, // the day they joined: not "coming back"
    { userId: people[0]!.id, day: cd + 1 }, // back the next day
    { userId: people[1]!.id, day: cd + 5 }, // back within a week
    { userId: people[2]!.id, day: cd + 15 }, // back, but after a week
  ]);
  const g = await s.growth();
  expect(g.funnel).toMatchObject({ joined: 4, onboarded: 4, returned: 3 });
  expect(today - cd).toBe(20);
  const cohort = g.retention.find((c: { size: number }) => c.size === 4);
  expect(cohort).toBeDefined();
  expect(cohort).toMatchObject({ d1: 25, d7: 50 });
  /* the 30-day window of that cohort is not over yet: not a number, not a zero */
  expect(cohort.d30).toBeNull();
});

test('engagement counts the last 30 days: rooms, callouts, follows, results, and who hosts most', async () => {
  const s = await setup();
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bola = await person(s.a, 'bola@example.com', 'bola');
  await s.a.call('POST', '/v1/rooms', { name: 'One', size: 2 }, null, ada.h);
  await s.a.call('POST', '/v1/rooms', { name: 'Two', size: 4 }, null, ada.h);
  await s.a.call('POST', '/v1/rooms', { name: 'Three', size: 4 }, null, bola.h);
  await s.a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, bola.h);
  await s.a.call('POST', '/v1/callouts', { to: 'bola', roundMin: 10, when: { mode: 'now' } }, null, ada.h);
  await s.a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);

  const e = (await s.a.call('GET', '/v1/admin/engagement', undefined, s.sup)).body;
  expect(e.perDay).toHaveLength(30);
  expect(e.perDay.at(-1)).toMatchObject({ rooms: 3, callouts: 1, follows: 1 });
  expect(e.roomsBySize).toEqual([
    { size: 2, rooms: 1 },
    { size: 4, rooms: 2 },
  ]);
  expect(e.callouts).toEqual({ sent: 1, accepted: 0 });
  expect(e.top.hosts[0]).toMatchObject({ handle: 'ada', rooms: 2 });
  expect(e.avgField).toBeNull(); // no result yet
});

test('only an admin reads growth; an analyst may', async () => {
  const s = await setup();
  expect((await s.a.call('GET', '/v1/admin/growth')).status).toBe(401);
  expect((await s.a.call('GET', '/v1/admin/engagement')).status).toBe(401);
  const inv = await s.a.call('POST', '/v1/admin/admins', { email: 'ana@example.com', role: 'analyst' }, s.sup);
  const token = new URL(inv.body.link).hash.replace(/^#token=/, '');
  await s.a.call('POST', '/v1/admin/invite/accept', { token, passcode: 'analyst has a long passcode' });
  const t = (
    await s.a.call('POST', '/v1/admin/login', { email: 'ana@example.com', passcode: 'analyst has a long passcode' })
  ).body.token;
  expect((await s.a.call('GET', '/v1/admin/growth', undefined, t)).status).toBe(200);
  expect((await s.a.call('GET', '/v1/admin/engagement', undefined, t)).status).toBe(200);
});
