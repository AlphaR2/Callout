// The boarding pass as an image: the console's artwork, 1650×600, with a real QR of the pass link. Every fact comes from
// the room (passfacts.ts). Rendered to PNG on the server (resvg, with the kit's own fonts in assets/fonts, OFL) because
// email clients do not show SVG. Ported from server/lib/passcard.js (tag v7-final).
import { existsSync, readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import qrcode from 'qrcode-generator';
import { passFacts, type PassHolder, type PassRoom } from './passfacts';
import { pkgPath } from '../../core/paths';

/* Raw colours are allowed here only: an email image cannot read CSS variables. These are the --ed-* token values. */
const T = {
  volt: '#D7F04A',
  signal: '#4FD6C8',
  i950: '#0B0C0E',
  i900: '#121316',
  i700: '#2A2D33',
  i500: '#5C606B',
  i300: '#A2A6B0',
  paper: '#F3F3EE',
  violet: '#8E7CF8',
};
const FD = 'Unbounded',
  FB = 'Geist',
  FM = 'Geist Mono';
const X = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

let MARK: string | null = null;
const mark = () =>
  (MARK ??= existsSync(pkgPath('assets', 'mark-symbol.svg'))
    ? readFileSync(pkgPath('assets', 'mark-symbol.svg'), 'utf8').trim()
    : '<symbol id="ed-mark" viewBox="0 0 240 240"><circle cx="120" cy="120" r="114" fill="#D7F04A"/></symbol>');
const DEFS = () =>
  '<defs>' +
  mark() +
  `<linearGradient id="holoD" x1=".1" y1=".2" x2=".9" y2=".8"><stop offset="0" stop-color="${T.signal}"/><stop offset=".35" stop-color="${T.violet}"/><stop offset=".7" stop-color="${T.volt}"/><stop offset="1" stop-color="${T.signal}"/></linearGradient></defs>`;
const use = (x: number | string, y: number | string, s: number | string, op?: number) =>
  `<use href="#ed-mark" x="${x}" y="${y}" width="${s}" height="${s}"${op != null ? ` opacity="${op}"` : ''}/>`;

type RoleName = 'DISPLAY' | 'HEAD' | 'LABEL' | 'VALUE' | 'NAME';
const ROLE: Record<RoleName, [string, number, number, number, boolean?]> = {
  DISPLAY: [FD, 700, -0.03, 1],
  HEAD: [FD, 600, -0.02, 1.1],
  LABEL: [FM, 500, 0.08, 1.4, true],
  VALUE: [FM, 500, 0, 1.3],
  NAME: [FB, 600, -0.01, 1.3],
};
function tx(x: number, y: number, s: unknown, role: RoleName, size: number, fill: string, anchor?: string) {
  const r = ROLE[role],
    str = r[4] ? String(s).toUpperCase() : String(s),
    base = y + ((r[3] - 1) * size) / 2 + size * 0.84;
  return `<text x="${x}" y="${base.toFixed(1)}" font-family="${r[0]}" font-weight="${r[1]}" font-size="${size}" letter-spacing="${(r[2] * size).toFixed(2)}" fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${X(str)}</text>`;
}
const rect = (
  x: number | string,
  y: number | string,
  w: number | string,
  h: number | string,
  r: number | string,
  fill: string,
) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r || 0}" fill="${fill}"/>`;
const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const BARS =
  '0:4 6:4 15:3 21:2 26:2 31:3 39:6 47:6 58:4 67:6 76:2 81:6 89:6 100:3 106:2 113:6 122:4 128:2 133:2 140:4 146:4 153:3 158:3 164:4 170:4 179:3 185:4 192:3 197:6 206:2 213:6 222:2 226:2 230:3 235:6 244:2 251:3 257:6 265:3 270:2 275:2 279:3 287:2 291:3 299:3 305:3 311:2 316:6 325:4 334:6 345:4 354:4 360:4 369:4 378:3 384:2 391:2 396:6 407:3 413:6 422:3 427:6 438:6 447:2 452:2 456:2 461:6 470:2 477:2 481:4 487:2 492:6 501:6 509:6 517:2'
    .split(' ')
    .map((p) => p.split(':').map(Number) as [number, number]);
const barcode = (x: number, y: number, sc: number, op: number) =>
  `<g transform="translate(${x} ${y}) scale(${sc})" opacity="${op}">` +
  BARS.map((b) => rect(b[0], 0, b[1], 70, 0, T.paper)).join('') +
  '</g>';
