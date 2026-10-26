// The trading-pass stat cards: shareable pictures of the real numbers, drawn like an EarnDuel boarding pass (ticket notches, the
// holographic strip, mono labels, a QR). Four kinds: a milestone, the week in numbers, the most active trader, and a press
// snapshot. Every figure comes from the database as it is now; a card that needs a figure that is missing or zero is refused,
// never filled in. A QR and the caption's link carry ?src=card-<kind>, so the people a card brings are counted under it.
// Only aggregates are drawn, and the one person who can appear (the top trader) only if their profile is public.
import { Resvg } from '@resvg/resvg-js';
import { sql } from 'drizzle-orm';
import type { AdminCard, AdminGrowth, AdminStats, CardKind, CardSize } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { DEFS, FONTS, T, clip, hexA, qr, rect, tx, use } from '../mail/passcard';

const num = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
const DIM: Record<CardSize, [number, number]> = { post: [1080, 1350], story: [1080, 1920], landscape: [1200, 630] };

interface Tile {
  label: string;
  value: string;
}
interface Spec {
  kicker: string;
  eyebrow: string;
  value: string;
  label: string;
  sub: string[];
  tiles: Tile[];
  spark?: number[];
  cta: string;
}
interface Made {
  spec: Spec;
  caption: (link: string) => string;
}

export interface CardDeps {
  db: Db;
  stats: () => Promise<AdminStats>;
  growth: () => Promise<AdminGrowth>;
  appOrigin: string;
  clock: () => number;
}

const noFigure = (why: string): never => fail(409, 'no_figure', why);

