/**
 * Paper positions: opening and closing them, their live profit, the loop that fires stops and takes, the duel
 * against Zuby's forecast, the notes Zuby posts when something closes, the hedge offer, and the demo seed.
 * (Prototype: "positions (paper money)" and "seeds" in core.js.)
 */
import type { Call, ClosedTrade, CloseReason, OpenPosInput, PnL, Position, Side } from '../types/core';
import type { ForecastGrade, Pair } from '../types/market';
import { emit, on } from './bus';
import { CALLS, dirOf, statusTxt } from './calls';
import { callEdge, edgeFmt, edgeSettle, edgeTail } from './edge';
import { KR, KSTEPS, forecast } from './forecast';
import { esc, money, sgnPct, sgnUsd } from './format';
import { pairOf } from './market';
import { ST } from './state';
import { kSay, note } from './thread';
import { openTicket } from './ticket';
import { PENDING, SEAMS } from '../seams';
import { every } from './timers';
import { toast } from './ui';

/**
 * Open a paper position at the current price. Takes the margin (`usd`) out of cash, sizes the position as
 * `usd * lev / price`, turns the take and stop percentages into prices on the right side of the entry, puts it at
 * the front of `ST.positions`, adds a fill marker to the pair's charts and counts a copy on the call it came from.
 * Emits `boutOpened` (payload: the position) for a bout position, then `pos`.
 */
export function openPos(o: OpenPosInput): Position {
  const p = o.pair, px = p.price, d = dirOf(o.side);
  /* cast (here and wherever a position or closed trade is built): other slices add their own fields to Position and fill them in later */
  const lev = o.lev || 1, pos = {
    id: ++ST.posId, pair: p, side: o.side, usd: o.usd, lev, bout: !!o.bout, entry: px, qty: o.usd * lev / px,
    tp: o.tpP && o.tpP > 0 ? px * (1 + d * o.tpP / 100) : null, sl: o.slP && o.slP > 0 ? px * (1 - d * o.slP / 100) : null,
    from: o.from || null, tag: o.tag || null, call: o.call || null, followExit: !!o.followExit, kr: o.kr || null, t: Date.now(),
  } as Position;
  ST.positions.unshift(pos);
  ST.cash -= o.usd;
  p.markers.push({ t: Date.now(), price: px, side: o.side });
  if (o.call) o.call.copies++;
  if (pos.bout) emit('boutOpened', pos);
  emit('pos');
  return pos;
}

/** Live profit or loss of a position at the pair's current price: dollars and percent of margin. */
export const pnl = (p: Position): PnL => {
  const px = p.pair.price, v = p.qty * (px - p.entry) * dirOf(p.side);
  return { px, v, pct: v / p.usd * 100 };
};

/**
 * Close a position at the current price. The margin plus the profit or loss goes back to cash.
 * While you are in a bout your paper account is parked: its stops and takes still fire, and the money lands back in it.
 * - A bout position emits `boutClosed` (payload: the closed trade) and `pos`, and is not added to your history.
 * - Any other position is put at the front of `ST.history`, settles its duel against Zuby if it has an open one,
 *   and emits `closed` (payload: the closed trade) and `pos`.
 * Returns the closed trade, or null when the position is not open (already closed, or unknown).
 */
export function closePos(p: Position, why: CloseReason): ClosedTrade | null {
  /* the main app's server (core/seams): it closes, and its answer arrives as `closed` and `pos` */
  if (SEAMS.positions) {
    void closeOnServer(p, why);
    return null;
  }
  const parked = ST.parked,
    park = !!(parked && parked.positions.includes(p));
  if (!park && !ST.positions.includes(p)) return null;
  const { px, v } = pnl(p);
  if (parked && park) { parked.positions = parked.positions.filter((x) => x !== p); parked.cash += p.usd + v; }
  else { ST.positions = ST.positions.filter((x) => x !== p); ST.cash += p.usd + v; }
  const h = Object.assign({}, p, { exit: px, pnl: v, why, closedAt: Date.now() }) as ClosedTrade;
  if (p.bout) { emit('boutClosed', h); emit('pos'); return h; }
  ST.history.unshift(h);
  if (p.kr && p.kr.mode === 'fade' && !p.kr.done) duelEnd(p, v);
  emit('closed', h);
  emit('pos');
  return h;
}

