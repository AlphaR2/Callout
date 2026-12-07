/**
 * Where the main app plugs its server in (the integration guide, section 5: "keep the exported names and types, replace
 * what is behind them"). Each seam is empty until the app sets it: then the library runs on its own simulation, as in
 * its tests and the parity build. When a seam is set, the functions behind it ask the server and show its answer.
 * (Added by the main app, not part of the prototype: see docs/CALLOUT.md.)
 */
import type { ReactNode } from 'react';
import type {
  AnalystRecord,
  BrainReply,
  BrainStep,
  Call,
  ClosedTrade,
  CloseReason,
  Friend,
  OpenPosInput,
  Position,
  RecorderResult,
} from './types/core';
import type { CallPool, PoolSide } from './types/coins';
import type { Timeframe } from './types/market';
import type { Comment, MediaItem } from './types/media';
import type { BoutCreateOptions } from './types/bouts';
import type { Alert, AlertRule } from './types/alerts';
import type { ChatShow, Market, MarketSide } from './types/predictions';
import type { BestWeek, BoardPerson, Rating, SeasonInfo } from './types/edge';

/** Account, positions, history (seam 2): the server opens, closes and resets; its numbers are the only ones shown. */
export interface PositionsSeam {
  /** Open a position at the market. Resolves with it once the server has filled it, or null when the server refused
   *  (the seam has already said why). */
  open(o: OpenPosInput): Promise<Position | null>;
  /** Close a position at the market. Resolves with the closed trade once filled, or null when refused. */
  close(p: Position, why: CloseReason): Promise<ClosedTrade | null>;
  /** Move a position's take and stop (null removes one). Resolves true once saved. */
  brackets(p: Position, tp: number | null, sl: number | null): Promise<boolean>;
  /** Back to $10,000 with no trades and no history. Resolves true once done. */
  reset(): Promise<boolean>;
}

/** Edge, Rating, season points, boards and coins (seam 4): worked out on the server; these only read its answers. */
export interface PointsSeam {
  /** your Rating */
  rating(): Rating;
  /** the season now (Callout Season 1 onwards; 0 before it) */
  season(): SeasonInfo;
  /** your season points, and your place on the Season board (0 when not on it) */
  seasonPoints(): number;
  seasonRank(): number;
  /** everyone on the boards, with their Rating and season points */
  board(): BoardPerson[];
  /** today's scored slots used (UTC day) */
  today(): { calls: number; bouts: number };
  /** the daily bonus: taken today, what it pays, take it */
  dailyDone(): boolean;
  dailyAmt(): number;
  claimDaily(): void;
  /** buy from the shop */
  buy(k: string): void;
  /** his best-week card: the best last seven days of a ranked analyst (key: their handle), or null */
  bestWeek(): BestWeek | null;
}

/** Bouts (seam 5): since 28 Nov 2026 made and played on EarnDuel's own screens (its setup with the drum, passes, lobby
 *  with the door, console, the guest's seat check and desk, watch page, result), with his mechanics on the server (Edge,
 *  coins). His You keeps the list; these move you there. */
export interface BoutsSeam {
  /** open EarnDuel's setup: a bout, or (solo) a field of one; `rematch` (a finished bout's id) prefills it with that bout's field and people */
  setup(solo: boolean, rematch?: string): void;
  /** go to your bout: its console (you made it) or your pass (you play in it) */
  enter(): void;
  /** answer an invite (his invite id): Accept opens your pass (boarding pass, seat check, the door); Decline leaves it */
  reply(id: number, accept: boolean): void;
  /** an answer on its way to the server, for "Joining…" and "Declining…" */
  pending(): BoutPending | null;
  /** true once the server's first answer is in */
  loaded(): boolean;
}

/** An answer on its way to the server (`id`: the invite's). */
export interface BoutPending {
  k: 'reply';
  id: number;
  accept: boolean;
}

/** Your camera and microphone in a bout (EarnDuel's seat camera: manual on and off, both off at the start; the other
 *  players in the bout see and hear you; viewers never do, as EarnDuel's broadcast rule). */
export interface CameraSeam {
  /** `down`: video is not available (not set up on this server, or it could not connect) */
  state(): { ready: boolean; cam: boolean; mic: boolean; down?: boolean };
  /** true while this seat's camera is on (yours included): its tile shows `<video data-cam={seat}>` */
  live(seat: string): boolean;
  toggleCam(): void;
  toggleMic(): void;
}

/** Alerts (seam 8): set and removed on the server, which checks them; a fired one is shown through his `alertFire`. */
export interface AlertsSeam {
  /** keep `a` (already in his list) on the server; resolves false when the server refused it (the seam has said why) */
  add(a: Alert, rule: AlertRule): Promise<boolean>;
  remove(id: number): void;
}

/** Saved settings (seam 8): his `store` on the person's profile. */
export interface StoreSeam {
  get(k: string): unknown;
  set(k: string, v: unknown): void;
}

