// A venue's events folded into what the show draws: pure functions, no I/O, so each rule is tested on its own.
// Markets are bare symbols (VCP 1.0: `SOL`, `BTC`); a partner that writes `SOL-PERP` or `SOL/USDC` is read as `SOL`.

/** a market as VCP names it: a bare symbol, upper case; null when it is not one */
export function normaliseMarket(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw
    .trim()
    .toUpperCase()
    .replace(/[-_/](PERP|USDC|USDT|USD)$/, '');
  return /^[A-Z0-9]{1,15}$/.test(m) ? m : null;
}

/** a comma-separated list of markets: normalised, valid ones only, each once */
export function normaliseMarkets(csv: string | undefined): string[] {
  const out: string[] = [];
  for (const part of (csv ?? '').split(',')) {
    const m = normaliseMarket(part);
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** NectarFi refuses an announcement over 100 characters: one line, no control characters, at most 100 */
export const ANNOUNCE_MAX = 100;
export function announceText(raw: unknown): string {
  return [
    ...String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, ANNOUNCE_MAX)
    .join('')
    .trim();
}

/* ---------------- sides, exposure and the tape ---------------- */
export type PosSide = 'long' | 'short';
export type Effect = 'open' | 'reduce' | 'close';
/** what closed a position (VCP 1.0 `position.closed.trigger`) */
export type Trigger = 'player' | 'take_profit' | 'stop' | 'liquidation' | 'flatten' | 'seat_out';
const TRIGGERS: readonly Trigger[] = ['player', 'take_profit', 'stop', 'liquidation', 'flatten', 'seat_out'];
export const triggerOf = (raw: unknown): Trigger | null =>
  TRIGGERS.includes(raw as Trigger) ? (raw as Trigger) : null;

/** a fill's effect on its position; a fill that does not say is read as an open (the strictest reading for the window) */
export const effectOf = (raw: unknown): Effect => (raw === 'reduce' || raw === 'close' ? raw : 'open');

/** The side of the position a fill is about. NectarFi's `order.filled.side` is the trade direction (`buy`/`sell`:
 *  an open long buys, closing it sells) while `position.*` events say `long`/`short`; both are read. */
export function positionSide(side: unknown, effect: Effect): PosSide | null {
  const s = typeof side === 'string' ? side.toLowerCase() : '';
  if (s === 'long' || s === 'short') return s;
  if (s !== 'buy' && s !== 'sell') return null;
  if (effect === 'open') return s === 'buy' ? 'long' : 'short';
  return s === 'buy' ? 'short' : 'long';
}

/** the venue acted, not the player: these fills count whenever they come */
export const SYSTEM_TRIGGERS: readonly Trigger[] = ['take_profit', 'stop', 'liquidation', 'flatten', 'seat_out'];
/** A fill is refused only when it is a player's own open outside every trading window. A fill the venue caused (its
 *  `trigger` says so: the flatten, a seat put out, a stop, a take profit, a liquidation) always counts, and so does any
 *  reduce or close (a player getting out); its realised profit is in the venue's own totals either way. */
export function fillVerdict(
  effect: Effect,
  inWindow: boolean,
  trigger: Trigger | null = null,
): 'in' | 'late' | 'refuse' {
  if (inWindow) return 'in';
  if (trigger && SYSTEM_TRIGGERS.includes(trigger)) return 'late';
  return effect === 'open' ? 'refuse' : 'late';
}

/** The position side of a fill: NectarFi's `posSide` when it is sent, else read from the order's side and the effect. */
export const fillPositionSide = (d: { posSide?: unknown; side?: unknown }, effect: Effect): PosSide | null =>
  (d.posSide === 'long' || d.posSide === 'short' ? d.posSide : null) ?? positionSide(d.side, effect);

/** one open position as the show draws it */
export interface Exposure {
  market: string;
  side: PosSide;
  qty: number;
  entry: number;
  /** the latest price known for the market (the venue's snapshot, or a fill since) */
  mark: number;
  /** open P&L at the mark */
  upnl: number;
  lev: number | null;
  margin: number | null;
  tp: number | null;
  sl: number | null;
}
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const r6 = (n: number) => Math.round(n * 1e6) / 1e6 || 0;
export const upnlOf = (side: PosSide, qty: number, entry: number, mark: number) =>
  r6((side === 'long' ? 1 : -1) * qty * (mark - entry));

/** `position.snapshot.positions` read into exposures (at most 8; a row without a market, side or size is dropped) */
export function exposuresFromSnapshot(raw: unknown): Exposure[] {
  if (!Array.isArray(raw)) return [];
  const out: Exposure[] = [];
  for (const p of raw.slice(0, 8) as Array<Record<string, unknown>>) {
    if (!p || typeof p !== 'object') continue;
    const market = normaliseMarket(p.market),
      side = positionSide(p.side, 'open'),
      qty = num(p.qty),
      entry = num(p.entry);
    if (!market || !side || !qty || qty <= 0 || entry == null) continue;
    const mark = num(p.mark) ?? entry;
    out.push({
      market,
      side,
      qty,
      entry,
      mark,
      upnl: num(p.upnl) ?? upnlOf(side, qty, entry, mark),
      lev: num(p.lev),
      margin: num(p.margin),
      tp: num(p.tp),
      sl: num(p.sl),
    });
  }
  return out;
}

export type FillAction = 'open' | 'add' | 'reduce' | 'close';
/** A fill applied to a seat's exposures between snapshots: an open adds to (or starts) the position on its market and
 *  side at the size-weighted entry; a reduce takes its size off; a close removes it. */
export function applyFill(
  list: Exposure[],
  f: { market: string; side: PosSide; effect: Effect; qty: number; price: number; lev?: number | null },
): { list: Exposure[]; action: FillAction } {
  const next = list.map((x) => ({ ...x }));
  const i = next.findIndex((x) => x.market === f.market && x.side === f.side);
  const cur = i >= 0 ? next[i]! : null;
  let action: FillAction;
  if (f.effect === 'open') {
    if (cur) {
      const qty = cur.qty + f.qty;
      cur.entry = r6((cur.entry * cur.qty + f.price * f.qty) / qty);
      cur.qty = r6(qty);
      if (f.lev) cur.lev = f.lev;
      action = 'add';
    } else {
      next.push({
        market: f.market,
        side: f.side,
        qty: f.qty,
        entry: f.price,
        mark: f.price,
        upnl: 0,
        lev: f.lev ?? null,
        margin: f.lev ? r6((f.qty * f.price) / f.lev) : null,
        tp: null,
        sl: null,
      });
      action = 'open';
    }
  } else if (f.effect === 'reduce' && cur && cur.qty - f.qty > 1e-9) {
    cur.qty = r6(cur.qty - f.qty);
    action = 'reduce';
  } else {
    if (i >= 0) next.splice(i, 1);
    action = 'close';
  }
  return { list: remark(next, f.market, f.price), action };
}

/** every exposure on `market` marked to `price` (a fill is the latest trade price), its open P&L with it */
export function remark(list: Exposure[], market: string, price: number): Exposure[] {
  return list.map((x) =>
    x.market === market ? { ...x, mark: price, upnl: upnlOf(x.side, x.qty, x.entry, price) } : x,
  );
}

/** one line of the trade tape */
export interface TapeItem {
  id: string;
  account: string;
  seat?: string;
  handle?: string;
  market: string;
  side: PosSide;
  action: FillAction;
  qty: number;
  price: number;
  fee: number;
  /** realised profit of a reduce or a close, before its fee */
  realized: number;
  /** what closed it, once the venue says (position.closed); null for an open or a player's own close not yet named */
  trigger: Trigger | null;
  at: number;
}
/** the tape keeps this many lines (newest first) */
export const TAPE_MAX = 30;

const fmtQty = (q: number) => String(Number(q.toPrecision(6)));
const fmtPx = (p: number) =>
  p >= 1000 ? p.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(Number(p.toPrecision(p >= 1 ? 6 : 4)));
const fmtUsd = (v: number) => (v >= 0 ? '+$' : '−$') + Math.abs(v).toFixed(2);
const VERB: Record<Trigger, string> = {
  player: 'closed',
  take_profit: 'took profit on',
  stop: 'was stopped out of',
  liquidation: 'was liquidated on',
  flatten: 'was flattened out of',
  seat_out: 'was closed out of',
};
/** the tape line in words: "@ada opened LONG 2.5 SOL @ 182.4", "@ben was liquidated on SHORT 1 BTC @ 61,020 · −$412.00" */
export function tapeLine(
  t: Pick<TapeItem, 'handle' | 'seat' | 'side' | 'action' | 'qty' | 'market' | 'price' | 'realized' | 'trigger'>,
): string {
  const who = '@' + (t.handle ?? t.seat ?? 'trader');
  const verb =
    t.action === 'open'
      ? 'opened'
      : t.action === 'add'
        ? 'added to'
        : t.action === 'reduce'
          ? t.trigger && t.trigger !== 'player'
            ? VERB[t.trigger]
            : 'cut'
          : VERB[t.trigger ?? 'player'];
  const pnl = t.action === 'reduce' || t.action === 'close' ? ' · ' + fmtUsd(t.realized) : '';
  return `${who} ${verb} ${t.side.toUpperCase()} ${fmtQty(t.qty)} ${t.market} @ ${fmtPx(t.price)}${pnl}`;
}

/** What the show reacts to, from one batch of events (the room's actor hands them to the director). */
export type VenueMoment =
  | {
      kind: 'fill';
      seat: string;
      market: string;
      side: PosSide;
      action: FillAction;
      qty: number;
      price: number;
      realized: number;
      fee: number;
      /** what caused the fill (NectarFi's order.filled.trigger), null when the venue does not say */
      trigger: Trigger | null;
      at: number;
    }
  | {
      kind: 'closed';
      seat: string;
      market: string;
      side: PosSide;
      exit: number;
      realized: number;
      trigger: Trigger;
      at: number;
    }
  | { kind: 'flip'; seat: string; market: string; from: PosSide; to: PosSide; at: number }
  | { kind: 'out'; seat: string; at: number };

/** the open P&L of a seat's exposures */
export const openOf = (list: Exposure[] | undefined) => r6((list ?? []).reduce((t, x) => t + x.upnl, 0));

/* ---------------- the ranking ---------------- */
/** A venue room's rank: its P&L (`pnl`: equity − start during the round, realised after fees once the round's end has
 *  flattened it), else realised after fees (`net`), best first; a seat put out is last; a tie stays in seat-account order. */
export function rankRows<T extends { out: boolean; net: number; pnl?: number; account: string; rank: number }>(
  rows: T[],
): T[] {
  const score = (r: T) => r.pnl ?? r.net;
  const sorted = [...rows].sort(
    (x, y) => Number(x.out) - Number(y.out) || score(y) - score(x) || x.account.localeCompare(y.account),
  );
  sorted.forEach((r, i) => (r.rank = i + 1));
  return sorted;
}

/** a settled seat whose P&L (equity − start) and final score (realised after fees) differ by more than this is flagged */
export const SETTLE_TOLERANCE = 0.01;
/** The seats whose live P&L and final score disagree after the round's end flattened them (the final score counts). */
export function settleGaps(
  rows: Array<{ seat?: string | undefined; account: string; live: number; net: number }>,
): Array<{ who: string; live: number; net: number }> {
  return rows
    .filter((r) => Math.abs(r.live - r.net) > SETTLE_TOLERANCE)
    .map((r) => ({ who: r.seat ?? r.account, live: r.live, net: r.net }));
}
