// The email that invites someone to the admin area: who invited them, and a button to set their passcode. The token rides in
// the link's #fragment, which a browser never sends to a server, so it stays out of every log on the way.
import type { Email } from './resend';

/* Raw colours only because email clients cannot read CSS variables: these are the --ed-* token values. */
const C = { i950: '#0B0C0E', i900: '#121316', i700: '#2A2D33', i300: '#A2A6B0', paper: '#F3F3EE', volt: '#D7F04A' };
const F_BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function adminInviteEmail(o: {
  link: string;
  by: string;
  role: 'super' | 'admin' | 'analyst';
  hours: number;
}): Omit<Email, 'to'> {
  const what =
    o.role === 'super'
      ? 'a super admin (you can also manage the other admins)'
      : o.role === 'analyst'
        ? 'an analyst (you can see everything and make cards, but not change anything)'
        : 'an admin';
  const subject = 'You are invited to the EarnDuel admin area';
  const lead = `${o.by} invited you to the EarnDuel admin area as ${what}. Set your passcode to finish.`;
  const after = `The link works once, for ${o.hours} hours. If you did not expect this, ignore this email: nothing happens.`;
  const text = [lead, '', 'Set your passcode: ' + o.link, '', after, '', 'EarnDuel'].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:${C.i950};padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:${C.i900};border:1px solid ${C.i700};border-radius:16px">
<tr><td style="padding:28px 28px 8px;font:600 13px ${F_BODY};letter-spacing:.08em;color:${C.i300}">EARNDUEL ADMIN</td></tr>
<tr><td style="padding:0 28px 18px;font:15px/1.5 ${F_BODY};color:${C.paper}">${esc(lead)}</td></tr>
<tr><td style="padding:0 28px 20px"><a href="${esc(o.link)}" style="display:inline-block;background:${C.volt};color:${C.i950};font:600 15px ${F_BODY};text-decoration:none;padding:12px 22px;border-radius:10px">Set your passcode</a></td></tr>
<tr><td style="padding:0 28px 28px;font:13px/1.5 ${F_BODY};color:${C.i300}">${esc(after)}</td></tr>
</table></body></html>`;
  return { subject, html, text };
}
