// A market's cover image: 1024×1024, a "market pass" in the boarding pass's own kit (the notched ticket, the holo strip,
// the mark, a stub with a QR of the duel's page), with the traders' pictures and the question. Panta wants a public image
// address for every market, so the picture is uploaded to the image host Panta signs for us (Cloudinary, through
// `markets/create/image-upload`) and the address that comes back is the market's `imageUrl`. If that upload fails, a plain
// EarnDuel market pass is used instead: uploaded once, its address kept (see `fallbackCover` in service.ts), so a market is
// never held up by its picture.
import { Resvg } from '@resvg/resvg-js';
import { DEFS, FONTS, T, barcode, clip, hexA, qr, rect, tx, use } from '../mail/passcard';
import { face } from '../users/card';
import type { Panta } from './panta';

const S = 1024;

/** a title in lines of at most `n` characters, at most `max` lines */
function wrap(text: string, n: number, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > n && line) {
      out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = out[max - 1]!.replace(/.{0,2}$/, '…');
  }
  return out;
}

/** one trader on the cover: their handle and, when they uploaded one, their picture (PNG) */
export interface CoverPerson {
  handle: string;
  png: Buffer | null;
}
export interface CoverFacts {
  question: string;
  contest: string;
  /** "18 Oct 2026 · 18:00 UTC" */
  when: string;
  mode: 'easy' | 'hard';
  roundMin: number;
  /** the duel's page, for the QR */
  link: string;
  /** the trader the question is about, and the other one (a two-seat duel, or a "beats" question); null: the field */
  subject: CoverPerson;
  other: CoverPerson | null;
}

/* the ticket: notched at the stub's line, like the boarding pass */
const X0 = 40,
  Y0 = 40,
  X1 = S - 40,
  Y1 = S - 40,
  SY = 760,
  NR = 28,
  R = 36;
const NOTCH = `M${X0 + R} ${Y0} H${X1 - R} A${R} ${R} 0 0 1 ${X1} ${Y0 + R} V${SY - NR} A${NR} ${NR} 0 0 0 ${X1} ${SY + NR} V${Y1 - R} A${R} ${R} 0 0 1 ${X1 - R} ${Y1} H${X0 + R} A${R} ${R} 0 0 1 ${X0} ${Y1 - R} V${SY + NR} A${NR} ${NR} 0 0 0 ${X0} ${SY - NR} V${Y0 + R} A${R} ${R} 0 0 1 ${X0 + R} ${Y0} Z`;

/** the ticket, its header and the stub's perforation: what every market pass has */
function ticket(pill: string): string {
  let b =
    rect(0, 0, S, S, 0, T.i950) +
    `<path d="${NOTCH}" fill="${T.i900}" stroke="${T.i700}" stroke-width="2"/>` +
    `<clipPath id="stub"><rect x="0" y="${SY}" width="${S}" height="${S - SY}"/></clipPath>` +
    `<path d="${NOTCH}" fill="${hexA(T.signal, 0.08)}" clip-path="url(#stub)"/>` +
    rect(72, 120, 22, 580, 8, 'url(#holoD)') +
    use(420, 150, 520, 0.05) +
    use(124, 78, 52) +
    tx(188, 86, 'EARNDUEL', 'HEAD', 28, T.paper) +
    tx(400, 93, 'Market pass', 'LABEL', 15, T.i300);
  const pw = pill.length * 10.4 + 26;
  b += rect(X1 - 40 - pw, 80, pw, 34, 8, T.signal) + tx(X1 - 40 - pw + 13, 87, pill, 'LABEL', 15, T.i950);
  for (let i = 0; i < 34; i++) b += `<circle cx="${X0 + 52 + 26 * i}" cy="${SY}" r="3" fill="${T.i500}"/>`;
  return b;
}

const svg = (b: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${DEFS()}${b}</svg>`;
const png = (s: string) =>
  new Resvg(s, {
    fitTo: { mode: 'width', value: S },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: T.i950,
  })
    .render()
    .asPng();

/** The market pass: the traders' faces, the question, and the duel's facts on the stub. */
export function coverSVG(f: CoverFacts): string {
  let b = ticket('PREDICTION');
  /* the faces: the trader the question is about, against the other one or the field */
  if (f.other) {
    b +=
      face(330, 290, 96, f.subject.handle, f.subject.png, 'faceA') +
      face(694, 290, 96, f.other.handle, f.other.png, 'faceB') +
      tx(512, 270, 'VS', 'DISPLAY', 34, T.signal, 'middle') +
      tx(330, 404, clip(f.subject.handle, 18), 'NAME', 30, T.volt, 'middle') +
      tx(694, 404, clip(f.other.handle, 18), 'NAME', 30, T.paper, 'middle');
  } else {
    b +=
      face(512, 290, 104, f.subject.handle, f.subject.png, 'faceA') +
      tx(512, 412, clip(f.subject.handle, 22), 'NAME', 32, T.volt, 'middle') +
      tx(512, 456, 'against the field', 'LABEL', 15, T.i500, 'middle');
  }
  /* the question */
  wrap(f.question, 30, 3).forEach((l, i) => (b += tx(512, 500 + i * 58, l, 'HEAD', 40, T.paper, 'middle')));
  b += barcode(124, 690, 0.62, 0.5);
  /* the stub: the contest, when, and how it is played; a QR of the duel's page */
  const cells: Array<[string, string, string]> = [
    ['Contest', clip(f.contest, 24), T.paper],
    ['When', f.when, T.paper],
    [
      'Mode',
      `${f.mode === 'hard' ? 'Hard' : 'Easy'} · ${f.roundMin} min · Paper`,
      f.mode === 'hard' ? T.volt : T.paper,
    ],
  ];
  cells.forEach(
    ([label, value, fill], i) =>
      (b += tx(124, 800 + i * 50, label, 'LABEL', 13, T.i500) + tx(124, 818 + i * 50, value, 'VALUE', 22, fill)),
  );
  b += qr(X1 - 64 - 168, 794, 168, f.link);
  return svg(b);
}

export function coverPNG(f: CoverFacts): Buffer {
  return png(coverSVG(f));
}

/** The plain market pass: no names and no times, the same for every market (the fallback when a cover cannot be uploaded). */
export function plainCoverPNG(): Buffer {
  let b = ticket('PREDICTION');
  b +=
    use(392, 190, 240) +
    tx(512, 500, 'Prediction market', 'HEAD', 52, T.paper, 'middle') +
    tx(512, 572, 'On a live EarnDuel trading contest', 'NAME', 28, T.i300, 'middle') +
    barcode(124, 690, 0.62, 0.5) +
    tx(124, 800, 'Played with', 'LABEL', 13, T.i500) +
    tx(124, 818, 'Paper money, live', 'VALUE', 22, T.paper) +
    tx(124, 850, 'Settles from', 'LABEL', 13, T.i500) +
    tx(124, 868, 'The contest’s public result', 'VALUE', 22, T.paper) +
    tx(X1 - 64, 880, 'earnduel.com', 'VALUE', 22, T.signal, 'end');
  return png(svg(b));
}

/** Upload a picture to the host Panta signs for, and return its public address. */
export async function uploadCover(panta: Panta, png: Buffer, f: typeof fetch = globalThis.fetch): Promise<string> {
  const signed = await panta.imageUpload();
  const form = new FormData();
  for (const [k, v] of Object.entries(signed.fields)) form.append(k, String(v));
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'cover.png');
  const res = await f(signed.uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !j.secure_url)
    throw new Error(`the image host refused the picture (${j.error?.message ?? res.status})`);
  return j.secure_url;
}
