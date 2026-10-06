// @ts-check
// R408 (teammate line) · The boarding pass as an image, for the pass email. The same artwork the console draws (KIT pass(),
// work/v5/ed-kit.js with the R289/R299 patches in build_producer7.py): 1650×600, INV → the first round, the room's name
// and where it is, the invitee's name and seat, the date, doors and first bell, the decorative barcode, and a real QR of the
// pass link. Every fact comes from the room (standing rule 6): a seat is reserved when the pass is made (R408), times are
// the room's own in the host's time zone, and a room with no place is Online.
// Rendered to PNG on the server (resvg, with the kit's own fonts in server/assets/fonts, OFL) because email clients do not
// show SVG. If the renderer is missing, the email goes without the image and says nothing it cannot show.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url)), ASSETS = join(HERE, '..', 'assets');
const require = createRequire(import.meta.url);
const T = { volt: '#D7F04A', signal: '#4FD6C8', i950: '#0B0C0E', i900: '#121316', i800: '#1A1B1F', i700: '#2A2D33', i500: '#5C606B', i300: '#A2A6B0', paper: '#F3F3EE', violet: '#8E7CF8' };
const FD = 'Unbounded', FB = 'Geist', FM = 'Geist Mono';
const X = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n, k = 2) => String(n).padStart(k, '0');
let MARK = null;
const mark = () => MARK || (MARK = existsSync(join(ASSETS, 'mark-symbol.svg')) ? readFileSync(join(ASSETS, 'mark-symbol.svg'), 'utf8').trim() : '<symbol id="ed-mark" viewBox="0 0 240 240"><circle cx="120" cy="120" r="114" fill="#D7F04A"/></symbol>');
const DEFS = () => '<defs>' + mark() +
  '<linearGradient id="holoD" x1=".1" y1=".2" x2=".9" y2=".8"><stop offset="0" stop-color="' + T.signal + '"/><stop offset=".35" stop-color="' + T.violet + '"/><stop offset=".7" stop-color="' + T.volt + '"/><stop offset="1" stop-color="' + T.signal + '"/></linearGradient></defs>';
const use = (x, y, s, op) => '<use href="#ed-mark" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>';
const ROLE = { DISPLAY: [FD, 700, -.03, 1], HEAD: [FD, 600, -.02, 1.1], LABEL: [FM, 500, .08, 1.4, 1], VALUE: [FM, 500, 0, 1.3], NAME: [FB, 600, -.01, 1.3] };
function tx(x, y, s, role, size, fill, o = {}) { const r = ROLE[role], str = r[4] ? String(s).toUpperCase() : String(s), base = y + (r[3] - 1) * size / 2 + size * .84;
  return '<text x="' + x + '" y="' + base.toFixed(1) + '" font-family="' + r[0] + '" font-weight="' + r[1] + '" font-size="' + size + '" letter-spacing="' + (r[2] * size).toFixed(2) + '" fill="' + fill + '"' + (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + '>' + X(str) + '</text>'; }
const rect = (x, y, w, h, r, fill, extra = '') => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + fill + '"' + extra + '/>';
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
const BARS = '0:4 6:4 15:3 21:2 26:2 31:3 39:6 47:6 58:4 67:6 76:2 81:6 89:6 100:3 106:2 113:6 122:4 128:2 133:2 140:4 146:4 153:3 158:3 164:4 170:4 179:3 185:4 192:3 197:6 206:2 213:6 222:2 226:2 230:3 235:6 244:2 251:3 257:6 265:3 270:2 275:2 279:3 287:2 291:3 299:3 305:3 311:2 316:6 325:4 334:6 345:4 354:4 360:4 369:4 378:3 384:2 391:2 396:6 407:3 413:6 422:3 427:6 438:6 447:2 452:2 456:2 461:6 470:2 477:2 481:4 487:2 492:6 501:6 509:6 517:2'.split(' ').map(p => p.split(':').map(Number));
const barcode = (x, y, sc, op) => '<g transform="translate(' + x + ' ' + y + ') scale(' + sc + ')" opacity="' + op + '">' + BARS.map(b => rect(b[0], 0, b[1], 70, 0, T.paper)).join('') + '</g>';
const arrow = (x, y, col, w) => '<path transform="translate(' + x + ' ' + y + ')" d="M0 15.84 L149.6 15.84 M149.6 15.84 L128.48 0 M149.6 15.84 L128.48 31.68" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
const clip = (s, n) => (s = String(s)).length > n ? s.slice(0, n - 1) + '…' : s;

/* the QR the console draws (ECC H, rounded modules and finders, the mark in the middle) */
function qr(x, y, size, text) { let Q; try { Q = require('qrcode-generator'); } catch { return ''; }
  const q = Q(0, 'H'); q.addData(text); q.make(); const n = q.getModuleCount();
  const quiet = 2.2, m = size / (n + 2 * quiet), ox = x + quiet * m, oy = y + quiet * m, fin = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7), kn = Math.ceil(n * .22), k0 = Math.floor((n - kn) / 2), inK = (r, c) => r >= k0 && r < k0 + kn && c >= k0 && c < k0 + kn;
  let b = rect(x, y, size, size, size * .064, T.paper);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fin(r, c) && !inK(r, c) && q.isDark(r, c)) b += rect((ox + c * m + m * .04).toFixed(2), (oy + r * m + m * .04).toFixed(2), (m * .92).toFixed(2), (m * .92).toFixed(2), (m * .2).toFixed(2), T.i950);
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => { const fx = ox + c * m, fy = oy + r * m; b += rect(fx.toFixed(2), fy.toFixed(2), (7 * m).toFixed(2), (7 * m).toFixed(2), (m * .8).toFixed(2), T.i950) + rect((fx + m).toFixed(2), (fy + m).toFixed(2), (5 * m).toFixed(2), (5 * m).toFixed(2), (m * .5).toFixed(2), T.paper) + rect((fx + 2 * m).toFixed(2), (fy + 2 * m).toFixed(2), (3 * m).toFixed(2), (3 * m).toFixed(2), (m * .3).toFixed(2), T.i950); });
  const kx = ox + k0 * m, ks = kn * m; b += rect(kx.toFixed(2), (oy + k0 * m).toFixed(2), ks.toFixed(2), ks.toFixed(2), (ks * .2).toFixed(2), T.paper) + use((kx + ks * .11).toFixed(2), (oy + k0 * m + ks * .11).toFixed(2), (ks * .78).toFixed(2));
  return b; }

