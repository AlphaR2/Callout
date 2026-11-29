// What the stage draws from: the room's facts, the server's clock, the standings and the director's cues. Nothing else,
// so the picture never shows a fact the room does not have.
import type { ClockState, Cue, DirectorState, Drum, Heat, Play, RoomState, ScreenState } from '@earnduel/contract';

export type LayoutId =
  | 'soon'
  | 'walk'
  | 'lineup'
  | 'quad'
  | 'spot'
  | 'duel'
  | 'bell'
  | 'bracket'
  | 'board'
  | 'time'
  | 'result'
  | 'champ'
  | 'data'
  | 'screen'
  | 'solo'
  | 'desk'
  | 'tape';

/** a drawable video frame: an HTMLVideoElement in a browser, any image in a test */
export interface Frame {
  readonly width?: number;
  readonly height?: number;
  readonly videoWidth?: number;
  readonly videoHeight?: number;
}

export interface StageSeat {
  code: string;
  name: string;
  /** null until the first standings */
  rank: number | null;
  /** what ranks: realised profit (Paper), or P&L, equity − start (a venue room: `StageInput.score` is 'pnl') */
  net: number;
  /** open P&L: shown (Paper: never ranked; a venue room: already inside `net`) */
  open: number;
  /** a venue room: `net` as a per cent of the seat's start */
  pct?: number;
  fills: number;
  /** a Paper room: the Edge so far, when it counts (null: no trade yet, or too small to count) */
  edge?: number | null;
  /** locked by the 25% loss limit, or left */
  out: boolean;
  locked: boolean;
  /** the camera picture, when connected and on */
  video: (CanvasImageSource & Frame) | null;
  /** the person's profile picture, loaded by the page: drawn when there is no camera picture (else their initials) */
  face?: (CanvasImageSource & Frame) | null;
  speaking?: boolean;
  /** a venue seat whose score is held for review (still in the round) */
  held?: boolean;
  /** the final board of a Hard contest: the share of the round a trade was open (per cent), and whether it fell under the
   *  rule (out of the ranking) */
  openPct?: number;
  dq?: boolean;
  /** the rank before its last move and when it moved (the board and the ticker show the move) */
  prev?: number;
  movedAt?: number;
}

/** a heat of the room, as the server keeps it (tables of four: the top two of each go through) */
export interface StageHeat {
  id: string;
  stage: Heat['stage'];
  /** "Heat 1", "Semi-final 2", "Final" */
  title: string;
  /** the seat codes drawn into it (empty until the draw) */
  seats: string[];
  state: Heat['state'];
  through: string[];
  keep: number;
}

export interface StageRoom {
  name: string;
  play: Play;
  size: number;
  drum: Pick<Drum, 'roundMin' | 'breakMin' | 'preshowMin'>;
  state: RoomState;
  sponsor: string | null;
  /** the sponsor's logo, loaded by the page (drawn above "Presented by"); null until it has loaded, or with none */
  sponsorLogo?: (CanvasImageSource & { width: number; height: number }) | null;
  place: string | null;
  heats: StageHeat[];
}

export interface StageInput {
  /** server time (ms) */
  now: number;
  room: StageRoom;
  clock: ClockState | null;
  /** the players, in seat order */
  seats: StageSeat[];
  /** the server director's cues, oldest first (the live socket's `cues`, with the ones on air at hello) */
  cues: Cue[];
  /** the server director's state, when it runs */
  director: DirectorState | null;
  /** what the seats' `net` is: realised profit after fees (absent, Paper) or P&L, equity − start (a venue room) */
  score?: 'realized' | 'pnl';
  /** a Paper room is ranked on Edge (Callout's engine ranks every Paper heat on Edge): the ranking words say Edge */
  edge?: boolean;
  /** the terminal of the trader on program (the server's `screen` channel, Paper rounds): the round's main picture */
  screen?: ScreenState | null;
  /** the host's camera and profile picture, for the chair after the bell. Absent when the page has not seen them. */
  host?: { name: string; video: StageSeat['video']; face?: StageSeat['face']; speaking?: boolean } | null;
  /** a local override (the host's preview before the server director exists) */
  pin?: { layout: LayoutId; seat?: string | null } | null;
}

export interface Decision {
  layout: LayoutId;
  /** the seats on camera, in tile order */
  seats: string[];
  /** why, in words, for the director's log */
  reason: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
