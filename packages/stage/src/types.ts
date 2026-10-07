// What the stage draws from: the room's facts, the server's clock, the standings and the director's cues. Nothing else,
// so the picture never shows a fact the room does not have.
import type { ClockState, Cue, Drum, Play, RoomState } from '@earnduel/contract';

export type LayoutId = 'soon' | 'walk' | 'lineup' | 'quad' | 'spot' | 'duel' | 'bell' | 'bracket' | 'board' | 'champ';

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
  /** realised profit after fees: what ranks */
  net: number;
  /** open P&L: shown, never ranked */
  open: number;
  fills: number;
  /** locked by the 15% loss limit, or left */
  out: boolean;
  locked: boolean;
  /** the camera picture, when connected */
  video: (CanvasImageSource & Frame) | null;
  speaking?: boolean;
}

export interface StageRoom {
  name: string;
  play: Play;
  size: number;
  drum: Pick<Drum, 'roundMin' | 'breakMin' | 'preshowMin'>;
  state: RoomState;
  sponsor: string | null;
}

export interface StageInput {
  /** server time (ms) */
  now: number;
  room: StageRoom;
  clock: ClockState | null;
  /** the players, in seat order */
  seats: StageSeat[];
  /** the director's latest cues, oldest first (live socket `cues` channel) */
  cues: Cue[];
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
