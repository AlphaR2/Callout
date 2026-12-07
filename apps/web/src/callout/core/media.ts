/**
 * The reel: full-screen calls and stories on one market, each with its own comments.
 * One item per screen. Swipe up for the next; the one on screen plays. A thin tape near the bottom of each slide
 * shows its latest comments, and tapping it opens the thread.
 * (Prototype: media.js. Its browse screen, the "Feed" with a stage, rows and tiles, is switched off in V10:
 * `paintMedia` returns at once, so only its data, its filters and its state are ported here, not its painting.)
 *
 * On the phone the reel fills the calls view. On wide layouts it takes the chart's place inside Trade while the
 * side panel stays (`MEDIA_ON()` tells Trade to stop drawing the chart).
 *
 * State lives in `REEL` (and `COM_UI` for the comments sheet). Every change ends with `emit('reel')`.
 */
import type { Call } from '../types/core';
import type { Pair } from '../types/market';
import type { Comment, CommentsState, MediaCategory, MediaFilter, MediaItem, MediaKind, ReelState, SlidePaint, TapeState } from '../types/media';
import { emit, on } from './bus';
import { AN, CALLS, initials, toLines, wordAt } from './calls';
import { clamp, short } from './format';
import { PAIRS, TF } from './market';
import { Player, canAuto } from './player';
import { shareCall } from './share';
import { ST } from './state';
import { every } from './timers';
import { openAnalyst, setTrade, tradeCall, tradeChart } from './trade';
import { UI, WIDE, go, openSheet, setRootClass } from './ui';
import { SEAMS } from '../seams';

/* ------------------------------------------------------------------ small helpers */

/**
 * The player, the caption clock and the order ticket were written for calls. A breakdown or a post has every field
 * they read (words, lines, length, audio), so it is handed to them as a call.
 */
export const asCall = (x: MediaItem): Call => x as unknown as Call;
/** Is this item one of the live calls (the very same object)? */
const isCall = (x: MediaItem): boolean => CALLS.includes(asCall(x));
/** Run after the current work, on the next animation frame (a short timeout where there are no frames). */
const later = (fn: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fn());
  else setTimeout(fn, 16);
};

/** What kind of thing an item is: `breakdown`, `post`, or `call` when it carries no `kind`. */
export const kindOf = (x: MediaItem): MediaKind => x.kind || 'call';

const VIEWS0: Record<number, number> = {};
/**
 * How many views an item shows. Made up, but fixed for each item:
 * `800 + ((id * 7919) mod 97) * 310 + (the analyst's followers in thousands) * 40`, rounded.
 */
export const views = (c: MediaItem): number =>
  SEAMS.calls
    ? c.listens /* with a server: the real plays (seams.ts), never a made-up count */
    : VIEWS0[c.id] ||
      (VIEWS0[c.id] = Math.round(800 + ((c.id * 7919) % 97) * 310 + (AN[c.a] ? parseFloat(AN[c.a].fol) * 40 : 0)));

/** The two letters on an item's disc: `YU` for you, otherwise the analyst's initials. */
export const ini = (c: MediaItem): string => (c.a === 'you' ? 'YU' : initials(c.A.name));

/** A count in short: 22740 → '22.7K', 3000 → '3K', 950 → '950'. */
export const vfmt = (n: number): string => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : String(n));

/* ------------------------------------------------------------------ the items */

/** The built-in breakdowns of each market, by symbol. Filled the first time `extras(pair)` is asked. */
export const EXTRA: Record<string, MediaItem[]> = {};

/**
 * Each market also has three breakdown stories that are not trade calls: a weekly read (1D), three things to watch
 * (4H) and a "waiting for the break" note (1H). They are written around the price at the moment they are first
 * built (support 3.5% below, resistance 4% above), spoken by three different analysts, and then kept.
 */
