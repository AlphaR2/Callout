/**
 * The reel: full-screen calls and stories on one market, each with its own comments.
 * (Prototype: media.js.) All prices are in US dollars and all times are Unix epoch milliseconds.
 *
 * A reel slide is a `MediaItem`. Three kinds of thing can be one:
 * - a **call** (`Call` from types/core): an analyst's trade idea with an entry, a target and a stop;
 * - a **breakdown**: a built-in story about a market that is not a trade (no side, no levels). Every market has three;
 * - a **post**: a story published from outside the calls list (`ST.posts`). Only the out-of-scope Studio creates
 *   these, so there are none in the library, but a post in `ST.posts` would show.
 */
import type { Analyst, CallLine, CallStatus, Side } from './core';
import type { Pair, Timeframe } from './market';

/** What a reel slide is: a trade call, a built-in breakdown story, or a published post. See `kindOf` in core/media. */
export type MediaKind = 'call' | 'breakdown' | 'post';

/**
 * One slide of the reel. A `Call` is a valid `MediaItem` as it is (the very same object is used, so pinning a slide
 * pins the call); breakdowns and posts carry the same fields minus the trade levels.
 * The call player plays any of them: it only needs `words`, `lines`, `dur` and the audio fields.
 */
export interface MediaItem {
  /**
   * Unique number. Calls use their own `Call.id` (1, 2, 3, ...). Breakdowns use
   * `9000 + (char code of the first letter of the symbol) * 10 + n`, n = 0, 1, 2 (BTC: 9660, 9661, 9662).
   * The view count and the seed comments are derived from this number, so they never change for an item.
   */
  id: number;
  /** Analyst key (`Analyst.key`): who is speaking. `you` for your own call. */
  a: string;
  /** The analyst (`AN[a]`). Their colour tints the slide and their initials are on the disc. */
  A: Analyst;
  /** The market the item is about. The reel shows the items of one market at a time. */
  pair: Pair;
  /** Direction of the trade for a call. Null for a breakdown: it is not a trade, so it has no levels and cannot be copied. */
  side: Side | null;
  /** The timeframe the analyst is reading, shown in the slide's label (`BTC/USDT · 4H`). */
  tf: Timeframe;
  /** `breakdown` or `post`. Absent on a call. Use `kindOf(item)` to get a `MediaKind` for any item. */
  kind?: Exclude<MediaKind, 'call'>;
  /** The headline. Breakdowns and posts have one; a call has none and shows its first eight words (see `titleOf`). */
  title?: string;
  /** The script, one word per entry. The caption lights one word at a time while the item plays. */
  words: string[];
  /** `words` grouped into caption lines (see `toLines` in core/calls). One line is on screen at a time. */
  lines: CallLine[];
  /** Playback length in seconds. For a breakdown: `max(8, words * 0.42 + 2)`. */
  dur: number;
  /** When it was posted, epoch ms. Breakdowns are dated 5, 28 and 69 hours before the first time they are built. */
  t0: number;
  /** How many times it was played in this session (each item counts once). */
  listens: number;
  /** How many paper positions were opened from it in this session. Always 0 for a breakdown. */
  copies: number;
  /** Entry price of the call. Absent on a breakdown. */
  entry?: number;
  /** Take-profit price of the call. Absent on a breakdown. */
  tp?: number;
  /** Stop-loss price of the call. Absent on a breakdown. */
  sl?: number;
  /** Where the call stands. Only an `open` call can be copied. Absent on a breakdown. */
  status?: CallStatus;
  /** URL of the recorded voice clip. Null or absent when there is none (breakdowns play captions only). */
  audio?: string | null;
  /** A clip recorded in this session, as raw encoded audio bytes. Only on calls you posted with the microphone. */
  audioBuf?: ArrayBuffer | null;
  /** Set by the player the first time the item is played, so `listens` goes up only once. */
  heard?: boolean;
  /** Caption timing cache filled by `wordAt` (see `Call.cum`). */
  cum?: number[];
  /** Caption timing cache filled by `wordAt` (see `Call.tot`). */
  tot?: number;
}

