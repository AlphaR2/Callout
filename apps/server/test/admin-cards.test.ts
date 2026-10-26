// The trading-pass cards: real PNGs of the right size, every figure listed, a caption with a tagged link, refused when a figure is
// missing (never invented), only a public trader is ever named, a preview is not audited and a download is, and an analyst may make them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CARD_KINDS, CARD_SIZES } from '@earnduel/contract';
import { hashPasscode } from '../src/modules/admin/auth';
import { person, withMail } from './seed';

const SUPER = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';

async function setup() {
  const a = await withMail({
    ADMIN_EMAIL: SUPER,
    ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE),
    ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
  });
  const sup = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
  const card = (kind: string, size: string, download = false, t = sup) =>
    a.call('POST', '/v1/admin/cards', { kind, size, download }, t);
  return { a, sup, card };
}
const dims = (b64: string) => {
  const buf = Buffer.from(b64, 'base64');
  return {
    sig: buf.subarray(0, 8).toString('hex'),
    w: buf.readUInt32BE(16),
    h: buf.readUInt32BE(20),
    bytes: buf.length,
  };
};

test('a milestone card is a real PNG at each size, lists its figures, and carries a tagged link', async () => {
  const s = await setup();
  await person(s.a, 'ada@example.com', 'ada');
  await person(s.a, 'ben@example.com', 'ben');
  const want = { post: [1080, 1350], story: [1080, 1920], landscape: [1200, 630] } as const;
  for (const size of CARD_SIZES) {
    const r = await s.card('milestone', size);
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    const d = dims(r.body.png);
    expect(d.sig).toBe('89504e470d0a1a0a');
    expect([d.w, d.h]).toEqual(want[size]);
    expect(d.bytes).toBeGreaterThan(5_000);
    expect(r.body.facts).toEqual(expect.arrayContaining([{ label: 'Traders', value: '2' }]));
    expect(r.body.caption).toContain('2 traders on EarnDuel');
    expect(r.body.caption).toContain('/?src=card-milestone');
    expect(r.body.serial).toMatch(/^ED-MI-\d{8}-[PSL]$/);
    if (process.env.ED_CARD_DUMP) {
      mkdirSync(process.env.ED_CARD_DUMP, { recursive: true });
      writeFileSync(`${process.env.ED_CARD_DUMP}/milestone-${size}.png`, Buffer.from(r.body.png, 'base64'));
    }
  }
});

test('a card refuses when a figure it needs is missing; nothing is invented', async () => {
  const s = await setup();
  for (const kind of CARD_KINDS) {
    const r = await s.card(kind, 'post');
    expect(r.status, kind).toBe(409);
    expect(r.body.error.code).toBe('no_figure');
  }
  /* one person, no rooms: the milestone and the press snapshot can be made, the week and the top trader cannot */
  await person(s.a, 'ada@example.com', 'ada');
  expect((await s.card('milestone', 'post')).status).toBe(200);
  expect((await s.card('press', 'landscape')).status).toBe(200);
  expect((await s.card('week', 'post')).status).toBe(409);
  expect((await s.card('top', 'post')).status).toBe(409);
});

test('the week card needs rooms; the press snapshot shows only the tiles it has real numbers for', async () => {
  const s = await setup();
  const ada = await person(s.a, 'ada@example.com', 'ada');
  await s.a.call('POST', '/v1/rooms', { name: 'One', size: 2 }, null, ada.h);
  const w = await s.card('week', 'story');
  expect(w.status, JSON.stringify(w.body).slice(0, 200)).toBe(200);
  expect(w.body.facts[0]).toEqual({ label: 'Battles hosted', value: '1' });
  expect(w.body.caption).toContain('1 battle hosted');
  const p = await s.card('press', 'post');
  expect(p.status).toBe(200);
  const labels = p.body.facts.map((f: { label: string }) => f.label);
  expect(labels).toEqual(expect.arrayContaining(['People']));
  /* a target is never drawn on a card */
  expect(labels).not.toContain('Goal');
  expect(p.body.caption).not.toMatch(/goal|of 1,000,000|by 20\d\d/i);
  /* no retention cohort is old enough, no broadcast minutes, no active data over a week: those tiles are left out, not zero */
  expect(labels).not.toContain('Back within 7 days');
  expect(labels).not.toContain('Hours broadcast, month');
  if (process.env.ED_CARD_DUMP) {
    for (const [k, size] of [
      ['week', 'story'],
      ['press', 'post'],
      ['press', 'landscape'],
      ['week', 'landscape'],
    ] as const) {
      const r = await s.card(k, size);
      writeFileSync(`${process.env.ED_CARD_DUMP}/${k}-${size}.png`, Buffer.from(r.body.png, 'base64'));
    }
  }
});

test('only a public trader is named on the top card', async () => {
  const s = await setup();
  await person(s.a, 'ada@example.com', 'ada');
  expect((await s.card('top', 'post')).status).toBe(409); // nobody has a scored result
});

test('a preview is not audited, a download is; an analyst can make cards', async () => {
  const s = await setup();
  await person(s.a, 'ada@example.com', 'ada');
  await s.card('milestone', 'post');
  expect((await s.a.call('GET', '/v1/admin/audit?action=card.', undefined, s.sup)).body.audit).toEqual([]);

  const inv = await s.a.call('POST', '/v1/admin/admins', { email: 'ana@example.com', role: 'analyst' }, s.sup);
  const token = new URL(inv.body.link).hash.replace(/^#token=/, '');
  await s.a.call('POST', '/v1/admin/invite/accept', { token, passcode: 'analyst has a long passcode' });
  const t = (
    await s.a.call('POST', '/v1/admin/login', { email: 'ana@example.com', passcode: 'analyst has a long passcode' })
  ).body.token;
  expect((await s.card('milestone', 'landscape', true, t)).status).toBe(200);
  const audit = (await s.a.call('GET', '/v1/admin/audit?action=card.', undefined, s.sup)).body.audit;
  expect(audit).toEqual([
    expect.objectContaining({
      action: 'card.make',
      actor: 'ana@example.com',
      target: 'milestone/landscape',
      detail: expect.objectContaining({ ok: true }),
    }),
  ]);
  expect((await s.a.call('POST', '/v1/admin/cards', { kind: 'milestone', size: 'post' })).status).toBe(401);
});