export function extras(p: Pair): MediaItem[] {
  if (SEAMS.calls && !SEAMS.preview)
    return []; /* with a server: no template stories in made-up analysts' names; preview: his (seams.ts) */
  if (EXTRA[p.s]) return EXTRA[p.s];
  const ks = Object.keys(AN).filter((k) => k !== 'you'), px = p.price, lo = short(px * .965), hi = short(px * 1.04), out: MediaItem[] = [];
  const T = [
    (): string => `My weekly read on ${p.name}. Price is sitting near ${short(px)}. The level I care about below is ${lo}, and above it is ${hi}. Until one of those breaks I treat this as a range and size down.`,
    (): string => `Three things I watch on ${p.name} this week: funding, the ${lo} support, and whether buyers defend the daily open. If all three hold I lean long. If ${lo} goes, I step aside.`,
    (): string => `Quick one on ${p.name}. Volume has dried up into this move, which usually means a bigger candle is coming. I am not guessing the direction. I am waiting for a close outside ${lo} to ${hi}.`,
  ];
  for (let i = 0; i < 3; i++) {
    const a = ks[(p.s.charCodeAt(0) + i * 3) % ks.length], words = T[i]().split(/\s+/);
    out.push({
      id: 9000 + p.s.charCodeAt(0) * 10 + i, a, A: AN[a], pair: p, side: null, tf: (['1D', '4H', '1H'] as const)[i], kind: 'breakdown',
      title: [`Weekly read on ${p.s}`, `3 things I watch on ${p.s}`, `${p.s}: waiting for the break`][i],
      words, lines: toLines(words), dur: Math.max(8, words.length * .42 + 2), t0: Date.now() - (i + 1) * (5 + i * 9) * 36e5, listens: 0, copies: 0,
    });
  }
  return (EXTRA[p.s] = out);
}

/**
 * Everything on one market, in feed order: published posts first, then its calls (open ones first, then newest
 * first), then its three breakdowns. The calls are the objects of `CALLS` themselves.
 */
export function items(p: Pair): MediaItem[] {
  const cs = CALLS.filter((c) => c.pair === p).sort((x, y) => (Number(y.status === 'open') - Number(x.status === 'open')) || y.t0 - x.t0);
  return (ST.posts.filter((x) => x.item.pair === p).map((x) => x.item) as MediaItem[]).concat(cs, extras(p));
}

/** An item's headline: its own title, or its first eight words (trailing punctuation dropped) and an ellipsis. */
export const titleOf = (c: MediaItem): string => c.title || c.words.slice(0, 8).join(' ').replace(/[,.—-]+$/, '') + '…';

/**
 * The faint price line behind a slide: the last 60 one-hour candles of the pair, scaled into a `w` by `h` box
 * (4 px of air above and below). Returns the `points` of an SVG polyline.
 */
export function spark(p: Pair, w: number, h: number): string {
  const cs = p.get('1H').c.slice(-60), hi = Math.max(...cs.map((x) => x.h)), lo = Math.min(...cs.map((x) => x.l)),
    y = (v: number): number => h - 4 - (v - lo) / (hi - lo || 1) * (h - 8);
  return cs.map((c, i) => `${(i / (cs.length - 1) * w).toFixed(1)},${y(c.c).toFixed(1)}`).join(' ');
}

/* ------------------------------------------------------------------ state, pool and filters */

/** The reel's state. See `ReelState` for every field. */
export const REEL: ReelState = { SCOPE: null, OPEN: false, PM: false, FILT: 'all|all', CATF: 'all', SUBF: 'all', HERO: null, RL: [], RI: 0, rKey: '', tapeI: 0, gen: 0, top: 0 };

/** Does the reel cover the Trade chart? (The calls view on a wide layout.) */
const active = (): boolean => UI.view === 'calls' && WIDE();
/** True while the reel has taken the chart's place: the calls view on a wide layout. Trade stops drawing its chart then. */
export const MEDIA_ON = (): boolean => active();

/** Published posts that are prediction stories. They belong to no coin. */
export const predPosts = (): MediaItem[] => ST.posts.filter((x) => x.src && x.src.k === 'pred').map((x) => x.item) as MediaItem[];
/** Every item there is: each market's `items`, market by market, then the prediction stories. */
export const all = (): MediaItem[] => PAIRS.flatMap((p) => items(p)).concat(predPosts());

/** The filters, two levels: markets first, then what is inside one. The last four are not connected yet ("soon"). */
export const FCATS: MediaCategory[] = [['all', 'All'], ['fol', 'Following'], ['crypto', 'Crypto'], ['pred', 'Predictions'], ['rwa', 'RWA', 1], ['eq', 'Equities', 1], ['fx', 'FX', 1], ['cmd', 'Commodities', 1]];
/** Is this item about one of the listed coins? */
export const isCoin = (x: MediaItem): boolean => PAIRS.includes(x.pair);

