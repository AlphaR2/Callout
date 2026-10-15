// A callout as an image to share: the challenge before it is played, the result after. Drawn with the pass's kit (the
// brand's fonts and colours, resvg to PNG). Only what the callout page shows: handles, the format, the time, the result.
import { Resvg } from '@resvg/resvg-js';
import { CARD, type CalloutView, type CardSize } from '@earnduel/contract';
import { DEFS, FONTS, T, clip, rect, tx, use } from '../mail/passcard';

const money = (n: number) =>
  '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';

/** the headline and the lines under it: facts from the callout only */
export function calloutLines(c: CalloutView, margin: number | null): { head: string; lines: string[] } {
  const chal = c.players.find((p) => p.challenger)!;
  const others = c.players.filter((p) => !p.challenger);
  const names = others.map((p) => '@' + p.handle);
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : (names[0] ?? '');
  const format = `${c.roundMin} min · Paper money`;
  if (c.state === 'done') {
    const win = c.players.find((p) => p.handle === c.result?.winner);
    if (win)
      return {
        head: `@${win.handle} beat ${
          c.players
            .filter((p) => p.handle !== win.handle && p.state === 'played')
            .map((p) => '@' + p.handle)
            .join(', ') || 'the field'
        }`,
        lines: [margin != null ? `by ${money(margin)}` : 'a paper-money duel', format],
      };
    return { head: `@${chal.handle} vs ${list}`, lines: ['No winner', format] };
  }
  const time = c.startAt
    ? when(c.startAt)
    : c.slots.length === 1
      ? when(c.slots[0]!)
      : c.when === 'now'
        ? 'Right now'
        : `${c.slots.length} times offered`;
  return { head: `@${chal.handle} called out ${list}`, lines: [time, format, ...(c.trash ? [`“${c.trash}”`] : [])] };
}

export function calloutCardSVG(c: CalloutView, size: CardSize, host: string, margin: number | null): string {
  const { w, h } = CARD[size];
  const wide = size === 'wide';
  const { head, lines } = calloutLines(c, margin);
  const done = c.state === 'done';
  let b = rect(0, 0, w, h, 0, T.i950) + rect(24, 24, w - 48, h - 48, 28, T.i900);
  b += `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" rx="28" fill="none" stroke="${T.i700}" stroke-width="2"/>`;
  b += rect(24, wide ? 70 : 150, 14, wide ? 490 : 360, 7, 'url(#holoD)');
  b += use(wide ? 1020 : 780, wide ? 56 : 90, wide ? 120 : 200, 0.07);
  b +=
    use(wide ? 72 : 96, wide ? 56 : 96, wide ? 44 : 64) +
    tx(wide ? 128 : 178, wide ? 62 : 108, 'EarnDuel', 'HEAD', wide ? 28 : 40, T.paper);
  b += tx(
    wide ? 72 : 96,
    wide ? 170 : 420,
    done ? 'Result' : c.state === 'live' ? 'On air' : 'Callout',
    'LABEL',
    wide ? 20 : 30,
    T.signal,
  );
  /* the headline over one or two lines */
  const words = head.split(' ');
  const per = wide ? 26 : 20;
  const rows: string[] = [];
  let cur = '';
  for (const wd of words) {
    if ((cur + ' ' + wd).trim().length > per && cur) {
      rows.push(cur);
      cur = wd;
    } else cur = (cur + ' ' + wd).trim();
  }
  if (cur) rows.push(cur);
  const fs = wide ? 58 : 84;
  rows
    .slice(0, 3)
    .forEach(
      (r, i) => (b += tx(wide ? 72 : 96, (wide ? 215 : 480) + i * fs * 1.15, clip(r, per + 4), 'HEAD', fs, T.paper)),
    );
  const y0 = (wide ? 215 : 480) + Math.min(rows.length, 3) * fs * 1.15 + (wide ? 30 : 60);
  lines.forEach(
    (l, i) =>
      (b += tx(
        wide ? 72 : 96,
        y0 + i * (wide ? 44 : 70),
        clip(l, wide ? 54 : 34),
        'NAME',
        wide ? 30 : 46,
        i === 0 ? T.volt : T.i300,
      )),
  );
  b += tx(wide ? 72 : 96, wide ? 566 : 1740, `${host}/x/${c.id}`, 'VALUE', wide ? 22 : 36, T.signal);
  b += tx(
    wide ? w - 72 : w / 2,
    wide ? 568 : 1810,
    'Paper money',
    'LABEL',
    wide ? 16 : 24,
    T.i500,
    wide ? 'end' : 'middle',
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    DEFS() +
    b +
    '</svg>'
  );
}

export function calloutCardPNG(c: CalloutView, size: CardSize, host: string, margin: number | null): Buffer {
  const r = new Resvg(calloutCardSVG(c, size, host, margin), {
    fitTo: { mode: 'width', value: CARD[size].w },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: T.i950,
  });
  return r.render().asPng();
}

/** the callout as a calendar event (RFC 5545), UTC */
export function calloutICS(c: CalloutView, origin: string): string {
  const start = c.startAt ?? c.slots[0];
  if (start == null) return '';
  const stamp = (ms: number) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  const { head } = calloutLines(c, null);
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EarnDuel//Callouts//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${c.id}@earnduel`,
    `DTSTAMP:${stamp(c.createdAt)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + (c.roundMin + 10) * 60_000)}`,
    `SUMMARY:${esc(head)}`,
    `DESCRIPTION:${esc(`${c.roundMin} minutes, paper money. ${origin}/x/${c.id}`)}`,
    `URL:${origin}/x/${c.id}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
