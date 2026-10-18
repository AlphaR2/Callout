// A callout as an image to share: the challenge before it is played, the result after. Drawn with the pass's kit (the
// brand's fonts and colours, resvg to PNG). Only what the callout page shows: handles, the format, the time, the result.
import { Resvg } from '@resvg/resvg-js';
import { CARD, type CalloutView } from '@earnduel/contract';
import { DEFS, FONTS, T, barcode, clip, hexA, qr, rect, tx, use } from '../mail/passcard';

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
  const time = c.startAt ? when(c.startAt) : 'Right now';
  return { head: `@${chal.handle} called out ${list}`, lines: [time, format] };
}

const STATE: Record<CalloutView['state'], { pill: string; tone: 'signal' | 'volt' | 'quiet' }> = {
  open: { pill: 'CALLED OUT', tone: 'signal' },
  accepted: { pill: 'ACCEPTED', tone: 'signal' },
  live: { pill: 'ON AIR', tone: 'volt' },
  done: { pill: 'RESULT', tone: 'volt' },
  declined: { pill: 'DECLINED', tone: 'quiet' },
  cancelled: { pill: 'CANCELLED', tone: 'quiet' },
  expired: { pill: 'EXPIRED', tone: 'quiet' },
};

/** "17 Oct · 19:00 UTC": the facts row's time */
const short = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) +
  ' · ' +
  new Date(ms).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }) +
  ' UTC';

/** a handle at the largest size (up to `max`) that fits `width` in the display face */
const fit = (text: string, width: number, max: number) =>
  Math.max(26, Math.min(max, Math.floor(width / (text.length * 0.92))));

/**
 * The duel pass: the callout as a ticket, in the boarding pass's own artwork (the notched ticket, the holo strip, the
 * mark, the stub with a QR of the callout's page). Before the show it says who called out whom, the format and when;
 * after it, who beat whom and by how much. 1200×630: the share card and the picture a shared link shows (X, WhatsApp,
 * Telegram). Only what the callout page shows.
 */