/** the picture: one layout for the three sizes (a tall ticket with its stub below, or a wide one with its stub at the right) */
function draw(spec: Spec, size: CardSize, link: string, serial: string, date: string): string {
  const [W, H] = DIM[size];
  const tall = size !== 'landscape';
  const pad = 72;
  /* a tall card's stub starts here; everything above must fit above it */
  const py = H - 360;
  const th = tall ? 130 : 104;
  const stubX = tall ? 0 : W - 320;
  const mainW = tall ? W - 2 * pad : stubX - 2 * pad + 24;
  let b = rect(0, 0, W, H, 0, T.i950) + rect(24, 24, W - 48, H - 48, 36, T.i900);
  b += `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="36" fill="none" stroke="${T.i700}" stroke-width="2"/>`;
  b += `<clipPath id="pn"><rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="36"/></clipPath>`;
  b += rect(24, 96, 14, H - 192, 7, 'url(#holoD)');
  b += use(tall ? W - 470 : stubX - 380, tall ? 300 : 40, tall ? 520 : 440, 0.045);
  /* header */
  b += use(pad, 62, 52) + tx(pad + 68, 68, 'EARNDUEL', 'HEAD', 32, T.paper);
  const pill = spec.kicker.toUpperCase();
  const pw = pill.length * 12.4 + 32;
  const px = (tall ? W - pad : stubX - 56) - pw;
  b += rect(px, 64, pw, 44, 10, T.signal) + tx(px + 16, 74, pill, 'LABEL', 17, T.i950);
  /* the headline number, sized to fit the width */
  const eyeY = tall ? 220 : 132;
  b += tx(pad, eyeY, spec.eyebrow, 'LABEL', 20, T.i500);
  const chars = Math.max(2, spec.value.length);
  const vs = Math.floor(Math.min(size === 'story' ? 250 : tall ? 190 : 108, mainW / (chars * 0.76)));
  const valY = eyeY + (tall ? 40 : 30);
  b += tx(pad - 4, valY, spec.value, 'DISPLAY', vs, T.volt);
  const labY = valY + vs * (tall ? 1.12 : 1.08);
  b += tx(pad, labY, clip(spec.label, 34), 'HEAD', tall ? 46 : 30, T.paper);
  let y = labY + (tall ? 84 : 52);
  for (const s of spec.sub.slice(0, 2)) {
    b += tx(pad, y, clip(s, tall ? 52 : 44), 'NAME', tall ? 28 : 22, T.i300);
    y += tall ? 42 : 30;
  }
  y += tall ? 18 : 4;
  /* the chart only when the tiles still fit under it */
  const tileRows = Math.ceil(Math.min(spec.tiles.length, 6) / 2);
  const sparkH = 110;
  if (spec.spark && spec.spark.length > 1) {
    const sh = tall && py - 40 - y >= sparkH + 60 + tileRows * (th + 16) ? sparkH : 0;
    if (sh) {
      const max = Math.max(1, ...spec.spark),
        min = Math.min(...spec.spark);
      const pts = spec.spark.map((v, i) => {
        const x = pad + (i / (spec.spark!.length - 1)) * mainW;
        const yy = y + sh - ((v - min) / Math.max(1, max - min)) * (sh - 12) - 6;
        return `${x.toFixed(1)},${yy.toFixed(1)}`;
      });
      b += `<polyline points="${pts.join(' ')}" fill="none" stroke="${T.signal}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
      b += tx(pad, y + sh + 14, 'People over the last 90 days', 'LABEL', 15, T.i500);
      y += sh + 60;
    }
  }
  /* the tiles */
  const cols = tall ? 2 : Math.min(3, Math.max(1, spec.tiles.length));
  const tw = (mainW - (cols - 1) * 20) / cols;
  const tileTop = tall ? Math.max(y, 0) : H - 60 - th * Math.ceil(spec.tiles.length / cols);
  const fit = tall ? Math.max(0, 2 * Math.floor((py - 40 - tileTop) / (th + 16))) : 3;
  spec.tiles.slice(0, Math.min(tall ? 6 : 3, fit)).forEach((t, i) => {
    const cx = pad + (i % cols) * (tw + 20),
      cy = tileTop + Math.floor(i / cols) * (th + 16);
    b +=
      rect(cx, cy, tw, th, 18, T.i950) +
      `<rect x="${cx}" y="${cy}" width="${tw}" height="${th}" rx="18" fill="none" stroke="${T.i700}" stroke-width="2"/>` +
      tx(cx + 22, cy + 18, t.label, 'LABEL', tall ? 16 : 13, T.i500) +
      tx(cx + 22, cy + (tall ? 54 : 46), clip(t.value, 14), 'DISPLAY', tall ? 42 : 34, T.paper);
  });
  /* the perforation and the stub */
  if (tall) {
    b += `<circle cx="24" cy="${py}" r="30" fill="${T.i950}"/><circle cx="${W - 24}" cy="${py}" r="30" fill="${T.i950}"/>`;
    for (let x = 80; x < W - 70; x += 22) b += `<circle cx="${x}" cy="${py}" r="3" fill="${T.i500}"/>`;
    b += `<rect x="24" y="${py + 30}" width="${W - 48}" height="${H - py}" fill="${hexA(T.signal, 0.07)}" clip-path="url(#pn)"/>`;
    b += qr(pad, py + 60, 230, link);
    b += tx(pad + 270, py + 70, 'Join the next battle', 'HEAD', 36, T.paper);
    b += tx(pad + 270, py + 124, clip(spec.cta, 40), 'LABEL', 17, T.signal);
    b += tx(pad + 270, py + 156, clip(link.replace(/^https?:\/\//, ''), 44), 'VALUE', 18, T.i300);
    b += tx(pad + 270, py + 250, serial, 'VALUE', 16, T.i500) + tx(W - pad, py + 250, date, 'VALUE', 16, T.i500, 'end');
  } else {
    b += `<circle cx="${stubX}" cy="24" r="26" fill="${T.i950}"/><circle cx="${stubX}" cy="${H - 24}" r="26" fill="${T.i950}"/>`;
    for (let yy = 70; yy < H - 60; yy += 22) b += `<circle cx="${stubX}" cy="${yy}" r="3" fill="${T.i500}"/>`;
    b += `<rect x="${stubX + 2}" y="24" width="${W - stubX}" height="${H - 48}" fill="${hexA(T.signal, 0.07)}" clip-path="url(#pn)"/>`;
    b += tx(stubX + 40, 70, 'Admit one', 'LABEL', 15, T.signal);
    b += qr(stubX + 40, 120, 240, link);
    b += tx(stubX + 40, 384, 'Join the next battle', 'NAME', 22, T.paper);
    b += tx(stubX + 40, 420, clip(link.replace(/^https?:\/\//, ''), 30), 'VALUE', 14, T.i300);
    b += tx(stubX + 40, 540, serial, 'VALUE', 14, T.i500) + tx(stubX + 40, 566, date, 'VALUE', 14, T.i500);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${DEFS()}${b}</svg>`;
}

export function adminCards(d: CardDeps) {
  /** what each kind says, from the numbers as they are now (and nothing when a figure it needs is missing) */
  async function build(kind: CardKind): Promise<Made & { facts: Tile[] }> {
    if (kind === 'milestone') {
      const s = await d.stats();
      const total = s.people.total;
      if (total < 1) noFigure('There are no people yet, so there is no count to show.');
      const tiles: Tile[] = [];
      if (s.people.week > 0) tiles.push({ label: 'Joined this week', value: '+' + num(s.people.week) });
      if (s.rooms.week > 0) tiles.push({ label: 'Rooms this week', value: num(s.rooms.week) });
      if (s.results.week > 0) tiles.push({ label: 'Traders played this week', value: num(s.results.week) });
      return {
        spec: {
          kicker: 'Trading pass · milestone',
          eyebrow: 'The count so far',
          value: num(total),
          label: total === 1 ? 'trader' : 'traders',
          sub: ['Live paper-money trading battles,', 'hosted and broadcast.'],
          tiles,
          cta: 'Paper money. Real competition.',
        },
        facts: [{ label: 'Traders', value: num(total) }, ...tiles],
        caption: (link) =>
          `${num(total)} traders on EarnDuel${s.people.week > 0 ? ` (+${num(s.people.week)} this week)` : ''}. Live paper-money trading battles, hosted and broadcast. Join the next one: ${link}`,
      };
    }
    if (kind === 'week') {
      const s = await d.stats();
      if (s.rooms.week < 1) noFigure('No rooms were made in the last 7 days, so there is no week to show.');
      const tiles: Tile[] = [];
      if (s.people.week > 0) tiles.push({ label: 'New traders', value: '+' + num(s.people.week) });
      if (s.results.week > 0) tiles.push({ label: 'Traders played', value: num(s.results.week) });
      if (s.callouts.week > 0) tiles.push({ label: 'Callouts sent', value: num(s.callouts.week) });
      return {
        spec: {
          kicker: 'Trading pass · this week',
          eyebrow: 'The last 7 days',
          value: num(s.rooms.week),
          label: s.rooms.week === 1 ? 'battle hosted' : 'battles hosted',
          sub: ['This week on EarnDuel.'],
          tiles,
          cta: 'Host one. Take a seat.',
        },
        facts: [{ label: 'Battles hosted', value: num(s.rooms.week) }, ...tiles],
        caption: (link) =>
          `This week on EarnDuel: ${num(s.rooms.week)} battle${s.rooms.week === 1 ? '' : 's'} hosted${s.results.week > 0 ? `, ${num(s.results.week)} traders played` : ''}${s.people.week > 0 ? `, +${num(s.people.week)} new traders` : ''}. Take a seat: ${link}`,
      };
    }
    if (kind === 'top') {
      const since = d.clock() - 7 * 86_400_000;
      const res = (await d.db.execute(sql`
        select p.handle as handle, count(*)::int as n, (count(*) filter (where r.finish = 1))::int as wins
        from results r join profiles p on p.user_id = r.user_id
        where r.at >= ${since} and r.voided_at is null and p.privacy = 'public' and p.handle is not null
        group by 1 order by 2 desc, 3 desc, 1 limit 1`)) as unknown as {
        rows?: Array<{ handle: string; n: number; wins: number }>;
      };
      const top = (res.rows ?? (res as unknown as Array<{ handle: string; n: number; wins: number }>))[0];
      if (!top) return noFigure('No public trader has a scored result in the last 7 days.');
      const n = Number(top.n),
        wins = Number(top.wins);
      return {
        spec: {
          kicker: 'Trading pass · top trader',
          eyebrow: 'Most active this week',
          value: '@' + top.handle,
          label: `${n} battle${n === 1 ? '' : 's'} played`,
          sub: wins > 0 ? [`${wins} win${wins === 1 ? '' : 's'} this week`] : ['Showing up every day.'],
          tiles: [],
          cta: 'Beat the board.',
        },
        facts: [
          { label: 'Trader', value: '@' + top.handle },
          { label: 'Battles this week', value: String(n) },
          { label: 'Wins', value: String(wins) },
        ],
        caption: (link) =>
          `@${top.handle} was the most active trader on EarnDuel this week: ${n} battles${wins ? `, ${wins} wins` : ''}. Think you can beat them? ${link}`,
      };
    }
    /* press: the growth snapshot, only with figures we have */
    const [s, g] = await Promise.all([d.stats(), d.growth()]);
    const total = s.people.total;
    if (total < 1) noFigure('There are no people yet, so there is no snapshot to show.');
    const tiles: Tile[] = [];
    const joined30 = g.people.slice(-30).reduce((a, x) => a + x.joined, 0);
    if (joined30 > 0) tiles.push({ label: 'Joined, 30 days', value: '+' + num(joined30) });
    if (g.active.since && g.active.wau > 0) tiles.push({ label: 'Active, 7 days', value: num(g.active.wau) });
    const cohort = g.retention.find((c) => c.d7 != null && c.size >= 5);
    if (cohort) tiles.push({ label: 'Back within 7 days', value: `${cohort.d7}%` });
    if (s.broadcasts.minutes > 0)
      tiles.push({ label: 'Hours broadcast, month', value: num(Math.round(s.broadcasts.minutes / 60)) });
    if (s.rooms.week > 0) tiles.push({ label: 'Rooms, 7 days', value: num(s.rooms.week) });
    return {
      spec: {
        kicker: 'Trading pass · snapshot',
        eyebrow: 'People on EarnDuel',
        value: num(total),
        label: 'traders and growing',
        sub: [`${num(s.people.week)} joined in the last 7 days`],
        tiles,
        spark: g.people.map((x) => x.total),
        cta: 'Live paper-money trading battles.',
      },
      facts: [{ label: 'People', value: num(total) }, ...tiles],
      caption: (link) =>
        `EarnDuel: ${num(total)} traders, ${num(s.people.week)} joined this week${cohort ? `, ${cohort.d7}% back within a week` : ''}. Live paper-money trading battles. ${link}`,
    };
  }

  return {
    /** the card as a PNG with its caption and the figures on it */
    async make(kind: CardKind, size: CardSize): Promise<AdminCard> {
      const made = await build(kind);
      const link = `${d.appOrigin.replace(/\/$/, '')}/?src=card-${kind}`;
      const now = new Date(d.clock());
      const day = now.toISOString().slice(0, 10);
      const serial = `ED-${kind.slice(0, 2).toUpperCase()}-${day.replace(/-/g, '')}-${size[0]!.toUpperCase()}`;
      const svg = draw(made.spec, size, link, serial, day);
      const png = new Resvg(svg, {
        fitTo: { mode: 'original' },
        font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
      })
        .render()
        .asPng();
      const [width, height] = DIM[size];
      return {
        kind,
        size,
        width,
        height,
        png: png.toString('base64'),
        caption: made.caption(link),
        facts: made.facts,
        serial,
      };
    },
  };
}
export type AdminCards = ReturnType<typeof adminCards>;