/** One comment on a reel item. */
export interface Comment {
  /** Handle of the author without the @, e.g. `kemi`. `you` for a comment you wrote. */
  h: string;
  /** The comment text, as typed. */
  txt: string;
  /** When it was written, epoch ms. Seed comments are spread evenly between the item's `t0` and the first time they are read. */
  t: number;
}

/**
 * A top-level feed filter: `all` everything, `fol` analysts you follow (and you), `crypto` the listed coins,
 * `pred` prediction stories. `rwa`, `eq`, `fx` and `cmd` (real world assets, equities, FX, commodities) are
 * marked "soon" and match nothing yet.
 */
export type MediaFilter = 'all' | 'fol' | 'crypto' | 'pred' | 'rwa' | 'eq' | 'fx' | 'cmd';

/** One row of the filter list `FCATS`: the filter key, its label, and 1 when it is not connected yet ("soon"). */
export type MediaCategory = [key: MediaFilter, label: string, soon?: 1];

/** What the comment ticker of one slide is showing. Absent for a slide whose ticker has not moved: it shows the latest comment. */
export interface TapeState {
  /** The comment on the ticker. */
  m: Comment;
  /** How many times the ticker has rolled since the reel was built. 0: no entrance animation has played. Each roll replays it. */
  n: number;
}

/**
 * What the player last painted on one slide: whether it is playing, how far it is, and which words are lit.
 * Only the slide on screen follows the player. A slide that scrolls away keeps its last paint until it is on
 * screen again or the reel is rebuilt (the prototype kept this in the page); a slide that was never on screen has none.
 */
export interface SlidePaint {
  /** True while this slide is the one playing. */
  pl: boolean;
  /** The mark over the caller's disc: `play` when paused or not started, `replay` when it played to the end, '' (none) while playing. */
  icon: '' | 'play' | 'replay';
  /** Width of the progress bar as a CSS percentage with one decimal, e.g. `42.5%`. */
  w: string;
  /** Index in `words` of the word being spoken, or -1 before the item has started. Words up to and including it are lit. */
  wi: number;
  /** The caption line on screen: index of its first word. */
  s: number;
  /** The caption line on screen: index one past its last word. */
  e: number;
}

/**
 * The reel's state: the one mutable object `REEL` in core/media. Field names are the prototype's variable names.
 * Change it through the functions of core/media; every change is announced with the `reel` event.
 */
export interface ReelState {
  /** The market the reel is showing, or null before the reel was first opened. Set to the Trade market when the calls view opens, and to the item's market by `reelTo`. */
  SCOPE: Pair | null;
  /** A leftover of the old phone grid ("an item is open"). Nothing sets it in V10; always false. */
  OPEN: boolean;
  /** Phone mode: true when the layout is the phone layout. Refreshed by `sync()`. */
  PM: boolean;
  /** The filter pair as one string, `CATF + '|' + SUBF`, e.g. `crypto|SOL`. Part of the reel's rebuild key. */
  FILT: string;
  /** The top-level filter. Only used when `SCOPE` is null. */
  CATF: MediaFilter;
  /** The coin filter inside `crypto`: a symbol, or `all`. */
  SUBF: string;
  /** Wide layouts: the item the Trade side panel follows (the slide on screen, or whatever started playing). Null before the first visit. */
  HERO: MediaItem | null;
  /** The slides, in order: most viewed first, then newest. Replaced (a new array) every time the reel is rebuilt. */
  RL: MediaItem[];
  /** Index in `RL` of the slide on screen. -1 right after a rebuild, until the first pick. */
  RI: number;
  /** The rebuild key: `FILT` plus the ids of the slides. `buildReel` does nothing while it stays the same; '' forces a rebuild. */
  rKey: string;
  /** How far the comment ticker of the current slide has rolled: it shows the comment `tapeI` places before the latest. Back to 0 on every slide change. */
  tapeI: number;
  /** Counts rebuilds, starting at 0 (never built). Slides are keyed by it, so a rebuild starts every slide afresh. */
  gen: number;
  /** Where the scroller is, as a slide index. Follows the real scroll position while the reel is on screen; set directly by a jump. */
  top: number;
}

/** State of the comments sheet (`COM_UI` in core/media). */
export interface CommentsState {
  /** The item whose comments the sheet shows, or null before it was first opened. Set by `openCom`. */
  item: MediaItem | null;
}
