// Pass emails: a pass whose contact is an email address is emailed through the job queue, against a stand-in for Resend;
// the pass records what happened; a viewer never sees contacts or delivery. (Ported from mail.test.mjs at tag v7-final.)
import { expect, test } from 'vitest';
import { mailService } from '../src/modules/mail/resend';
import { passEmail } from '../src/modules/mail/passemail';
import { APP, makeApp } from './helpers';

const MAIL = { RESEND_API_KEY: 're_test_key', ED_MAIL_FROM: 'EarnDuel <passes@example.com>' };
function fakeResend(status = 200) {
  const calls: Array<{ url: string; body: any; headers: Record<string, string> }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    return {
      ok: status < 400,
      status,
      json: async () =>
        status < 400 ? { id: 'em_123' } : { name: 'validation_error', message: 'The to address is invalid' },
    };
  }) as unknown as typeof fetch;
  return { f, calls };
}
async function setup(mail: ReturnType<typeof mailService>) {
  const t = await makeApp({ mail });
  const { room, hostToken } = (await t.call('POST', '/v1/rooms', { name: 'Friday Paper & Co', play: 'paper', size: 4 }))
    .body;
  return { ...t, room, hostToken };
}

test('a pass with an email address is emailed; the pass says so; a viewer sees neither the contact nor the delivery', async () => {
  const rs = fakeResend();
  const { app, call, room, hostToken } = await setup(mailService(MAIL, rs.f));
  expect((await call('GET', '/v1/health')).body.mail).toBe('resend');
  const x = await call(
    'POST',
    `/v1/rooms/${room.id}/invites`,
    { name: 'Maya "MC" O\'Chen', contact: 'maya@example.com' },
    hostToken,
  );
  expect(x.status).toBe(201);
  expect(x.body.pass.mail.status, 'the email waits in the job queue').toBe('queued');
  await app.jobs.drain();
  expect(rs.calls.length).toBe(1);
  const { url, body: b, headers } = rs.calls[0]!;
  expect(url).toBe('https://api.resend.com/emails');
  expect(headers.authorization, 'the key goes in the header, never the body').toBe('Bearer re_test_key');
  expect(b.to).toEqual(['maya@example.com']);
  expect(b.from).toBe('EarnDuel <passes@example.com>');
  expect(b.subject).toBe("You're invited to Friday Paper & Co · EarnDuel");
  expect(x.body.link.startsWith(APP + '/pass/')).toBe(true);
  expect(b.html.includes(x.body.link) && b.text.includes(x.body.link), 'the email carries the whole pass link').toBe(
    true,
  );
  expect(b.html).toContain('Maya &quot;MC&quot; O&#39;Chen');
  expect(b.html).toContain('Friday Paper &amp; Co');
  expect(b.html.includes('Online') && b.html.includes('When the host goes live'), 'only the room’s facts').toBe(true);
  expect(b.html).toContain('cid:edpass');
  expect(b.attachments[0]).toMatchObject({ content_id: 'edpass', filename: 'boarding-pass.png' });
  expect(Buffer.from(b.attachments[0].content, 'base64').subarray(1, 4).toString(), 'the pass is a PNG').toBe('PNG');
  expect(
    b.html.includes('C-02') && b.text.includes('Your seat: C-02'),
    'the seat is reserved when the pass is made',
  ).toBe(true);
  const host = (await call('GET', `/v1/rooms/${room.id}`, undefined, hostToken)).body.room.passes[0];
  expect([host.mail.status, host.mail.id, host.contact]).toEqual(['sent', 'em_123', 'maya@example.com']);
  const view = (await call('GET', `/v1/rooms/${room.id}`)).body.room.passes[0];
  expect([view.mail, view.contact, view.token]).toEqual([undefined, undefined, undefined]);
  const ev: string[] = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(
    (e: { type: string }) => e.type,
  );
  expect(ev, 'the ledger records the email').toContain('pass.mailed');
});

