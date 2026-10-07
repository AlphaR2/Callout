// The pass email: the details first, then the boarding pass itself as an inline image. Only facts the room gives;
// times are the room's, in the host's time zone and labelled with it. Ported from server/lib/mail.js (tag v7-final).
import { passFacts, type PassHolder, type PassRoom } from './passfacts';
import type { Email } from '../integrations/resend';

const FMT: Record<string, string> = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
/* Raw colours only because email clients cannot read CSS variables: these are the --ed-* token values. */
const C = {
  i950: '#0B0C0E',
  i900: '#121316',
  i700: '#2A2D33',
  i500: '#5C606B',
  i300: '#A2A6B0',
  paper: '#F3F3EE',
  signal: '#4FD6C8',
  volt: '#D7F04A',
  signalDeep: '#1A2E2C',
};
const F_BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif",
  F_MONO = 'ui-monospace,Menlo,Consolas,monospace';
const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function passEmail({
  room,
  pass,
  link,
  png = null,
}: {
  room: PassRoom;
  pass: PassHolder;
  link: string;
  png?: Buffer | null;
}): Omit<Email, 'to'> {
  const f = passFacts(room, pass);
  const fmt = (FMT[room.play] ?? 'Live trading contest') + ' · ' + (room.size === 1 ? 'solo' : room.size + ' traders');
  const doors = f.scheduled ? f.doors + ' ' + f.zone + ' · ' + f.dateWords : 'When the host goes live';
  const bell = f.scheduled
    ? f.bell + ' ' + f.zone
    : f.preMin
      ? f.preMin + ' min after the doors open'
      : 'When the doors open';
  const where = f.online ? 'Online · from the link in this email' : f.where.replace(' · ', ', ');
  const subject = `You're invited to ${room.name} · EarnDuel`;
  const steps = f.online
    ? [
        'Open your pass and take your seat.',
        'Check your camera and mic, then press I’m ready. The host lets you in.',
        'Keep the tab open. The show starts at the first bell.',
      ]
    : [
        'Open your pass and take your seat.',
        'Press I’m ready. The host lets you in.',
        'Bring this pass to ' + f.where.replace(' · ', ', ') + '. The show starts at the first bell.',
      ];
  const text = [
    `${f.first}, you're invited to ${room.name}.`,
    '',
    `Format: ${fmt}`,
    ...(f.seat ? [`Your seat: ${f.seat}`] : []),
    `Doors: ${doors}`,
    `First bell: ${bell}`,
    `Where: ${where}`,
    '',
    `Open your pass: ${link}`,
    '',
    ...steps.map((x, i) => `${i + 1}. ${x}`),
    '',
    'The link is yours alone; keep it to yourself.',
    '— EarnDuel',
  ].join('\n');
  const row = (k: string, v: string, hi = false) =>
    `<tr><td style="padding:9px 0;border-top:1px solid ${C.i700};color:${C.i500};font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase;width:112px;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;border-top:1px solid ${C.i700};color:${hi ? C.signal : C.paper};font:500 15px/1.4 ${hi ? F_MONO : F_BODY}">${esc(v)}</td></tr>`;
  const alt = `Boarding pass · ${pass.name}${f.seat ? ' · seat ' + f.seat : ''} · ${room.name}`;
  const html = `<!doctype html><html><head><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head><body style="margin:0;background:${C.i950};padding:24px 12px">
<div style="display:none;max-height:0;overflow:hidden">${esc(f.seat ? 'Seat ' + f.seat + ' is reserved for you · ' : '')}${esc(room.name)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:${C.i900};border:1px solid ${C.i700};border-radius:16px;overflow:hidden">
<tr><td style="padding:20px 24px;background:${C.i950};border-bottom:4px solid ${C.signal}"><span style="color:${C.paper};font:700 18px/1 ${F_BODY};letter-spacing:.02em">EARNDUEL</span><span style="float:right;color:${C.i300};font:500 11px/18px ${F_MONO};letter-spacing:.08em;text-transform:uppercase">Boarding pass</span></td></tr>
<tr><td style="padding:28px 24px 4px;color:${C.signal};font:500 12px/1.4 ${F_MONO};letter-spacing:.1em;text-transform:uppercase">Seat reserved${f.seat ? ' · ' + esc(f.seat) : ''}</td></tr>
<tr><td style="padding:4px 24px 10px;color:${C.paper};font:700 30px/1.15 ${F_BODY};letter-spacing:-.01em">You’re invited, ${esc(f.first)}.</td></tr>
<tr><td style="padding:0 24px 18px;color:${C.i300};font:400 16px/1.5 ${F_BODY}">You have a seat at <b style="color:${C.paper}">${esc(room.name)}</b>, a live trading contest. Your pass below is yours alone.</td></tr>
<tr><td style="padding:0 24px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row('Contest', room.name)}${row('Format', fmt)}${f.seat ? row('Your seat', f.seat, true) : ''}${row('Doors', doors)}${row('First bell', bell)}${row('Where', where)}</table></td></tr>
<tr><td style="padding:18px 24px 8px"><a href="${esc(link)}" style="display:block;text-align:center;background:${C.volt};color:${C.i950};text-decoration:none;font:700 17px/1 ${F_BODY};padding:17px 22px;border-radius:12px">Open your pass</a></td></tr>
${
  png
    ? `<tr><td style="padding:22px 24px 6px;color:${C.i500};font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase">Your boarding pass</td></tr>
<tr><td style="padding:4px 16px 8px"><a href="${esc(link)}" style="text-decoration:none"><img src="cid:edpass" width="568" alt="${esc(alt)}" style="display:block;width:100%;max-width:568px;height:auto;border:0;border-radius:10px"></a></td></tr>`
    : ''
}
<tr><td style="padding:18px 24px 6px;color:${C.volt};font:500 11px/1.4 ${F_MONO};letter-spacing:.08em;text-transform:uppercase">What happens next</td></tr>
<tr><td style="padding:0 24px 18px">${steps.map((x, i) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0"><tr><td style="width:28px;height:28px;border-radius:14px;background:${C.signalDeep};color:${C.signal};font:700 13px/28px ${F_MONO};text-align:center;vertical-align:top">${i + 1}</td><td style="padding:4px 0 0 12px;color:${C.paper};font:400 15px/1.45 ${F_BODY}">${esc(x)}</td></tr></table>`).join('')}</td></tr>
<tr><td style="padding:16px 24px 22px;background:${C.i950};color:${C.i500};font:400 12px/1.5 ${F_BODY}">You’re getting this because the host of ${esc(room.name)} invited you. The link is yours alone; keep it to yourself. If the button does not work, paste this into your browser:<br><span style="color:${C.i300};word-break:break-all">${esc(link)}</span></td></tr>
</table></body></html>`;
  const attachments = png
    ? [{ filename: 'boarding-pass.png', content: png.toString('base64'), content_id: 'edpass' }]
    : [];
  return { subject, html, text, attachments };
}