/**
 * The items the reel may show. With a market in scope (always, once the reel was opened): that market's items,
 * posts last, open calls first. Without one, the filter decides: everything, analysts you follow (and you),
 * the coins (one coin when a coin filter is set), prediction stories, or nothing for the filters marked "soon".
 */
export const pool = (): MediaItem[] => {
  const { SCOPE, CATF, SUBF } = REEL;
  return SCOPE ? all().filter((x) => x.pair === SCOPE).sort((x, y) => (Number(x.kind === 'post') - Number(y.kind === 'post')) || (Number(y.status === 'open') - Number(x.status === 'open')))
    : CATF === 'all' ? all()
    : CATF === 'fol' ? all().filter((x) => x.a === 'you' || ST.follows.has(x.a))
    : CATF === 'crypto' ? all().filter((x) => isCoin(x) && (SUBF === 'all' || x.pair.s === SUBF))
    : CATF === 'pred' ? predPosts() : [];
};

/** What to say when the current filter matches nothing. */
export const emptyMsg = (): string => {
  const { CATF } = REEL;
  return CATF === 'pred' ? 'No prediction stories yet. Make one in Studio from a prediction market and it shows here.'
    : CATF === 'rwa' ? 'Real world assets are not connected yet. Real estate content will show here.'
    : CATF === 'eq' || CATF === 'fx' || CATF === 'cmd' ? `${(FCATS.find((f) => f[0] === CATF) as MediaCategory)[1]} are not connected yet. Their content will show here.`
    : CATF === 'fol' ? 'Nothing from analysts you follow yet.' : 'Nothing here yet.';
};

/**
 * Pick a filter. `setFilter('crypto')` picks a top-level filter and clears the coin filter;
 * `setFilter('crypto', 'SOL')` also picks a coin. Emits `reel`. (Prototype: the click handlers of `bindF`.)
 */
export function setFilter(cat: MediaFilter, sub = 'all'): void {
  REEL.CATF = cat;
  REEL.SUBF = sub;
  REEL.FILT = cat + '|' + sub;
  emit('reel');
}

/** The item with this id (a number, or the same number as text), or undefined. */
export const find = (id: number | string): MediaItem | undefined => all().find((q) => String(q.id) === String(id));

/**
 * Make an item the one Trade follows: switch the Trade market and candle length to the item's when they differ,
 * pin it when it is a live call, and load it in the player. With `play`, start it. Emits `reel`.
 */
export function setHero(c: MediaItem, play: boolean): void {
  REEL.HERO = c;
  if ((PAIRS.includes(c.pair) && c.pair !== ST.pair) || (TF[c.tf] && c.tf !== ST.tf)) setTrade(c.pair, TF[c.tf] ? c.tf : ST.tf);
  if (isCall(c)) ST.pinned = asCall(c);
  Player.load(asCall(c));
  if (play) { ST.started = true; ST.wantPlay = true; Player.play(); }
  emit('reel');
}

/* ------------------------------------------------------------------ the scroller */

/* The reel is a scroll-snap pager: which slide is "on screen" is the scroll position divided by the slide height.
   The `<Reel>` component hands its scroller element in with `reelMount`. While there is none, or it has no size
   yet (hidden, or not laid out), the position is kept in `REEL.top` alone, so every rule below still works. */
let S: HTMLElement | null = null;
/** The list whose slides are in the scroller right now. */
let shown: MediaItem[] | null = null;
/** A jump was asked for while the scroller was not ready; `reelMount` performs it. */
let jump = false;
const ready = (): boolean => !!S && S.clientHeight > 0 && shown === REEL.RL;
/** Where the scroller is, as a slide index. */
function at(): number {
  if (S && ready() && !jump) REEL.top = Math.round(S.scrollTop / S.clientHeight);
  return REEL.top;
}
/** Put slide `i` on screen. */
function scrollToSlide(i: number): void {
  REEL.top = i;
  if (S && ready()) { S.scrollTop = i * S.clientHeight; jump = false; } else jump = true;
}
/**
 * The `<Reel>` component calls this after every render with its scroller element (`#reelS`) and the list it just
 * rendered. A jump that was waiting for the slides to exist happens here.
 */
export function reelMount(el: HTMLElement | null, list: MediaItem[] | null = null): void {
  S = el;
  shown = el ? list : null;
  if (S && jump && ready()) { S.scrollTop = REEL.top * S.clientHeight; jump = false; }
}
/** The `<Reel>` component calls this when it goes away. Ignored if another scroller has taken over since. */
export function reelUnmount(el: HTMLElement | null): void {
  if (S === el) { S = null; shown = null; }
}