/**
 * Close on the main app's server (core/seams), once at a time per position: `PENDING.closing` holds it meanwhile so
 * the row can read "Closing…". Resolves with the closed trade, or null when refused or not connected.
 */
export function closeOnServer(p: Position, why: CloseReason): Promise<ClosedTrade | null> {
  const seam = SEAMS.positions;
  if (!seam || PENDING.closing.has(p.id)) return Promise.resolve(null);
  PENDING.closing.add(p.id);
  emit('pos');
  return seam.close(p, why).finally(() => {
    PENDING.closing.delete(p.id);
    emit('pos');
  });
}

/**
 * Decide the duel of a fade position: in profit (`v` above 0) you beat Zuby, otherwise Zuby wins.
 * Updates the head-to-head (`KR.you`, `KR.streak`) and posts a note. `v` is the position's profit in dollars.
 */
export function duelEnd(p: Position, v: number): void {
  if (p.kr) p.kr.done = true;
  const won = v > 0;
  /* with a server, the duel was decided there and the head-to-head is its count (seams.ts) */
  if (!SEAMS.zuby) {
    if (won) {
      KR.you.w++;
      KR.streak++;
    } else {
      KR.you.l++;
      KR.streak = 0;
    }
  }
  note(
    won ? `You beat Zuby on ${p.pair.s}` : `Zuby won on ${p.pair.s}`,
    `Your fade is ${v >= 0 ? 'up' : 'down'} ${money(v)} at the end of its 24 candles. Head to head: <b>${KR.you.w}–${KR.you.l}</b>${KR.streak > 1 ? `, ${KR.streak} in a row` : ''}.`,
    won ? 'up' : 'dn',
  );
}

/**
 * One pass over every open position, parked ones included: close it at its take (`tp`) or its stop (`sl`) when
 * the price has reached the level, and decide a fade's duel once 24 candles have passed since its forecast.
 * `init()` runs this every 400 ms.
 */
export function sweepPositions(): void {
  ST.positions.concat(ST.parked ? ST.parked.positions : []).forEach((p) => {
    const px = p.pair.price,
      L = p.side === 'long',
      srv = !!SEAMS.positions; /* with a server, it fires stops and takes */
    if (!srv && p.tp && (L ? px >= p.tp : px <= p.tp)) closePos(p, 'tp');
    else if (!srv && p.sl && (L ? px <= p.sl : px >= p.sl)) closePos(p, 'sl');
    else if (!SEAMS.zuby && p.kr && p.kr.mode === 'fade' && !p.kr.done) {
      /* with a server, it decides the duel */ const cs = p.pair.get(p.kr.tf).c;
      if (cs[cs.length - 1].id - p.kr.tId >= KSTEPS) duelEnd(p, pnl(p).v);
    }
  });
}

/**
 * The agent speaks first: a hedge window when a long you hold breaks its short-term trend.
 * Looks at each long that is at least 25 seconds old, is not a bout or hedge position, has not been asked about
 * before and has no hedge on the same pair. When the last finished 1-minute candle closed under its 20-candle
 * average and Zuby's forecast is down, Zuby offers a short for half the long's margin. At most one offer per pass.
 * `init()` runs this every 5 seconds.
 */
export function hedgeScan(): void {
  if (SEAMS.positions && !SEAMS.zuby)
    return; /* with a server, only once Zuby is on it (its "add to my long" opens a ticket) */
  for (const p of ST.positions) {
    if (p.bout || p.side !== 'long' || p.hedgeAsked || p.tag === 'hedge' || Date.now() - p.t < 25000) continue;
    if (ST.positions.some((x) => x.pair === p.pair && x.tag === 'hedge')) continue;
    const cs = p.pair.get('1m').c, n = cs.length;
    if (n < 40) continue; /* a market still building its history (the ones beside Perps) has too few candles to read */
    let e = cs[n - 40].c;
    for (let i = n - 39; i < n - 1; i++) e = cs[i].c * (2 / 21) + e * (1 - 2 / 21);
    const K = forecast(cs, n - 1);
    if (cs[n - 2].c < e && K && K.chg < 0) {
      p.hedgeAsked = true;
      const usd = Math.round(p.usd / 2),
        sg = p.pair.vol * Math.sqrt(30) * 100;
      kSay(
        `Hedge window on ${p.pair.s}`,
        `${esc(p.pair.name)} closed under its 20-candle average and I see ${sgnPct(K.chg)} over the next 24 candles. Short ${money(usd)} to cover half of your long while it dips?`,
        [
          {
            label: 'Review hedge',
            primary: true,
            fn: () =>
              openTicket({
                pair: p.pair,
                side: 'short',
                usd,
                tag: 'hedge',
                from: `Hedge for your ${p.pair.s} long`,
                tpP: sg * 1.6,
                slP: sg * 0.9,
              }),
          },
          { label: 'Not now' },
        ],
      );
      return;
    }
  }
}

