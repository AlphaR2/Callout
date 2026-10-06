// R406 pass email tests: the room service emails a pass to an invitee whose contact is an email address, against a
// stand-in for Resend's API; the pass records what happened; a viewer never sees contacts or delivery.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { mailService, passEmail } from '../../server/lib/mail.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
const ENV = { ED_ALLOW_DEV_HOST: '1', ED_INVITE_ORIGIN: 'https://pass.example', RESEND_API_KEY: 're_test_key', ED_MAIL_FROM: 'EarnDuel <passes@example.com>' };
function fakeResend(status = 200) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) });
    assert.equal(url, 'https://api.resend.com/emails'); assert.equal(init.headers.authorization, 'Bearer re_test_key', 'the key goes in the header, never the body');
    return { ok: status < 400, status, json: async () => status < 400 ? { id: 'em_123' } : { name: 'validation_error', message: 'The to address is invalid' } }; };
  return { f, calls };
}
async function setup(mail, env = ENV) {
  const api = createApi(memoryStore(), { env, mail });
  const call = (m, p, b, t) => api({ method: m, path: p, body: b, headers: t ? { authorization: 'Bearer ' + t } : {} });
  const { room, hostToken } = (await call('POST', '/v1/rooms', { name: 'Friday Paper & Co', play: 'paper', size: 4 })).body;
  return { api, call, room, hostToken };
}

test('a pass with an email address is emailed; the pass says so; a viewer sees neither the contact nor the delivery', async () => {
  const rs = fakeResend(), { call, room, hostToken } = await setup(mailService(ENV, rs.f));
  assert.equal((await call('GET', '/v1/health')).body.mail, 'resend');
  const x = await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Maya "MC" O\'Chen', contact: 'maya@example.com' }, hostToken);
  assert.equal(x.status, 201); assert.equal(x.body.pass.mail.status, 'sent'); assert.equal(x.body.pass.mail.id, 'em_123');
  assert.equal(rs.calls.length, 1); const b = rs.calls[0].body;
  assert.deepEqual(b.to, ['maya@example.com']); assert.equal(b.from, 'EarnDuel <passes@example.com>');
  assert.match(b.subject, /^You're invited to Friday Paper & Co · EarnDuel$/);
  const full = 'https://pass.example' + x.body.link;
  assert.ok(b.html.includes(full.replace(/&/g, '&amp;')) && b.text.includes(full), 'the email carries the whole pass link on the public pass site (escaped in the HTML)');
  assert.ok(b.html.includes('Maya &quot;MC&quot; O&#39;Chen') && b.html.includes('Friday Paper &amp; Co'), 'names are escaped in the email (the service already refuses markup in names)');
  assert.ok(b.html.includes('Online') && b.html.includes('When the host goes live'), 'only the room’s facts: online, starts when the host goes live');
  assert.ok(b.html.includes('cid:edpass') && b.attachments && b.attachments[0].content_id === 'edpass' && b.attachments[0].filename === 'boarding-pass.png', 'R408: the boarding pass rides inline, under the details');
  assert.equal(Buffer.from(b.attachments[0].content, 'base64').subarray(1, 4).toString(), 'PNG', 'the pass is a PNG (email clients do not show SVG)');
  assert.ok(b.html.includes('C-02') && b.text.includes('Your seat: C-02'), 'R408: the seat is reserved when the pass is made, so the email says which');
  const host = (await call('GET', `/v1/rooms/${room.id}`, null, hostToken)).body.room.passes[0];
  assert.equal(host.mail.status, 'sent'); assert.equal(host.contact, 'maya@example.com');
  const view = (await call('GET', `/v1/rooms/${room.id}`)).body.room.passes[0];
  assert.equal(view.mail, undefined); assert.equal(view.contact, undefined); assert.equal(view.token, undefined);
  const ev = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(e => e.type);
  assert.ok(ev.includes('pass.mailed'), 'the ledger records the email');
});