/** Analysts' calls (seam 3): the server posts, settles and pays them; these only ask it and read its answers. */
export interface CallsSeam {
  /** whether you may post calls (an admin gave you the analyst badge) */
  canPost(): boolean;
  /** Post a call from your open position with your thesis and recording. Resolves with the call once the server has it,
   *  or null when it refused (the seam has already said why). */
  post(o: {
    pos: Position;
    tf: Timeframe;
    text: string;
    rec: RecorderResult | null;
    stake: number;
  }): Promise<Call | null>;
  /** the words the server hears in a recording (the phone's own recogniser often hears none); null when none */
  transcribe?(rec: RecorderResult): Promise<string | null>;
  /** close your call at the market */
  close(c: Call): void;
  /** you played a call (the server counts each person once) */
  listen(c: Call): void;
  /** follow or unfollow an analyst (a real follow) */
  follow(k: string, on: boolean): void;
  /** a call's back / fade pool as the server keeps it */
  pool(c: Call): CallPool;
  /** back or fade a call */
  poolBet(c: Call, side: PoolSide, amt: number): void;
  /** an analyst's record and Rating, from the server (null until known) */
  record(k: string): AnalystRecord | null;
  rating(k: string): Rating | null;
  /** your stake on your own call and what it paid, from the server */
  paid(c: Call): { stake: number; paid: number | null } | null;
  /** the comments under a call (real people only; loaded when first asked, then the reel is told) */
  comments(x: MediaItem): Comment[];
  /** post your comment under a call */
  comment(x: MediaItem, text: string): void;
  /** the main app: "Make it a market" on your own open call (a USDC question and its coin twin; the house seeds it).
   *  Offered only while the server has USDC questions on. */
  canMakeMarket?(c: Call): boolean;
  makeMarket?(c: Call): void;
}

/** Zuby (seam 7): its replies, record and Rating are the server's; one Zuby for everyone. */
export interface ZubySeam {
  /** Ask Zuby: the server answers; each of its steps is shown through `step` (and makes its move on screen), then the
   *  reply and its buttons are returned. When the server cannot be reached the reply says so. */
  ask(q: string, step: BrainStep): Promise<BrainReply>;
  /** its record over the last 50 graded forecasts */
  record(): { n: number; hits: number; pct: number };
  /** its Rating from its scored forecasts (the Skill board's reference row); null until known */
  rating(): Rating | null;
}

/** Live (seam 5): true when the feed shows real rooms (the main app adds them with `makeShow({ remote })`): his four
 *  simulated shows are not started and no viewer count is made up. */
/** You (added by the main app; his build has no account): your name and photo for his You header, and the account
 *  actions on his Settings sheet (docs/CALLOUT-UI-CHECKLIST.md, section 6). */
export interface MeSeam {
  /** your display name ('' until the server answers: his header shows your initials from it) */
  name: string;
  /** your sign-in email, shown only to you (the account menu) */
  email: string;
  handle: string | null;
  /** your profile picture, when this server keeps one */
  photo: string | null;
  profile(): void;
  /** your Solana wallet for the real-money questions: connect, balances, add funds, unlink (the main app's Settings) */
  wallet(): void;
  findPeople(): void;
  /** open EarnDuel's guide to bouts and Edge (a modal in the page; 29 Nov 2026) */
  guide(): void;
  contests(): void;
  signOut(): Promise<void>;
  /** open the account menu (your avatar) */
  menu(): void;
}

/** Live chat on a real room (opened 28 Nov 2026; its predictions stay parked): the server saves a line and sends it to
 *  everyone in the room, your own included, so nothing is added here until it comes back (lib/callout/chat.ts). */
export interface ChatSeam {
  send(sh: ChatShow, text: string): void;
}

/** Share links on our own pages (decided 28 Nov 2026), not callout.app: the server makes the link for what is shared (a
 *  trade of yours, a call, a finished bout of yours) and keeps the card; his sheet then opens with it (lib/callout/share.ts). */
export interface ShareSeam {
  make(kind: 'trade' | 'call' | 'bout', item: unknown, open: (link: string) => void): void;
  /** a link's full address (`host/path` → `https://host/path`, or `http://` on a local run) */
  url(link: string): string;
}

/** Predictions on our server (lib/callout/predict.ts): coin questions priced by a pm-AMM pool. Its rows sit in `MARKETS`
 *  with `pm` set; the server takes each buy and sale and answers with the new price, your holding and your coins. */
export interface PredictSeam {
  /** buy `coins` worth of one side */
  buy(m: Market, side: MarketSide, coins: number): void;
  /** sell all you hold of it */
  sell(m: Market): void;
  /** read the open questions again (the Predictions list opened) */
  refresh(): void;
  /** a USDC question: open it where your wallet signs (the main app's real-money page) */
  usdc(m: Market): void;
}

export const SEAMS: {
  positions: PositionsSeam | null;
  points: PointsSeam | null;
  live: boolean;
  bouts: BoutsSeam | null;
  camera: CameraSeam | null;
  alerts: AlertsSeam | null;
  store: StoreSeam | null;
  calls: CallsSeam | null;
  zuby: ZubySeam | null;
  chat: ChatSeam | null;
  predict: PredictSeam | null;
  share: ShareSeam | null;
  /** seam 1: true when our market feed fills the prices and candles (his random walk does not start) */
  market: boolean;
  me: MeSeam | null;
  /** one profile for everyone (the main app's, decided 27 Nov 2026): opened in the analyst page's place */
  profile: { open(key: string): void; render(handle: string): ReactNode } | null;
  /** a chart's state while our market link fills it: its history still loading, or too short to read yet (null: ready) */
  /** main app: the market page behind Zuby's button on Trade (lib/callout/desk.tsx); null: the button opens Zuby */
  desk: { render(sym: string, tf: string): ReactNode } | null;
  chartState: ((sym: string, tf: string) => 'loading' | 'thin' | null) | null;
  /** preview (local only, CALLOUT_PREVIEW=1; decided 27 Nov 2026): a part our server has nothing for right now runs his
   *  simulation, so every screen can be seen as he designed it. Production builds refuse it (next.config.ts). */
  preview: boolean;
} = {
  positions: null,
  points: null,
  live: false,
  bouts: null,
  camera: null,
  alerts: null,
  store: null,
  calls: null,
  zuby: null,
  chat: null,
  predict: null,
  share: null,
  market: false,
  me: null,
  chartState: null,
  desk: null,
  profile: null,
  preview: false,
};

/** What is waiting on the server, for the screens' loading states: positions being closed, by id. */
export const PENDING = { closing: new Set<number>() };