let started = false;
/** A call settled: close the positions that follow it, and tell you when it was your own call. */
function onCallClosed(c: Call): void {
  /* with a server it closes the copies that follow the analyst (seams.ts): nothing is closed from here */
  if (!SEAMS.calls) ST.positions.filter((p) => p.call === c && p.followExit).forEach((p) => closePos(p, 'analyst'));
  /* `egS` is set by core/edge: false when the call was not scored (practice). */
  const egS = (c as Call & { egS?: boolean }).egS;
  if (c.mine) note(`Your ${c.pair.s} call: ${statusTxt[c.status].toLowerCase()}`, `Graded ${sgnPct(c.result as number)}. Edge ${edgeFmt(callEdge(c))}${egS === false ? ' (practice)' : ''}. It counts toward your public record.`, (c.result as number) > 0 ? 'up' : 'dn');
}

/** A paper trade closed: Zuby reports it, and asks where the profit of a winning hedge should go. */
function onClosed(h: ClosedTrade): void {
  const what = `${esc(h.pair.name)} ${h.side}${h.from ? ' from ' + esc(h.from) : ''}`,
    tone = h.pnl >= 0 ? 'up' : 'dn';
  if (h.tag === 'hedge' && h.pnl > 0) {
    const lg = ST.positions.find((p) => p.pair === h.pair && p.side === 'long');
    /* with a server, adding to the long is a real order: a ticket for a long of the profit, to confirm (seams.ts) */
    const add = () =>
      openTicket({
        pair: h.pair,
        side: 'long',
        usd: Math.max(1, Math.round(h.pnl)),
        from: `Hedge profit on ${h.pair.s}`,
      });
    kSay(
      `Hedge closed · ${sgnUsd(h.pnl)}`,
      `Your short covered the dip on ${esc(h.pair.name)}. Where should the profit go?`,
      lg
        ? [
            {
              label: `Add to my ${h.pair.s} long`,
              primary: true,
              fn: () => {
                if (SEAMS.positions) {
                  add();
                  return;
                }
                lg.qty += h.pnl / h.pair.price;
                lg.entry = (lg.usd + h.pnl) / lg.qty;
                lg.usd += h.pnl;
                ST.cash -= h.pnl;
                emit('pos');
                toast(`Added ${money(h.pnl)} to your ${h.pair.s} long`);
              },
            },
            { label: 'Keep as cash' },
          ]
        : null,
    );
    return;
  }
  if (h.why === 'tp')
    note(`Target hit · ${sgnUsd(h.pnl)}`, `Your ${what} closed at its target.${edgeTail(edgeSettle(h) && h)}`, tone);
  else if (h.why === 'sl')
    note(`Stopped · ${sgnUsd(h.pnl)}`, `Your ${what} closed at its stop.${edgeTail(edgeSettle(h) && h)}`, tone);
  else if (h.why === 'liq') note(`Liquidated · ${sgnUsd(h.pnl)}`, `Your ${what} ran out of margin.`, tone);
  else if (h.why === 'analyst')
    note(
      `Closed with the analyst · ${sgnUsd(h.pnl)}`,
      `${h.from ? esc(h.from) : 'The analyst'} closed the call, so your ${esc(h.pair.name)} ${h.side} closed too.`,
      tone,
    );
}

