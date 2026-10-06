// @ts-check
// R406 (teammate line) · The pass goes by email. When a host sends a pass with an email address as its contact, the room
// service emails the invitee their pass link (Resend's HTTP API: POST https://api.resend.com/emails). The key and the
// sender come from the environment only (RESEND_API_KEY, ED_MAIL_FROM); the browser never sees them.
// Three modes, said plainly on every pass: "resend" (sends), "outbox" (the local dev server keeps the email on a page,
// /__outbox, so the flow can be tested with no account) and "off" (no provider: the pass says email is not set up).
// Until a sending domain is verified in Resend, its test sender (onboarding@resend.dev) delivers only to the address
// that owns the Resend account.
import { passFacts } from './passcard.js';
const API = 'https://api.resend.com/emails';
export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** @param {Record<string, string|undefined>} env @param {typeof fetch} fetchImpl @param {any[]|null} outbox */
export function mailService(env = process.env, fetchImpl = globalThis.fetch, outbox = null) {
  /* R419 · the sender. ED_MAIL_FROM may be a plain address (passes@earnduel.superteam.ng): the display name is added. With none set but a public
     address known (ED_INVITE_ORIGIN, an https host), mail goes from passes@ that host, because Resend's test sender delivers only to the account owner. */
  const org = /^https:\/\/([a-z0-9.-]+)$/i.exec(env.ED_INVITE_ORIGIN || ''), raw = (env.ED_MAIL_FROM || '').trim(), key = env.RESEND_API_KEY;
  const from = raw ? (raw.includes('<') ? raw : 'EarnDuel <' + raw + '>') : org ? 'EarnDuel <passes@' + org[1] + '>' : 'EarnDuel <onboarding@resend.dev>';
  const mode = key ? 'resend' : outbox ? 'outbox' : 'off';
  /** @param {{ to: string, subject: string, html: string, text: string, attachments?: Array<{ filename: string, content: string, content_id?: string }> }} m */
  async function send(m) {
    if (!EMAIL_RE.test(m.to)) return { status: 'failed', why: 'not an email address' };
    if (mode === 'off') return { status: 'not_configured', why: 'email is not set up on this server' };
    if (mode === 'outbox' && outbox) { const id = 'outbox_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); outbox.unshift({ id, at: Date.now(), from, ...m }); if (outbox.length > 50) outbox.length = 50; return { status: 'outbox', id }; }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetchImpl(API, { method: 'POST', signal: ctl.signal, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(m.attachments && m.attachments.length ? { attachments: m.attachments } : {}) }) }); /* R408: the pass image rides inline (content_id) */
      let j = {}; try { j = await r.json(); } catch {}
      /* R419 · Resend's test sender delivers only to the account owner: say which setting fixes it, not Resend's raw text */
      if (!r.ok && /resend\.dev>$/.test(from) && /own email address|verify a domain/i.test(String(j && j.message))) return { status: 'failed', why: 'the sender is Resend\u2019s test address: set ED_MAIL_FROM to an address on your verified domain (e.g. passes@yourdomain)' };
      if (!r.ok) return { status: 'failed', why: String((j && (j.message || j.name)) || ('the email service answered ' + r.status)).slice(0, 160) };
      return { status: 'sent', id: j.id || null };
    } catch (e) { return { status: 'failed', why: e && e.name === 'AbortError' ? 'the email service did not answer in time' : 'the email service could not be reached' }; }
    finally { clearTimeout(t); }
  }
  return { mode, ready: mode !== 'off', from, send };
}

const FMT = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
const formatOf = room => room.play === 'canvas' && room.drum && room.drum.venue === 'reference' ? 'Paper' : (FMT[room.play] || 'Live trading contest'); /* R419: Paper on a player's own device is EarnDuel Paper */
const F_BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", F_MONO = 'ui-monospace,Menlo,Consolas,monospace';
/** R408 · the pass email: the details first, then the boarding pass itself (the console's artwork, as an inline image).
 *  Only facts the room gives (standing rule 6). Times are the room's, in the host's time zone and labelled with it. */
