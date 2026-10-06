// @ts-check
// R406 (teammate line) · The pass goes by email. When a host sends a pass with an email address as its contact, the room
// service emails the invitee their pass link (Resend's HTTP API: POST https://api.resend.com/emails). The key and the
// sender come from the environment only (RESEND_API_KEY, ED_MAIL_FROM); the browser never sees them.
// Three modes, said plainly on every pass: "resend" (sends), "outbox" (the local dev server keeps the email on a page,
// /__outbox, so the flow can be tested with no account) and "off" (no provider: the pass says email is not set up).
// Until a sending domain is verified in Resend, its test sender (onboarding@resend.dev) delivers only to the address
// that owns the Resend account.
const API = 'https://api.resend.com/emails';
export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** @param {Record<string, string|undefined>} env @param {typeof fetch} fetchImpl @param {any[]|null} outbox */
export function mailService(env = process.env, fetchImpl = globalThis.fetch, outbox = null) {
  const key = env.RESEND_API_KEY, from = env.ED_MAIL_FROM || 'EarnDuel <onboarding@resend.dev>';
  const mode = key ? 'resend' : outbox ? 'outbox' : 'off';
  /** @param {{ to: string, subject: string, html: string, text: string }} m */
  async function send(m) {
    if (!EMAIL_RE.test(m.to)) return { status: 'failed', why: 'not an email address' };
    if (mode === 'off') return { status: 'not_configured', why: 'email is not set up on this server' };
    if (mode === 'outbox' && outbox) { const id = 'outbox_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); outbox.unshift({ id, at: Date.now(), from, ...m }); if (outbox.length > 50) outbox.length = 50; return { status: 'outbox', id }; }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetchImpl(API, { method: 'POST', signal: ctl.signal, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }) });
      let j = {}; try { j = await r.json(); } catch {}
      if (!r.ok) return { status: 'failed', why: String((j && (j.message || j.name)) || ('the email service answered ' + r.status)).slice(0, 160) };
      return { status: 'sent', id: j.id || null };
    } catch (e) { return { status: 'failed', why: e && e.name === 'AbortError' ? 'the email service did not answer in time' : 'the email service could not be reached' }; }
    finally { clearTimeout(t); }
  }
  return { mode, ready: mode !== 'off', from, send };
}

const FMT = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
/** the pass email: only facts the room gives (standing rule 6); a time is written in UTC so it is never wrong elsewhere */
export function passEmail({ room, pass, link }) {
  const when = room.timing && room.timing.mode === 'at' && room.timing.at ? new Date(room.timing.at).toUTCString().replace(/:\d\d GMT$/, ' UTC') : 'When the host opens the doors';
  const where = room.place && (room.place.venue || room.place.city) ? [room.place.venue, room.place.city].filter(Boolean).join(', ') : 'Online';
  const fmt = (FMT[room.play] || 'Live trading contest') + ' · ' + (room.size === 1 ? 'solo' : room.size + ' traders');
  const subject = `You're invited to ${room.name} · EarnDuel`;
  const text = [`${pass.name}, you're invited to ${room.name}.`, '', `Format: ${fmt}`, `When: ${when}`, `Where: ${where}`, '', `Open your pass: ${link}`, '', 'The link is yours alone; keep it to yourself.', '— EarnDuel'].join('\n');
  const row = (k, v) => `<tr><td style="padding:6px 0;color:#A2A6B0;font:600 11px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;width:90px">${esc(k)}</td><td style="padding:6px 0;color:#F3F3EE;font:500 15px/1.4 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">${esc(v)}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;background:#0B0C0E;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#121316;border:1px solid #2A2D33;border-radius:14px">
<tr><td style="padding:24px 24px 8px;color:#4FD6C8;font:700 12px/1 ui-monospace,Menlo,monospace;letter-spacing:.14em">EARNDUEL · BOARDING PASS</td></tr>
<tr><td style="padding:4px 24px 12px;color:#F3F3EE;font:700 26px/1.2 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">You're in, ${esc(pass.name)}.</td></tr>
<tr><td style="padding:0 24px 16px;color:#A2A6B0;font:400 15px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">You're invited to <b style="color:#F3F3EE">${esc(room.name)}</b>. Your seat is waiting.</td></tr>
<tr><td style="padding:0 24px 8px"><table role="presentation" cellpadding="0" cellspacing="0">${row('Format', fmt)}${row('When', when)}${row('Where', where)}</table></td></tr>
<tr><td style="padding:16px 24px 8px"><a href="${esc(link)}" style="display:inline-block;background:#D7F04A;color:#0B0C0E;text-decoration:none;font:700 16px/1 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;padding:14px 22px;border-radius:12px">Open your pass</a></td></tr>
<tr><td style="padding:8px 24px 24px;color:#5C606B;font:400 12px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">The link is yours alone; keep it to yourself. If the button does not work, paste this into your browser:<br><span style="color:#A2A6B0;word-break:break-all">${esc(link)}</span></td></tr>
</table></body></html>`;
  return { subject, html, text };
}