/** Zuby graded one of its forecasts: it says so when it is about the pair on screen or one you hold. */
function onKrGraded(g: ForecastGrade): void {
  if (g.pair !== ST.pair && !ST.positions.some((p) => p.pair === g.pair)) return;
  const r = KR.record();
  kSay(g.hit ? `I was right on ${g.pair.s}` : `I was wrong on ${g.pair.s}`, `I saw ${g.pred >= 0 ? 'a rise' : 'a fall'} of ${Math.abs(g.pred).toFixed(2)}% over 24 candles (${g.tf}). It ${g.act >= 0 ? 'rose' : 'fell'} ${Math.abs(g.act).toFixed(2)}%. My record is ${r.pct}% over ${r.n} forecasts.`);
}

/**
 * The demo account: three open positions and three closed trades, priced off the start-up market.
 * - BTC long $2,400, 12 minutes old, copied from Chart Witch's BTC call (same entry, target and stop; it follows the call's exit).
 * - SOL long $800, 64 minutes old, entered 0.6% below the start-up price, no levels.
 * - ETH short $1,200, 15 minutes old, entered 0.4% above the start-up price, take 2.2%, stop 1.2%.
 * - History: DOGE long $500 (+5.9% move, target, from Luna K), PEPE short $300 (stopped), TON long $650 (closed by hand).
 * Cash ends at 10,000 − 4,400 + the three closed results (about $5,630.57).
 */
function seed(): void {
  const c0 = CALLS.find((c) => c.a === 'chart_witch' && c.pair.s === 'BTC') as Call;
  const mk = (s: string, side: Side, usd: number, off: number, tpP: number, slP: number, m: number, ex: Partial<Position>): void => {
    const pair = pairOf(s) as Pair, e = pair.price * (1 + off), d = dirOf(side);
    ST.positions.push(Object.assign({ id: ++ST.posId, pair, side, usd, lev: 1, bout: false, entry: e, qty: usd / e, tp: tpP ? e * (1 + d * tpP / 100) : null, sl: slP ? e * (1 - d * slP / 100) : null, from: null, tag: null, call: null, followExit: false, kr: null, t: Date.now() - m * 6e4, hedgeAsked: true }, ex) as Position);
    ST.cash -= usd;
  };
  mk('BTC', 'long', 2400, 0, 0, 0, 12, { from: 'Chart Witch', tag: 'call', call: c0, followExit: true, hedgeAsked: false });
  { const p = ST.positions[0]; p.entry = c0.entry; p.qty = p.usd / p.entry; p.tp = c0.tp; p.sl = c0.sl; }
  mk('SOL', 'long', 800, -.006, 0, 0, 64, {});
  mk('ETH', 'short', 1200, .004, 2.2, 1.2, 15, {});
  let hid = 0;
  const hk = (s: string, side: Side, usd: number, m1: number, m2: number, why: CloseReason, from: string | null, ago: number): void => {
    const pair = pairOf(s) as Pair, entry = pair.price * m1, exit = pair.price * m2, q = usd / entry, v = q * (exit - entry) * dirOf(side);
    ST.history.push({ id: --hid, pair, side, usd, lev: 1, bout: false, entry, exit, qty: q, pnl: v, why, from, tp: null, sl: null, tag: null, call: null, followExit: false, kr: null, t: Date.now() - (ago + 90) * 6e4, closedAt: Date.now() - ago * 6e4 } as ClosedTrade);
    ST.cash += v;
  };
  hk('DOGE', 'long', 500, .95, 1.009, 'tp', 'Luna K', 40);
  hk('PEPE', 'short', 300, .97, 1.009, 'sl', null, 130);
  hk('TON', 'long', 650, 1.01, 1.028, 'manual', null, 300);
}

/**
 * Start the positions engine: the 400 ms stop/take loop, the handlers for `callClosed`, `closed` and `krGraded`,
 * the 5-second hedge loop, Zuby's back-dated forecast record (unless core/forecast already seeded it) and the
 * demo account. Needs core/market, core/state and core/calls initialised first.
 */
export function init(): void {
  if (started) return;
  started = true;
  every(400, sweepPositions);
  on('callClosed', (c) => onCallClosed(c as Call));
  on('closed', (h) => onClosed(h as ClosedTrade));
  on('krGraded', (g) => onKrGraded(g as ForecastGrade));
  every(5000, hedgeScan);
  if (!KR.hist.length) KR.seed();
  if (!SEAMS.positions) seed(); /* the demo account, only without a server */
}
