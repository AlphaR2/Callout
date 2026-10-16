// The sign-in email: a 6-digit code, and a button that signs in with the same code (the code rides in the link's #fragment,
// which a browser never sends to a server, so it stays out of every log on the way). Also the email that confirms a new
// address. Plain facts only: the code, how long it lasts, and that ignoring it is safe.
import type { Email } from './resend';

/* Raw colours only because email clients cannot read CSS variables: these are the --ed-* token values. */
const C = { i950: '#0B0C0E', i900: '#121316', i700: '#2A2D33', i300: '#A2A6B0', paper: '#F3F3EE', volt: '#D7F04A' };
const F_BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif",
  F_MONO = 'ui-monospace,Menlo,Consolas,monospace';
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function signInEmail(o: {
  code: string;
  /** the page that finishes signing in (APP_ORIGIN/signin/link); omitted for a change of address, which is typed */
  link: string | null;
  minutes: number;
  kind: 'sign-in' | 'change-email';
}): Omit<Email, 'to'> {
  const change = o.kind === 'change-email';
  const subject = change ? `${o.code} confirms your new EarnDuel email` : `${o.code} is your EarnDuel sign-in code`;
  const lead = change
    ? 'Type this code in EarnDuel to make this your account’s email address.'
    : 'Type this code on the sign-in page, or use the button on this device.';
  const ignore = change
    ? 'If you did not ask for this, ignore this email: nothing changes.'
    : 'If you did not ask to sign in, ignore this email: nobody can sign in without this code.';
  const text = [
    lead,
    '',
    o.code,
    '',
    ...(o.link ? ['Or open this link to sign in: ' + o.link, ''] : []),
    `The code works once, for ${o.minutes} minutes.`,
    ignore,
    '',
    'EarnDuel · paper money, live contests',
  ].join('\n');
  const button = o.link
    ? `<tr><td style="padding:8px 0 20px"><a href="${esc(o.link)}" style="display:inline-block;background:${C.volt};color:${C.i950};font:600 15px ${F_BODY};text-decoration:none;padding:12px 22px;border-radius:10px">Sign in to EarnDuel</a></td></tr>`
    : '';
  const html = `<!doctype html><html><body style="margin:0;background:${C.i950};padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:${C.i900};border:1px solid ${C.i700};border-radius:16px">
<tr><td style="padding:28px 28px 8px;font:600 13px ${F_BODY};letter-spacing:.08em;color:${C.i300}">EARNDUEL</td></tr>
<tr><td style="padding:0 28px 18px;font:15px/1.5 ${F_BODY};color:${C.paper}">${esc(lead)}</td></tr>
<tr><td style="padding:0 28px 18px"><div style="font:700 34px ${F_MONO};letter-spacing:.3em;color:${C.paper}">${esc(o.code)}</div></td></tr>
<tr><td style="padding:0 28px"><table role="presentation" cellpadding="0" cellspacing="0">${button}</table></td></tr>
<tr><td style="padding:0 28px 28px;font:13px/1.5 ${F_BODY};color:${C.i300}">The code works once, for ${o.minutes} minutes.<br>${esc(ignore)}</td></tr>
</table></body></html>`;
  return { subject, html, text };
}
