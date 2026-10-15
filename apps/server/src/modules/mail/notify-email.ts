// The email for something that happened to a person (a callout, a reminder, a result): the headline, a line or two, one
// button to the page. The words are the notification's own, written when it happened; nothing is added here.
import type { Email } from './resend';

const C = { i950: '#0B0C0E', i900: '#121316', i700: '#2A2D33', i300: '#A2A6B0', paper: '#F3F3EE', volt: '#D7F04A' };
const F = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function notifyEmail(o: { title: string; body: string; link: string; settings: string }): Omit<Email, 'to'> {
  const text = [
    o.title,
    ...(o.body ? ['', o.body] : []),
    '',
    'Open it: ' + o.link,
    '',
    'You get this because of your email settings: ' + o.settings,
    'EarnDuel · paper money, live contests',
  ].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:${C.i950};padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:${C.i900};border:1px solid ${C.i700};border-radius:16px">
<tr><td style="padding:28px 28px 8px;font:600 13px ${F};letter-spacing:.08em;color:${C.i300}">EARNDUEL</td></tr>
<tr><td style="padding:0 28px 8px;font:700 20px/1.3 ${F};color:${C.paper}">${esc(o.title)}</td></tr>
${o.body ? `<tr><td style="padding:0 28px 18px;font:15px/1.5 ${F};color:${C.i300}">${esc(o.body)}</td></tr>` : ''}
<tr><td style="padding:8px 28px 20px"><a href="${esc(o.link)}" style="display:inline-block;background:${C.volt};color:${C.i950};font:600 15px ${F};text-decoration:none;padding:12px 22px;border-radius:10px">Open it</a></td></tr>
<tr><td style="padding:0 28px 28px;font:13px/1.5 ${F};color:${C.i300}">You get this because of your email settings: <a href="${esc(o.settings)}" style="color:${C.i300}">change them</a>.</td></tr>
</table></body></html>`;
  return { subject: o.title, html, text };
}