export function passEmail({ room, pass, link, png = null }) {
  const f = passFacts(room, pass), fmt = formatOf(room) + ' · ' + (room.size === 1 ? 'solo' : room.size + ' traders');
  const doors = f.scheduled ? f.doors + ' ' + f.zone + ' · ' + f.dateWords : 'When the host goes live';
  const bell = f.scheduled ? f.bell + ' ' + f.zone : (f.preMin ? f.preMin + ' min after the doors open' : 'When the doors open');
  const where = f.online ? 'Online · from the link in this email' : f.where.replace(' · ', ', ');
  const subject = `You're invited to ${room.name} · EarnDuel`;
  const steps = f.online ? ['Open your pass and take your seat.', 'Check your camera and mic, then press I’m ready. The host lets you in.', 'Keep the tab open. The show starts at the first bell.']
    : ['Open your pass and take your seat.', 'Press I’m ready. The host lets you in.', 'Bring this pass to ' + f.where.replace(' · ', ', ') + '. The show starts at the first bell.'];
  const text = [`${f.first}, you're invited to ${room.name}.`, '', `Format: ${fmt}`, ...(f.seat ? [`Your seat: ${f.seat}`] : []), `Doors: ${doors}`, `First bell: ${bell}`, `Where: ${where}`, '',
    `Open your pass: ${link}`, '', ...steps.map((x, i) => `${i + 1}. ${x}`), '', 'The link is yours alone; keep it to yourself.', '— EarnDuel'].join('\n');
  const row = (k, v, hi) => `<tr><td style="padding:9px 0;border-top:1px solid #2A2D33;color:#5C606B;font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase;width:112px;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;border-top:1px solid #2A2D33;color:${hi ? '#4FD6C8' : '#F3F3EE'};font:500 15px/1.4 ${hi ? F_MONO : F_BODY}">${esc(v)}</td></tr>`;
  const alt = `Boarding pass · ${pass.name}${f.seat ? ' · seat ' + f.seat : ''} · ${room.name}`;
  const html = `<!doctype html><html><head><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head><body style="margin:0;background:#0B0C0E;padding:24px 12px">
<div style="display:none;max-height:0;overflow:hidden">${esc(f.seat ? 'Seat ' + f.seat + ' is reserved for you · ' : '')}${esc(room.name)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#121316;border:1px solid #2A2D33;border-radius:16px;overflow:hidden">
<tr><td style="padding:20px 24px;background:#0B0C0E;border-bottom:4px solid #4FD6C8"><span style="color:#F3F3EE;font:700 18px/1 ${F_BODY};letter-spacing:.02em">EARNDUEL</span><span style="float:right;color:#A2A6B0;font:500 11px/18px ${F_MONO};letter-spacing:.08em;text-transform:uppercase">Boarding pass</span></td></tr>
<tr><td style="padding:28px 24px 4px;color:#4FD6C8;font:500 12px/1.4 ${F_MONO};letter-spacing:.1em;text-transform:uppercase">Seat reserved${f.seat ? ' · ' + esc(f.seat) : ''}</td></tr>
<tr><td style="padding:4px 24px 10px;color:#F3F3EE;font:700 30px/1.15 ${F_BODY};letter-spacing:-.01em">You’re invited, ${esc(f.first)}.</td></tr>
<tr><td style="padding:0 24px 18px;color:#A2A6B0;font:400 16px/1.5 ${F_BODY}">You have a seat at <b style="color:#F3F3EE">${esc(room.name)}</b>, a live trading contest. Your pass below is yours alone.</td></tr>
<tr><td style="padding:0 24px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row('Contest', room.name)}${row('Format', fmt)}${f.seat ? row('Your seat', f.seat, true) : ''}${row('Doors', doors)}${row('First bell', bell)}${row('Where', where)}</table></td></tr>
<tr><td style="padding:18px 24px 8px"><a href="${esc(link)}" style="display:block;text-align:center;background:#D7F04A;color:#0B0C0E;text-decoration:none;font:700 17px/1 ${F_BODY};padding:17px 22px;border-radius:12px">Open your pass</a></td></tr>
${png ? `<tr><td style="padding:22px 24px 6px;color:#5C606B;font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase">Your boarding pass</td></tr>
<tr><td style="padding:4px 16px 8px"><a href="${esc(link)}" style="text-decoration:none"><img src="cid:edpass" width="568" alt="${esc(alt)}" style="display:block;width:100%;max-width:568px;height:auto;border:0;border-radius:10px"></a></td></tr>` : ''}
<tr><td style="padding:18px 24px 6px;color:#D7F04A;font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase">What happens next</td></tr>
<tr><td style="padding:0 24px 18px">${steps.map((x, i) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0"><tr><td style="width:28px;height:28px;border-radius:14px;background:#1A2E2C;color:#4FD6C8;font:700 13px/28px ${F_MONO};text-align:center;vertical-align:top">${i + 1}</td><td style="padding:4px 0 0 12px;color:#F3F3EE;font:400 15px/1.45 ${F_BODY}">${esc(x)}</td></tr></table>`).join('')}</td></tr>
<tr><td style="padding:16px 24px 22px;background:#0B0C0E;color:#5C606B;font:400 12px/1.5 ${F_BODY}">You’re getting this because the host of ${esc(room.name)} invited you. The link is yours alone; keep it to yourself. If the button does not work, paste this into your browser:<br><span style="color:#A2A6B0;word-break:break-all">${esc(link)}</span></td></tr>
</table></body></html>`;
  const attachments = png ? [{ filename: 'boarding-pass.png', content: Buffer.from(png).toString('base64'), content_id: 'edpass' }] : [];
  return { subject, html, text, attachments };
}
