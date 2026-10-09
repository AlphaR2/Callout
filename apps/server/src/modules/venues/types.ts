// What the venue service keeps for a room (one document: the venue's state) and the small helpers around it.
import { ApiError } from '../../core/errors';
import type { Exposure, PosSide, TapeItem } from './fold';

export interface Account {
  account: string;
  lastSeq: number;
  pass?: string;
  seat?: string;
  handle?: string;
  player?: string;
  status: 'linking' | 'linked' | 'funded';
  start: number;
  equity: number;
  balance: number;
  unrealized: number;
  margin: number;
  positions: unknown[];
  fills: number;
  closed: number;
  foldRealized: number;
  realized?: number;
  fees?: number;
  /** the highest equity seen (the 15% drawdown is measured from it) and whether the seat has been put out */
  peak?: number;
  out?: boolean;
  widget?: string;
  linkedAt?: number;
  updatedAt?: number;
  gapOpen?: boolean;
  mismatch?: { snapshot: number; fold: number } | null;
  /** the open positions as the show draws them: the venue's snapshot, moved by each fill between snapshots */
  exposure?: Exposure[];
  /** the leverage of the order a fill is about to fill (order.placed comes just before its order.filled) */
  placed?: { order: string; lev: number };
  /** the last position this seat closed (a flip is an open on the other side of the same market soon after) */
  lastClosed?: { market: string; side: PosSide; at: number };
  /** how far the seat's P&L has moved since the venue's last balance snapshot: realised less fees of the fills since, and
   *  the change in open P&L of its positions as fills mark them (live P&L = equity + drift − start) */
  drift?: number;
}
export type TradingState = 'open' | 'locked' | 'closed' | 'close_only';
export interface VenueState {
  venue: string | null;
  registered: boolean;
  trading: { state: TradingState; at: number; reason?: string };
  windows: Array<{ from: number; to: number | null }>;
  accounts: Record<string, Account>;
  /** link attempts in flight: the OAuth state, the pass it is for, the PKCE verifier */
  links?: Record<string, { pass: string; verifier: string; at: number }>;
  pending: Record<string, VenueEvent[]>;
  audit: Array<{ at: number; note: string }>;
  counts: { applied: number; duplicates: number; gaps: number; outside: number; pulled: number; late?: number };
  /** the latest fills across the room, newest first (at most TAPE_MAX) */
  tape?: TapeItem[];
  /** the round's end flattened every seat and its last events are in: the board ranks by the final score until the next
   *  bell opens trading (then by live P&L again) */
  settled?: boolean;
  updatedAt?: number;
}

export interface VenueEvent {
  id?: string;
  type: string;
  account: string;
  contest: string;
  seat?: string;
  handle?: string;
  seq: number;
  ts: number;
  data?: Record<string, unknown>;
}

export const emptyState = (venueId: string | null): VenueState => ({
  venue: venueId,
  registered: false,
  trading: { state: 'locked', at: 0 },
  windows: [],
  accounts: {},
  pending: {},
  audit: [],
  counts: { applied: 0, duplicates: 0, gaps: 0, outside: 0, pulled: 0 },
});
export const err = (status: number, code: string, message: string) => new ApiError(status, code, message);
export const r2 = (n: number) => Math.round(n * 100) / 100 || 0;
export const money = (n: number) => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);
/** realised profit after fees, from the venue's last balance snapshot: the final score */
export const netOf = (a: Account) => r2((a.realized ?? 0) - (a.fees ?? 0));
/** live P&L: equity − start, the venue's last balance snapshot moved by the fills and marks folded since */
export const liveOf = (a: Account) => r2(a.equity + (a.drift ?? 0) - a.start);