export function calloutCardSVG(c: CalloutView, host: string, margin: number | null): string {
  const { w, h } = CARD;
  const link = `${host}/x/${c.id}`;
  const st = STATE[c.state];
  const tone = st.tone === 'volt' ? T.volt : st.tone === 'signal' ? T.signal : T.i500;
  const chal = c.players.find((p) => p.challenger)!;
  const others = c.players.filter((p) => !p.challenger);
  const won = c.state === 'done' && c.result?.winner ? c.players.find((p) => p.handle === c.result!.winner) : null;
  const beaten = won ? c.players.filter((p) => p.handle !== won.handle) : [];
  /* left and right of the ticket: the challenger and the called out; after the show, the winner and the others */
  const left = won ?? chal;
  const right = won ? beaten : others;
  const leftH = '@' + left.handle;
  const rightH = right.length ? right.map((p) => '@' + p.handle).join(', ') : '—';
  const code = c.id.replace(/^co_/, '').slice(-6).toUpperCase();
  const whenCell = c.startAt ? short(c.startAt) : c.state === 'open' ? 'On accept' : 'Now';

  /* the ticket: 1152×550, the stub from x 864, notched top and bottom like the boarding pass */
  const x0 = 24,
    y0 = 40,
    x1 = w - 24,
    y1 = h - 40,
    sx = 864,
    nr = 26,
    r = 32;
  const notch = `M${x0 + r} ${y0} H${sx - nr} A${nr} ${nr} 0 0 0 ${sx + nr} ${y0} H${x1 - r} A${r} ${r} 0 0 1 ${x1} ${y0 + r} V${y1 - r} A${r} ${r} 0 0 1 ${x1 - r} ${y1} H${sx + nr} A${nr} ${nr} 0 0 0 ${sx - nr} ${y1} H${x0 + r} A${r} ${r} 0 0 1 ${x0} ${y1 - r} V${y0 + r} A${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
  let b =
    rect(0, 0, w, h, 0, T.i950) +
    `<path d="${notch}" fill="${T.i900}" stroke="${T.i700}" stroke-width="2"/><clipPath id="stub"><rect x="${sx}" y="0" width="${w - sx}" height="${h}"/></clipPath><path d="${notch}" fill="${hexA(tone, 0.08)}" clip-path="url(#stub)"/>` +
    rect(48, 92, 28, 446, 8, 'url(#holoD)') +
    use(470, 96, 420, 0.05) +
    use(104, 62, 46) +
    tx(162, 70, 'EARNDUEL', 'HEAD', 26, T.paper) +
    tx(372, 77, 'Duel pass', 'LABEL', 15, T.i300);
  const pw = st.pill.length * 10.4 + 26;
  b += rect(836 - pw, 66, pw, 34, 8, tone) + tx(836 - pw + 13, 73, st.pill, 'LABEL', 15, T.i950);

  /* the two sides */
  const lsz = fit(leftH, 290, 60),
    rsz = fit(rightH, 310, 60);
  b +=
    tx(104, 150, won ? 'Winner' : 'Challenger', 'LABEL', 14, T.i500) +
    tx(100, 172 + (60 - lsz) * 0.84, clip(leftH, 21), 'DISPLAY', lsz, won ? T.volt : T.paper) +
    tx(104, 250, clip(left.displayName ?? '', 30), 'NAME', 20, T.i300) +
    tx(452, 186, won ? 'BEAT' : 'VS', 'DISPLAY', won ? 24 : 30, tone, 'middle') +
    tx(520, 150, won ? 'Beat' : 'Called out', 'LABEL', 14, T.i500) +
    tx(516, 172 + (60 - rsz) * 0.84, clip(rightH, 21), 'DISPLAY', rsz, won ? T.i300 : T.signal) +
    tx(520, 250, clip(right.length === 1 ? (right[0]!.displayName ?? '') : '', 30), 'NAME', 20, T.i300);

  /* the facts row */
  const cells: Array<[string, string, string]> = won
    ? [
        ['Margin', margin != null ? money(margin) : '—', T.volt],
        ['Format', `${c.roundMin} min · Paper`, T.paper],
        ['Finished', c.result?.endedAt ? short(c.result.endedAt) : '—', T.paper],
      ]
    : c.state === 'done'
      ? [
          ['Result', 'No winner', T.paper],
          ['Format', `${c.roundMin} min · Paper`, T.paper],
        ]
      : [
          ['Format', `${c.roundMin} min · Paper`, T.paper],
          ['When', whenCell, c.state === 'live' ? T.volt : T.paper],
        ];
  const cx = [104, 330, 560];
  cells.forEach(
    ([label, value, fill], i) =>
      (b += tx(cx[i]!, 382, label, 'LABEL', 13, T.i500) + tx(cx[i]!, 402, clip(value, 22), 'VALUE', 20, fill)),
  );
  /* the address lives in the QR only: the ticket never prints it, and "Duel pass" already says what this is */
  b += barcode(104, 470, 0.72, 0.8);

  /* the stub is the code and a QR of the page, filling that column. Who is duelling is already on the ticket. */
  const stubMid = (sx + x1) / 2;
  const qrSize = 272;
  for (let i = 0; i < 20; i++) b += `<circle cx="${sx}" cy="${y0 + 34 + 24 * i}" r="3" fill="${T.i500}"/>`;
  b +=
    tx(stubMid, 70, 'Code', 'LABEL', 15, T.i500, 'middle') +
    tx(stubMid, 108, code, 'DISPLAY', 48, tone, 'middle') +
    qr(stubMid - qrSize / 2, 196, qrSize, link) +
    tx(stubMid, 488, 'Paper money', 'LABEL', 14, T.i500, 'middle');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    DEFS() +
    b +
    '</svg>'
  );
}

export function calloutCardPNG(c: CalloutView, host: string, margin: number | null): Buffer {
  const r = new Resvg(calloutCardSVG(c, host, margin), {
    fitTo: { mode: 'width', value: CARD.w },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: T.i950,
  });
  return r.render().asPng();
}