/* ------------------------------------------------------------------ the reel */

/**
 * Runs on every view and layout change. Marks the app root (`pmedia`: the reel is full screen on the phone;
 * `watching`: the reel is on), and while the calls view is on: scopes the reel to the Trade market, rebuilds it
 * and picks the slide on screen. On a wide layout it also stops the Trade chart and, the first time (or when the
 * followed item is gone), follows whatever is playing, else the most viewed item of all.
 */
export function sync(): void {
  REEL.PM = !WIDE();
  const w = WIDE(), onNow = UI.view === 'calls';
  setRootClass('pmedia', REEL.PM && !w && onNow);
  setRootClass('watching', onNow && (w || REEL.OPEN));
  if (w && onNow) {
    if (tradeChart) tradeChart.visible = false;
    if (!REEL.HERO || !all().includes(REEL.HERO)) {
      const A = all(), pc = Player.call as MediaItem | null,
        c = pc && Player.playing && A.includes(pc) ? pc : A.sort((x, y) => views(y) - views(x))[0];
      if (c) setHero(c, false);
    }
    emit('side');
  }
  if (onNow) REEL.SCOPE = ST.pair;
  if (onNow) { buildReel(); REEL.RI = -1; later(reelPick); }
  emit('reel');
}

/**
 * Build the list of slides from `pool()`: most viewed first, then newest. Nothing happens while the list is the
 * same as last time (same filter, same ids); otherwise the list is replaced, the scroller goes back to the top,
 * every ticker starts over and the slide on screen is picked on the next frame. Emits `reel`.
 */
let builtFor = '';
export function buildReel(): void {
  const L = pool().sort((x, y) => (views(y) - views(x)) || y.t0 - x.t0), k = REEL.FILT + '|' + L.map((x) => x.id).join(',');
  if (k === REEL.rKey) { emit('reel'); return; }
  /* the order moves while someone watches (views change, a call is posted or settles): the slide being watched stays on
     screen and keeps playing, at its new place; only a new filter or market, or an item that is gone, goes back to the top */
  const scope = (REEL.SCOPE ? REEL.SCOPE.s : '') + '|' + REEL.FILT,
    cur = REEL.RI >= 0 && scope === builtFor ? REEL.RL[REEL.RI] : null,
    keep = cur ? L.findIndex((x) => x.id === cur.id) : -1;
  REEL.rKey = k;
  builtFor = scope;
  REEL.RL = L;
  REEL.gen++;
  for (const id in TAPE) delete TAPE[id];
  for (const id in PAINT) delete PAINT[id];
  if (keep >= 0) {
    scrollToSlide(keep);
    REEL.RI = keep;
  } else {
    scrollToSlide(0);
    REEL.RI = -1;
  }
  emit('reel');
  later(reelPick);
}

/**
 * Work out which slide is on screen and, when it changed, make it the current one: pin it if it is a live call,
 * on wide layouts make Trade follow it (market included), load it in the player, and play it if you have already
 * started playback once (or autoplay is allowed). Emits `reel`. Only while the calls view is on.
 */
export function reelPick(): void {
  if (!REEL.RL.length || UI.view !== 'calls') return;
  const i = clamp(at(), 0, REEL.RL.length - 1);
  if (i === REEL.RI) return;
  REEL.RI = i;
  REEL.tapeI = 0;
  const x = REEL.RL[i];
  if (isCall(x)) ST.pinned = asCall(x);
  if (WIDE()) {
    REEL.HERO = x;
    if (PAIRS.includes(x.pair) && x.pair !== ST.pair) setTrade(x.pair, TF[x.tf] ? x.tf : ST.tf);
    emit('side');
  }
  Player.load(asCall(x));
  if (ST.started || canAuto()) { ST.started = true; Player.play(); }
  paintReel();
  emit('reel');
}

/**
 * What the player last painted on each slide, by item id (see `SlidePaint`). Only the slide on screen is repainted;
 * the others keep what they had. Emptied whenever the reel is rebuilt.
 */
export const PAINT: Record<number, SlidePaint> = {};

/**
 * Paint the slide on screen from the player: playing or not, the mark over the disc, the progress bar, and the
 * caption line with the words spoken so far. Runs on every player event and clock tick (`player`, `ptick`) and
 * after every pick; emits `reel` only when something on the slide changed. Only while the calls view is on.
 */