const arrow = (x: number, y: number, col: string, w: number) =>
  `<path transform="translate(${x} ${y})" d="M0 15.84 L149.6 15.84 M149.6 15.84 L128.48 0 M149.6 15.84 L128.48 31.68" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const clip = (s: unknown, n: number) => {
  const v = String(s);
  return v.length > n ? v.slice(0, n - 1) + '…' : v;
};

/** The QR the console draws: ECC H, rounded modules and finders, the mark in the middle. */
function qr(x: number, y: number, size: number, text: string) {
  const q = qrcode(0, 'H');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const quiet = 2.2,
    m = size / (n + 2 * quiet),
    ox = x + quiet * m,
    oy = y + quiet * m;
  const fin = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const kn = Math.ceil(n * 0.22),
    k0 = Math.floor((n - kn) / 2);
  const inK = (r: number, c: number) => r >= k0 && r < k0 + kn && c >= k0 && c < k0 + kn;
  const f = (v: number) => v.toFixed(2);
  let b = rect(x, y, size, size, size * 0.064, T.paper);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (!fin(r, c) && !inK(r, c) && q.isDark(r, c))
        b += rect(f(ox + c * m + m * 0.04), f(oy + r * m + m * 0.04), f(m * 0.92), f(m * 0.92), f(m * 0.2), T.i950);
  for (const [r, c] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ] as const) {
    const fx = ox + c * m,
      fy = oy + r * m;
    b +=
      rect(f(fx), f(fy), f(7 * m), f(7 * m), f(m * 0.8), T.i950) +
      rect(f(fx + m), f(fy + m), f(5 * m), f(5 * m), f(m * 0.5), T.paper) +
      rect(f(fx + 2 * m), f(fy + 2 * m), f(3 * m), f(3 * m), f(m * 0.3), T.i950);
  }
  const kx = ox + k0 * m,
    ks = kn * m;
  b +=
    rect(f(kx), f(oy + k0 * m), f(ks), f(ks), f(ks * 0.2), T.paper) +
    use(f(kx + ks * 0.11), f(oy + k0 * m + ks * 0.11), f(ks * 0.78));
  return b;
}

/** The boarding pass, 1650×600 SVG (the console's artwork, invited tier). */
export function passSVG(room: PassRoom, pass: PassHolder, link: string): string {
  const f = passFacts(room, pass),
    c = T.signal,
    seat = f.seat ?? 'C-—';
  const notch =
    'M36 0 H1198 A32 32 0 0 0 1262 0 H1614 A36 36 0 0 1 1650 36 V564 A36 36 0 0 1 1614 600 H1262 A32 32 0 0 0 1198 600 H36 A36 36 0 0 1 0 564 V36 A36 36 0 0 1 36 0 Z';
  let b =
    `<path d="${notch}" fill="${T.i900}" stroke="${T.i700}" stroke-width="2"/><clipPath id="stub"><rect x="1230" y="0" width="420" height="600"/></clipPath><path d="${notch}" fill="${hexA(c, 0.08)}" clip-path="url(#stub)"/>` +
    rect(36, 60, 44, 480, 10, 'url(#holoD)') +
    use(720, 40, 560, 0.05) +
    use(120, 52, 64) +
    tx(200, 62, 'EARNDUEL', 'HEAD', 34, T.paper) +
    tx(480, 72, 'Boarding pass', 'LABEL', 18, T.i300);
  const pill = 'SEAT RESERVED',
    pw = pill.length * 11.2 + 28;
  b += rect(1170 - pw, 62, pw, 38, 8, c) + tx(1170 - pw + 14, 70, pill, 'LABEL', 16, T.i950);
  b +=
    tx(120, 168, 'From', 'LABEL', 16, T.i500) +
    tx(114, 188, 'INV', 'DISPLAY', 150, T.paper) +
    tx(122, 358, clip('Invited · ' + f.where, 34), 'LABEL', 16, T.i300) +
    arrow(500, 270, c, 4.4) +
    tx(680, 168, 'To', 'LABEL', 16, T.i500) +
    tx(674, 188, f.rc, 'DISPLAY', 150, c) +
    tx(682, 358, clip(f.name + ' · ' + f.where, 44), 'LABEL', 16, T.i300);
  const cells: Array<[string, number, string, RoleName, number, string]> = [
    ['Player', 120, clip(f.who, 16), 'NAME', 30, T.paper],
    ['Seed', 400, f.seed ? '#' + f.seed : '—', 'VALUE', 26, T.paper],
    ['Seat', 500, seat, 'VALUE', 26, c],
    ['Date', 640, f.date, 'VALUE', 26, T.paper],
    ['Doors', 900, f.doors, 'VALUE', 26, T.paper],
    ['First bell', 1040, f.bell, 'VALUE', 26, T.paper],
  ];
  for (const [label, x, value, role, size, fill] of cells)
    b += tx(x, 420, label, 'LABEL', 14, T.i500) + tx(x, 442, value, role, size, fill);
  b +=
    barcode(120, 506, 0.9, 0.85) +
    tx(620, 530, f.serial, 'VALUE', 16, T.i500) +
    tx(900, 530, f.round + ' SEAT', 'LABEL', 16, c);
  for (let i = 0; i < 24; i++) b += `<circle cx="1230" cy="${51 + 22 * i}" r="3" fill="${T.i500}"/>`;
  b +=
    tx(1286, 62, 'Admit one · Invited', 'LABEL', 15, c) +
    tx(1286, 92, clip(f.who, 18), 'NAME', 28, T.paper) +
    tx(1286, 146, 'Seat', 'LABEL', 14, T.i500) +
    tx(1280, 162, seat, 'DISPLAY', 72, c) +
    qr(1286, 319, 225, link) +
    tx(1529, 323, f.dateShort, 'VALUE', 18, T.paper) +
    tx(1529, 526, f.serial.slice(-4), 'VALUE', 14, T.i500);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1650 600" width="1650" height="600">' +
    DEFS() +
    b +
    '</svg>'
  );
}

const FONTS = [
  'Unbounded-SemiBold.ttf',
  'Unbounded-Bold.ttf',
  'Geist-Regular.ttf',
  'Geist-SemiBold.ttf',
  'GeistMono-Medium.ttf',
  'GeistMono-Bold.ttf',
]
  .map((f) => pkgPath('assets', 'fonts', f))
  .filter((f) => existsSync(f));

/** The pass as a PNG, 1100 px wide for email (a retina-sharp 550 px). */
export function passPNG(room: PassRoom, pass: PassHolder, link: string, width = 1100): Buffer {
  const r = new Resvg(passSVG(room, pass, link), {
    fitTo: { mode: 'width', value: width },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: 'rgba(0,0,0,0)',
  });
  return r.render().asPng();
}

/** the pass's drawing kit, shared by the other cards (a profile's share card: users/card.ts) */
export { DEFS, FONTS, T, arrow, barcode, clip, hexA, qr, rect, tx, use, X };