test('a phone number is not emailed; a refused email is recorded with its reason; no provider says so plainly', async () => {
  const rs = fakeResend(422);
  const { app, call, room, hostToken } = await setup(mailService(MAIL, rs.f));
  const phone = await call(
    'POST',
    `/v1/rooms/${room.id}/invites`,
    { name: 'Ben', contact: '+234 801 234 5678' },
    hostToken,
  );
  expect(phone.body.pass.mail).toBeUndefined();
  const bad = await call(
    'POST',
    `/v1/rooms/${room.id}/invites`,
    { name: 'Ada', contact: 'ada@example.com' },
    hostToken,
  );
  expect(bad.status, 'the pass is made even when the email fails').toBe(201);
  await app.jobs.drain();
  expect(rs.calls.length, 'no email for a phone number').toBe(1);
  const mail = (await call('GET', `/v1/rooms/${room.id}`, undefined, hostToken)).body.room.passes[1].mail;
  expect(mail.status).toBe('failed');
  expect(mail.why).toMatch(/invalid/);
  const off = await setup(mailService({}));
  expect((await off.call('GET', '/v1/health')).body.mail).toBe('off');
  await off.call(
    'POST',
    `/v1/rooms/${off.room.id}/invites`,
    { name: 'Eli', contact: 'eli@example.com' },
    off.hostToken,
  );
  await off.app.jobs.drain();
  expect(
    (await off.call('GET', `/v1/rooms/${off.room.id}`, undefined, off.hostToken)).body.room.passes[0].mail.status,
  ).toBe('not_configured');
});

test('the dev outbox keeps the email instead of sending it', async () => {
  const mail = mailService({ ED_MAIL_OUTBOX: true }, (async () => {
    throw new Error('no network in the outbox mode');
  }) as unknown as typeof fetch);
  const { app, call, room, hostToken } = await setup(mail);
  await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Dara', contact: 'dara@example.com' }, hostToken);
  await app.jobs.drain();
  expect(mail.outbox.length).toBe(1);
  expect(mail.outbox[0]!.to).toBe('dara@example.com');
  expect(mail.outbox[0]!.html).toContain('Open your pass');
  expect(mail.outbox[0]!.text).toContain(APP + '/pass/');
  expect((await call('GET', `/v1/rooms/${room.id}`, undefined, hostToken)).body.room.passes[0].mail.status).toBe(
    'outbox',
  );
});

test('a scheduled room states its time in its zone, and a place when it has one', () => {
  const e = passEmail({
    room: {
      name: 'Lagos Live',
      play: 'floor',
      size: 8,
      timing: { mode: 'at', at: Date.UTC(2026, 9, 10, 18, 30) },
      place: { venue: 'The Hall', city: 'Lagos' },
    },
    pass: { name: 'Tunde' },
    link: 'https://app.example/pass/x',
  });
  expect(e.text).toMatch(/Doors: 18:30 UTC · Saturday, 10 October 2026/);
  expect(e.text).toMatch(/Where: The Hall, Lagos/);
  expect(e.text).toMatch(/Format: Open Floor · 8 traders/);
  const z = passEmail({
    room: {
      name: 'Lagos Live',
      play: 'paper',
      size: 4,
      tz: 'Africa/Lagos',
      drum: { preshowMin: 5, roundMin: 30, breakMin: 5 },
      timing: { mode: 'at', at: Date.UTC(2026, 9, 10, 17, 30) },
    },
    pass: { name: 'Tunde', seat: 'C-03' },
    link: 'https://app.example/pass/x',
  });
  expect(z.text, 'in the host’s time zone, labelled').toMatch(/Doors: 18:30 GMT\+1 · Saturday, 10 October 2026/);
  expect(z.text).toMatch(/First bell: 18:35 GMT\+1/);
  expect(z.text).toMatch(/Your seat: C-03/);
});

test('the sender: a plain address gets a display name; Resend’s test sender is the fallback', () => {
  expect(mailService({ RESEND_API_KEY: 'k', ED_MAIL_FROM: 'passes@earnduel.example' }).from).toBe(
    'EarnDuel <passes@earnduel.example>',
  );
  expect(mailService({ RESEND_API_KEY: 'k', ED_MAIL_FROM: 'Duel Desk <desk@example.com>' }).from).toBe(
    'Duel Desk <desk@example.com>',
  );
  expect(mailService({ RESEND_API_KEY: 'k' }).from).toBe('EarnDuel <onboarding@resend.dev>');
  const p = passEmail({
    room: { name: 'P', play: 'paper', size: 2, timing: { mode: 'now' } },
    pass: { name: 'Ada' },
    link: 'https://x.test/#a',
  });
  expect(p.text).toContain('Format: Paper · 2 traders');
  const v = passEmail({
    room: { name: 'P', play: 'canvas', size: 2, timing: { mode: 'now' } },
    pass: { name: 'Ada' },
    link: 'https://x.test/#a',
  });
  expect(v.text.includes('Format: Paper'), 'a venue room is never called Paper').toBe(false);
});
