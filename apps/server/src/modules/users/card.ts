// A profile's share card as an image: 1200×630 for links and feeds, 1080×1920 for stories. Drawn with the pass's kit
// (the brand's fonts and colours, resvg to PNG). Every fact comes from the profile as the server would show it to a
// stranger: a private profile's card is its handle, picture and tier, and nothing more.
import { Resvg } from '@resvg/resvg-js';
import { CARD, type CardSize, type PublicProfile } from '@earnduel/contract';
import { DEFS, FONTS, T, clip, rect, tx, use } from '../mail/passcard';

const TIER = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
  master: 'Master',
};
const num = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);

interface Tile {
  label: string;
  value: string;
}

/** the numbers a stranger may see on this profile (none for a private one, none before a first contest) */
export function tilesOf(p: PublicProfile): Tile[] {
  const s = p.standing;
  if (!s || p.private) return [];
  const out: Tile[] = [];
  if (s.rating.onBoard && s.rating.score != null) out.push({ label: 'Rating', value: num(s.rating.score) });
  if (s.rating.rank) out.push({ label: 'Board place', value: '#' + s.rating.rank });
  if (s.points.total > 0) out.push({ label: s.season.label, value: num(s.points.total) + ' pts' });
  if (s.record.contests > 0)
    out.push({
      label: 'Record',
      value: `${s.record.wins} win${s.record.wins === 1 ? '' : 's'} · ${s.record.contests}`,
    });
  return out.slice(0, 4);
}

const initials = (name: string) =>
  name
    .replace(/^@/, '')
    .split(/[\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** a round picture (or initials) centred at cx, cy */
function face(cx: number, cy: number, r: number, label: string, png: Buffer | null) {
  const id = `face${r}`;
  return png
    ? `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>` +
        `<image href="data:image/png;base64,${png.toString('base64')}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#${id})"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${T.i700}" stroke-width="3"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${T.i950}" stroke="${T.i700}" stroke-width="3"/>` +
        tx(cx, cy - r * 0.4, initials(label), 'DISPLAY', r * 0.8, T.volt, 'middle');
}

export function profileCardSVG(p: PublicProfile, size: CardSize, host: string, avatar: Buffer | null): string {
  const { w, h } = CARD[size];
  const tiles = tilesOf(p);
  const name = p.displayName ?? '@' + p.handle;
  const tier = p.tier ? TIER[p.tier] : null;
  const wide = size === 'wide';
  let b = rect(0, 0, w, h, wide ? 0 : 0, T.i950) + rect(24, 24, w - 48, h - 48, 28, T.i900);
  b += `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" rx="28" fill="none" stroke="${T.i700}" stroke-width="2"/>`;
  b += rect(24, wide ? 70 : 150, 14, wide ? 490 : 360, 7, 'url(#holoD)');
  b += use(wide ? 1020 : 780, wide ? 56 : 90, wide ? 120 : 200, 0.07);
  b +=
    use(wide ? 72 : 96, wide ? 56 : 96, wide ? 44 : 64) +
    tx(wide ? 128 : 178, wide ? 62 : 108, 'EarnDuel', 'HEAD', wide ? 28 : 40, T.paper);

  if (wide) {
    b += face(172, 250, 84, name, avatar);
    b += tx(290, 190, clip(name, 22), 'HEAD', 58, T.paper);
    b += tx(290, 262, '@' + p.handle, 'NAME', 30, T.i300);
    if (tier) b += tx(290, 312, tier + ' tier', 'LABEL', 20, T.signal);
    else if (p.private) b += tx(290, 312, 'Private profile', 'LABEL', 20, T.i500);
    tiles.forEach((t, i) => {
      const x = 72 + i * 264;
      b +=
        rect(x, 400, 244, 130, 16, T.i950) +
        `<rect x="${x}" y="400" width="244" height="130" rx="16" fill="none" stroke="${T.i700}" stroke-width="2"/>` +
        tx(x + 24, 420, t.label, 'LABEL', 16, T.i500) +
        tx(x + 24, 462, clip(t.value, 14), 'DISPLAY', 38, T.paper);
    });
    if (!tiles.length) b += tx(72, 420, 'Live paper-money trading contests', 'NAME', 30, T.i300);
    b += tx(72, 566, `${host}/u/${p.handle}`, 'VALUE', 22, T.signal);
    b += tx(w - 72, 568, 'Paper money', 'LABEL', 16, T.i500, 'end');
  } else {
    b += face(w / 2, 560, 170, name, avatar);
    b += tx(w / 2, 790, clip(name, 18), 'HEAD', 84, T.paper, 'middle');
    b += tx(w / 2, 900, '@' + p.handle, 'NAME', 44, T.i300, 'middle');
    if (tier) b += tx(w / 2, 980, tier + ' tier', 'LABEL', 30, T.signal, 'middle');
    else if (p.private) b += tx(w / 2, 980, 'Private profile', 'LABEL', 30, T.i500, 'middle');
    tiles.forEach((t, i) => {
      const x = 96 + (i % 2) * 456,
        y = 1100 + Math.floor(i / 2) * 250;
      b +=
        rect(x, y, 432, 220, 24, T.i950) +
        `<rect x="${x}" y="${y}" width="432" height="220" rx="24" fill="none" stroke="${T.i700}" stroke-width="2"/>` +
        tx(x + 36, y + 36, t.label, 'LABEL', 24, T.i500) +
        tx(x + 36, y + 96, clip(t.value, 12), 'DISPLAY', 58, T.paper);
    });
    if (!tiles.length) b += tx(w / 2, 1180, 'Live paper-money trading contests', 'NAME', 40, T.i300, 'middle');
    b += tx(w / 2, 1740, `${host}/u/${p.handle}`, 'VALUE', 36, T.signal, 'middle');
    b += tx(w / 2, 1810, 'Paper money', 'LABEL', 24, T.i500, 'middle');
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    DEFS() +
    b +
    '</svg>'
  );
}

export function profileCardPNG(p: PublicProfile, size: CardSize, host: string, avatar: Buffer | null): Buffer {
  const r = new Resvg(profileCardSVG(p, size, host, avatar), {
    fitTo: { mode: 'width', value: CARD[size].w },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: T.i950,
  });
  return r.render().asPng();
}