export function paintReel(): void {
  if (UI.view !== 'calls' || REEL.RI < 0) return;
  const x = REEL.RL[REEL.RI];
  if (!x) return;
  const mine = Player.call === asCall(x), t = mine ? Player.t : 0, pl = mine && Player.playing;
  const wi = mine && (pl || t > 0) ? wordAt(asCall(x), t) : -1,
    l = (wi < 0 ? x.lines[0] : x.lines.find((q) => wi >= q.s && wi < q.e) || x.lines[0]) || { s: 0, e: 0 };
  const p: SlidePaint = { pl, icon: pl ? '' : mine && Player.ended ? 'replay' : 'play', w: (clamp(t / x.dur, 0, 1) * 100).toFixed(1) + '%', wi, s: l.s, e: l.e };
  const was = PAINT[x.id];
  if (was && was.pl === p.pl && was.icon === p.icon && was.w === p.w && was.wi === p.wi && was.s === p.s && was.e === p.e) return;
  PAINT[x.id] = p;
  emit('reel');
}

/**
 * Open the reel on one item: switch to the calls view if it is not showing, scope the reel to the item's market,
 * rebuild it, and on the next frame scroll to the item and make it the current slide.
 * (The prototype's callers did `go('calls')` themselves first; calling it again here changes nothing.)
 */
export function reelTo(x: MediaItem): void {
  if (UI.view !== 'calls') go('calls');
  REEL.rKey = '';
  REEL.SCOPE = x.pair || ST.pair;
  buildReel();
  const i = REEL.RL.indexOf(x);
  if (i >= 0) later(() => { scrollToSlide(i); REEL.RI = -1; reelPick(); });
}

/** Open the reel on a market, at its first item (a post, else its newest open call, else its first breakdown). */
export function mediaShow(p: Pair): void {
  const x = items(p)[0];
  REEL.PM = !WIDE();
  go('calls');
  sync();
  if (x) reelTo(x);
}

/** A tap on a slide, away from its buttons: play it, or pause and resume it when it is the one loaded. */
export function reelTap(x: MediaItem): void {
  if (Player.call !== asCall(x)) { Player.load(asCall(x)); ST.started = true; Player.play(); }
  else { ST.started = true; Player.toggle(); }
}

/** The four actions on a slide, by the `data-a` of the button. */
export type ReelAction = 'prof' | 'copy' | 'com' | 'share';
/**
 * A tap on one of a slide's buttons. `prof`: the analyst's page (the You tab for your own call). `copy`: the order
 * ticket, filled from the call. `com`: the comments sheet. `share`: the share sheet.
 */
export function reelAct(x: MediaItem, a: ReelAction | string): void {
  if (a === 'prof') { if (x.a === 'you') go('you'); else openAnalyst(x.a); }
  else if (a === 'copy') tradeCall(asCall(x));
  else if (a === 'com') openCom(x);
  else if (a === 'share') shareCall(asCall(x));
}

/* ------------------------------------------------------------------ comments */

/** The handles the seed comments are signed with. */
export const NAMES = ['kemi', 'tunde_fx', 'leo', 'dami', 'zara.btc', 'yuki', 'ola', 'femi', 'marta', 'dex', 'ngozi', 'sami'];
/** What the seed comments say, by the item's side (`none` for a breakdown). */
export const SAY: Record<'long' | 'short' | 'none', string[]> = {
  long: ['entry looks clean', 'what is the invalidation on this?', 'copied, stop under the low', 'been waiting for this level', 'size small, this is a scalp', 'that wick says buyers are here'],
  short: ['fading this with you', 'funding is hot, makes sense', 'where do you take profit?', 'risky but the chart agrees', 'short squeeze incoming? careful', 'copied half size'],
  none: ['saved this one', 'great breakdown', 'what timeframe do you use?', 'this aged well', 'more of these please', 'clear as always'],
};
/** The comments of each item, by item id. Filled the first time `comOf(item)` is asked. */
export const COM: Record<number, Comment[]> = {};

/**
 * The comments on an item, oldest first. The first call seeds them: `4 + (id * 7) mod 7` comments (so four), whose
 * author is `NAMES[(id * 3 + i * 5) mod 12]` and whose text is the `(id + i * 2) mod 6`-th line for the item's side,
 * spread evenly over the time since the item was posted. A post starts with none. Later calls return the same array.
 */