/* the first round of this field, named as the console names it (V6 ROUND_NAME) */
const FIRST = { 1: ['SOLO SESSION', 'SO'], 2: ['THE FINAL', 'FN'], 4: ['SEMI-FINAL', 'SF'], 8: ['QUARTER-FINAL', 'QF'], 16: ['ROUND OF 16', 'R16'] };
export const validTz = tz => { if (typeof tz !== 'string' || !/^[A-Za-z_+\-/0-9]{1,64}$/.test(tz)) return false; try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return true; } catch { return false; } };
/** the facts a pass prints, all from the room and the pass (shared by the image and the email's details) */
export function passFacts(room, pass) {
  const tz = validTz(room.tz) ? room.tz : 'UTC', at = room.timing && room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
  const pre = ((room.drum && room.drum.preshowMin) || 0) * 60000, day = new Date(at || room.createdAt || Date.now());
  const part = (t, o) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(new Date(t));
  const hm = t => part(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const zone = t => (new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(t)).find(p => p.type === 'timeZoneName') || {}).value || tz;
  const yy = part(day, { year: '2-digit' }), seatN = pass.seat ? parseInt(String(pass.seat).slice(2), 10) : null;
  const code = (String(room.name).split(/\s+/).map(w => w[0] || '').join('').toUpperCase().replace(/[^A-Z]/g, '') || 'ED').slice(0, 3) + yy;
  const [round, rc] = FIRST[room.size] || ['QUARTER-FINAL', 'QF'], where = room.place && (room.place.venue || room.place.city) ? [room.place.venue, room.place.city].filter(Boolean).join(' · ') : 'Online';
  return {
    name: room.name, who: pass.name, first: String(pass.name).split(/\s+/)[0], seat: pass.seat || null, seed: seatN, tz, zone: zone(at || day),
    date: part(day, { weekday: 'short' }).toUpperCase() + ' ' + part(day, { day: '2-digit' }) + ' ' + part(day, { month: 'short' }).toUpperCase(),
    dateShort: part(day, { day: '2-digit' }) + '·' + part(day, { month: '2-digit' }) + '·' + yy,
    dateWords: part(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    doors: at ? hm(at) : 'NOW', bell: at ? hm(at + pre) : '+' + Math.round(pre / 60000) + ' MIN', scheduled: !!at, preMin: Math.round(pre / 60000),
    round, rc, where, online: where === 'Online', serial: 'ED-' + code + '-' + rc + '-' + pad(seatN || 0, 4)
  };
}

/** the boarding pass, 1650×600 SVG (the console's artwork, invited tier) */
export function passSVG(room, pass, link) {
  const f = passFacts(room, pass), c = T.signal, seat = f.seat || 'C-—';
  const notch = 'M36 0 H1198 A32 32 0 0 0 1262 0 H1614 A36 36 0 0 1 1650 36 V564 A36 36 0 0 1 1614 600 H1262 A32 32 0 0 0 1198 600 H36 A36 36 0 0 1 0 564 V36 A36 36 0 0 1 36 0 Z';
  let b = '<path d="' + notch + '" fill="' + T.i900 + '" stroke="' + T.i700 + '" stroke-width="2"/><clipPath id="stub"><rect x="1230" y="0" width="420" height="600"/></clipPath><path d="' + notch + '" fill="' + hexA(c, .08) + '" clip-path="url(#stub)"/>' +
    rect(36, 60, 44, 480, 10, 'url(#holoD)') + use(720, 40, 560, .05) + use(120, 52, 64) + tx(200, 62, 'EARNDUEL', 'HEAD', 34, T.paper) + tx(480, 72, 'Boarding pass', 'LABEL', 18, T.i300);
  const pill = 'SEAT RESERVED', pw = pill.length * 11.2 + 28; b += rect(1170 - pw, 62, pw, 38, 8, c) + tx(1170 - pw + 14, 70, pill, 'LABEL', 16, T.i950);
  b += tx(120, 168, 'From', 'LABEL', 16, T.i500) + tx(114, 188, 'INV', 'DISPLAY', 150, T.paper) + tx(122, 358, clip('Invited · ' + f.where, 34), 'LABEL', 16, T.i300) + arrow(500, 270, c, 4.4) +
    tx(680, 168, 'To', 'LABEL', 16, T.i500) + tx(674, 188, f.rc, 'DISPLAY', 150, c) + tx(682, 358, clip(f.name + ' · ' + f.where, 44), 'LABEL', 16, T.i300);
  [['Player', 120, clip(f.who, 16), 'NAME', 30, T.paper], ['Seed', 400, f.seed ? '#' + f.seed : '—', 'VALUE', 26, T.paper], ['Seat', 500, seat, 'VALUE', 26, c], ['Date', 640, f.date, 'VALUE', 26, T.paper], ['Doors', 900, f.doors, 'VALUE', 26, T.paper], ['First bell', 1040, f.bell, 'VALUE', 26, T.paper]]
    .forEach(x => { b += tx(x[1], 420, x[0], 'LABEL', 14, T.i500) + tx(x[1], 442, x[2], /** @type {any} */ (x[3]), /** @type {number} */ (x[4]), /** @type {string} */ (x[5])); });
  b += barcode(120, 506, .9, .85) + tx(620, 530, f.serial, 'VALUE', 16, T.i500) + tx(900, 530, f.round + ' SEAT', 'LABEL', 16, c);
  for (let i = 0; i < 24; i++) b += '<circle cx="1230" cy="' + (51 + 22 * i) + '" r="3" fill="' + T.i500 + '"/>';
  b += tx(1286, 62, 'Admit one · Invited', 'LABEL', 15, c) + tx(1286, 92, clip(f.who, 18), 'NAME', 28, T.paper) + tx(1286, 146, 'Seat', 'LABEL', 14, T.i500) + tx(1280, 162, seat, 'DISPLAY', 72, c) +
    qr(1286, 319, 225, link) + tx(1529, 323, f.dateShort, 'VALUE', 18, T.paper) + tx(1529, 526, f.serial.slice(-4), 'VALUE', 14, T.i500);
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1650 600" width="1650" height="600">' + DEFS() + b + '</svg>';
}

let RESVG; const FONTS = ['Unbounded-SemiBold.ttf', 'Unbounded-Bold.ttf', 'Geist-Regular.ttf', 'Geist-SemiBold.ttf', 'GeistMono-Medium.ttf', 'GeistMono-Bold.ttf'].map(f => join(ASSETS, 'fonts', f));
/** the pass as a PNG (Buffer), 1100 px wide for email (a retina-sharp 550 px), or null when the renderer is not installed */
export function passPNG(room, pass, link, width = 1100) {
  try { if (RESVG === undefined) RESVG = require('@resvg/resvg-js').Resvg; } catch { RESVG = null; }
  if (!RESVG) return null;
  const r = new RESVG(passSVG(room, pass, link), { fitTo: { mode: 'width', value: width }, font: { fontFiles: FONTS.filter(f => existsSync(f)), loadSystemFonts: false, defaultFontFamily: 'Geist' }, background: 'rgba(0,0,0,0)' });
  return r.render().asPng();
}