test('a phone number is not emailed; a refused email is recorded with its reason; no provider says so plainly', async () => {
  const rs = fakeResend(422), { call, room, hostToken } = await setup(mailService(ENV, rs.f));
  const phone = await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Ben', contact: '+234 801 234 5678' }, hostToken);
  assert.equal(phone.body.pass.mail, undefined); assert.equal(rs.calls.length, 0, 'no email for a phone number');
  const bad = await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Ada', contact: 'ada@example.com' }, hostToken);
  assert.equal(bad.status, 201, 'the pass is made even when the email fails'); assert.equal(bad.body.pass.mail.status, 'failed'); assert.match(bad.body.pass.mail.why, /invalid/);
  const off = await setup(mailService({ ED_ALLOW_DEV_HOST: '1' }, rs.f), { ED_ALLOW_DEV_HOST: '1' });
  assert.equal((await off.call('GET', '/v1/health')).body.mail, 'off');
  const n = await off.api({ method: 'POST', path: `/v1/rooms/${off.room.id}/invites`, body: { name: 'Eli', contact: 'eli@example.com' }, headers: { authorization: 'Bearer ' + off.hostToken, host: 'console.example' } });
  assert.equal(n.body.pass.mail.status, 'not_configured');
  const nohost = await off.call('POST', `/v1/rooms/${off.room.id}/invites`, { name: 'Fay', contact: 'fay@example.com' }, off.hostToken);
  assert.equal(nohost.body.pass.mail.status, 'failed', 'no public address: no email with a broken link'); assert.match(nohost.body.pass.mail.why, /public address/);
});

test('the dev outbox keeps the email instead of sending it', async () => {
  const box = [], { api, room, hostToken } = await setup(mailService({ ED_ALLOW_DEV_HOST: '1' }, async () => { throw new Error('no network in the outbox mode'); }, box), { ED_ALLOW_DEV_HOST: '1' });
  const x = await api({ method: 'POST', path: `/v1/rooms/${room.id}/invites`, body: { name: 'Dara', contact: 'dara@example.com' }, headers: { authorization: 'Bearer ' + hostToken, host: 'localhost:4173' } });
  assert.ok(box[0] && box[0].text.includes('http://localhost:4173/#contest='), 'without a pass site, the link uses the address the console came to');
  assert.equal(x.body.pass.mail.status, 'outbox'); assert.equal(box.length, 1); assert.equal(box[0].to, 'dara@example.com'); assert.ok(box[0].html.includes('Open your pass'));
});

test('a scheduled room states its time in UTC, and a place when it has one', () => {
  const e = passEmail({ room: { name: 'Lagos Live', play: 'floor', size: 8, timing: { mode: 'at', at: Date.UTC(2026, 9, 10, 18, 30) }, place: { venue: 'The Hall', city: 'Lagos' } }, pass: { name: 'Tunde' }, link: 'https://pass.example/#x' });
  assert.match(e.text, /Doors: 18:30 UTC · Saturday, 10 October 2026/); assert.match(e.text, /Where: The Hall, Lagos/); assert.match(e.text, /Format: Open Floor · 8 traders/);
  const z = passEmail({ room: { name: 'Lagos Live', play: 'paper', size: 4, tz: 'Africa/Lagos', drum: { preshowMin: 5 }, timing: { mode: 'at', at: Date.UTC(2026, 9, 10, 17, 30) } }, pass: { name: 'Tunde', seat: 'C-03' }, link: 'https://pass.example/#x' });
  assert.match(z.text, /Doors: 18:30 GMT\+1 · Saturday, 10 October 2026/, 'R408: in the host’s time zone, labelled'); assert.match(z.text, /First bell: 18:35 GMT\+1/); assert.match(z.text, /Your seat: C-03/);
});

test('R419 · the sender: a plain address gets a display name; with none set, a public https address supplies passes@host; Resend’s test sender is the last resort', () => {
  assert.equal(mailService({ RESEND_API_KEY: 'k', ED_MAIL_FROM: 'passes@earnduel.superteam.ng' }).from, 'EarnDuel <passes@earnduel.superteam.ng>');
  assert.equal(mailService({ RESEND_API_KEY: 'k', ED_MAIL_FROM: 'Duel Desk <desk@example.com>' }).from, 'Duel Desk <desk@example.com>');
  assert.equal(mailService({ RESEND_API_KEY: 'k', ED_INVITE_ORIGIN: 'https://earnduel.superteam.ng' }).from, 'EarnDuel <passes@earnduel.superteam.ng>');
  assert.equal(mailService({ RESEND_API_KEY: 'k' }).from, 'EarnDuel <onboarding@resend.dev>');
  assert.equal(passEmail({ room: { name: 'P', play: 'paper', size: 2, timing: { mode: 'now' } }, pass: { name: 'Ada' }, link: 'https://x.test/#a' }).text.includes('Format: Paper · 2 traders'), true, 'a Paper room reads as Paper');
  assert.equal(passEmail({ room: { name: 'P', play: 'canvas', size: 2, drum: { venue: 'reference' }, timing: { mode: 'now' } }, pass: { name: 'Ada' }, link: 'https://x.test/#a' }).text.includes('Format: Paper'), false, 'R424: a venue room (the test venue included) is never called Paper');
});