export function comOf(x: MediaItem): Comment[] {
  if (SEAMS.calls)
    return SEAMS.calls.comments(x); /* with a server: real people's comments only, none made up (seams.ts) */
  if (COM[x.id]) return COM[x.id];
  if (x.kind === 'post') return (COM[x.id] = []);
  const L = SAY[x.side || 'none'], n = 4 + (x.id * 7) % 7, out: Comment[] = [];
  for (let i = 0; i < n; i++) out.push({ h: NAMES[(x.id * 3 + i * 5) % NAMES.length], txt: L[(x.id + i * 2) % L.length], t: x.t0 + (i + 1) * (Date.now() - x.t0) / (n + 2) });
  return (COM[x.id] = out);
}

/** An item's view count as shown on its slide, e.g. '22.7K'. */
export const vcOf = (x: MediaItem): string => vfmt(views(x));

/**
 * What the comment ticker of each slide shows, by item id. An item that is not here shows its latest comment.
 * (The prototype kept this in the page.) Emptied whenever the reel is rebuilt.
 */
export const TAPE: Record<number, TapeState> = {};
/** The comment on an item's ticker right now, or undefined when it has no comments. */
export const tapeOf = (x: MediaItem): Comment | undefined => (TAPE[x.id] ? TAPE[x.id].m : comOf(x).slice(-1)[0]);

/**
 * Roll the ticker of the slide on screen to the comment before the one it shows (after the oldest comes the latest
 * again). Nothing happens outside the calls view or when the item has fewer than two comments. Emits `reel`.
 * `init()` runs this every 3.2 seconds.
 */
export function tapeStep(): void {
  if (UI.view !== 'calls' || REEL.RI < 0) return;
  const x = REEL.RL[REEL.RI];
  if (!x) return;
  const C = comOf(x);
  if (C.length < 2) return;
  REEL.tapeI = (REEL.tapeI + 1) % C.length;
  TAPE[x.id] = { m: C[C.length - 1 - REEL.tapeI], n: (TAPE[x.id] ? TAPE[x.id].n : 0) + 1 };
  emit('reel');
}

/** State of the comments sheet: which item it is showing. */
export const COM_UI: CommentsState = { item: null };

/** After the comments were drawn, the item's slide (if it is in the reel) shows the latest comment on its ticker. */
function tapeLatest(x: MediaItem): void {
  const C = comOf(x);
  if (C.length && REEL.RL.includes(x)) TAPE[x.id] = { m: C[C.length - 1], n: TAPE[x.id] ? TAPE[x.id].n : 0 };
}

/** Open the comments sheet (`shCom`) on an item. */
export function openCom(x: MediaItem): void {
  COM_UI.item = x;
  tapeLatest(x);
  emit('reel');
  openSheet('shCom');
}

/**
 * Post your comment on the item the comments sheet is showing. The text is trimmed; empty text does nothing.
 * The comment is signed `you`, goes to the end of the list, and shows on the slide's ticker. Emits `reel`.
 * @returns true when a comment was added.
 */
export function postComment(txt: string): boolean {
  const x = COM_UI.item, v = txt.trim();
  if (!x || !v) return false;
  if (SEAMS.calls) {
    SEAMS.calls.comment(x, v);
    return true;
  } /* the server keeps it; it shows once kept (seams.ts) */
  comOf(x).push({ h: 'you', txt: v, t: Date.now() });
  tapeLatest(x);
  emit('reel');
  return true;
}

/* ------------------------------------------------------------------ start-up */

let started = false;
/**
 * Subscribe the reel to the app: `sync()` on every view and layout change; a rebuild when a call is posted
 * (`calls`) so the reel picks it up; on wide layouts, whatever starts playing while the reel is on becomes the
 * item Trade follows; the slide on screen follows the player (`ptick`, `player`); and the comment ticker rolls
 * every 3.2 seconds.
 */
export function init(): void {
  if (started) return;
  started = true;
  on('view', sync);
  on('mode', sync);
  on('calls', () => { REEL.rKey = ''; if (UI.view === 'calls') buildReel(); });
  on('player', () => {
    if (!active()) return;
    const c = Player.call as MediaItem | null;
    if (WIDE() && c && c !== REEL.HERO && all().includes(c)) REEL.HERO = c;
  });
  on('ptick', paintReel);
  on('player', paintReel);
  every(3200, tapeStep);
}
