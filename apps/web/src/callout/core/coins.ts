/**
 * Coins: the wallet. Spent and staked. Never ranks anyone.
 * Taps: sign-up 10,000 once · daily bonus 100 to 300, stops above 20,000 · bout prizes from a house budget sized
 * by last week's drains (floor 100 a room).
 * Drains: 2% of each bout stake · up to the whole stake on a bad Edge · 3% of pool winnings · whatever you spend.
 * Traders: other players in back and fade pools (1,000 a person, never on your own call) and the house, which
 * seeds each pool at the call's own odds.
 * (Prototype: coins.js, "Coins · step 4 of the points plan". The sheets are you/WalletSheet and shared/PoolSheet;
 * the document-level click that opened a pool from an Edge tag is now the `onClick` of shared/EdgeTag.)
 */
import type { Call } from '../types/core';
import type { BoutCoinsRecord, CallPool, HouseBudget, PoolSide, PoolUIState, ShopItem, Wallet, WalletKind } from '../types/coins';
import type { BoutShowRef, EdgeCall } from '../types/edge';
import { emit, on } from './bus';
import { statusTxt } from './calls';
import { callEdge, callLine, edgeFmt, edgeLine } from './edge';
import { clamp, esc } from './format';
import { rRand } from './rating';
import { ST } from './state';
import { SEAMS } from '../seams';
import { note } from './thread';
import { RAIL } from './trade';
import { UI, openSheet, toast } from './ui';

/** The wallet: its rules, the daily streak, the stake held in a bout, the activity log and what you own. The balance is `ST.pts`. */
export const WAL: Wallet = { ceil: 20000, stake: 500, burnEntry: .02, burnWin: .03, poolCap: 1000, streak: 3, daily: null, held: null, log: [], owned: {}, removed: 0, created: 0 };

/** Last week's totals. They size the prize of every bout room this week (see `roomPool`). */
export const HOUSE: HouseBudget = { lastWeekRemoved: 310000, lastWeekRooms: 1240 };

/** A coin amount as text: rounded, with thousands separators. 10000 → '10,000'. */
export const cf = (n: number): string => Math.round(n).toLocaleString('en-US');

/** A signed coin amount: '+250', '−500' (U+2212), '0'. */
export const cSgn = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '') + cf(Math.abs(n));

/**
 * Move coins in or out of the wallet and log it. The amount is rounded; zero does nothing.
 * `burn` and `spend` count as removed, `tap` and `prize` as created. Emits `coins`.
 */
export function coinMove(amt: number, label: string, kind: WalletKind): void {
  amt = Math.round(amt);
  if (!amt) return;
  ST.pts += amt;
  WAL.log.unshift({ amt, label, kind, t: Date.now() });
  if (kind === 'burn' || kind === 'spend') WAL.removed += -amt;
  if (kind === 'tap' || kind === 'prize') WAL.created += amt;
  emit('coins');
}

/**
 * Record coins that were destroyed on the way (an entry burn, 3% of winnings). The balance is not touched: the
 * coins were already taken out or never paid in. Counted as removed and logged as a silent entry.
 */
export const burn = (n: number, label: string): void => {
  n = Math.round(n);
  if (n > 0) { WAL.removed += n; WAL.log.unshift({ amt: -n, label, kind: 'burn', t: Date.now(), silent: true }); }
};

/** The prize pool of one bout room: 60% of last week's removed coins, shared over last week's rooms, rounded to 10, never under 100. */
export const roomPool = (): number => Math.max(100, Math.round(HOUSE.lastWeekRemoved * .6 / HOUSE.lastWeekRooms / 10) * 10);

/* ---------- daily bonus: open the app, once a day, stops above 20,000 ---------- */

/** Today's bonus: 100 on day 1, 25 more each day of the streak, 300 at most. */
export const dailyAmt = (): number =>
  SEAMS.points ? SEAMS.points.dailyAmt() : Math.min(300, 100 + 25 * (WAL.streak - 1));

/** True when today's bonus was already taken (or refused because you were above the ceiling). */
export const dailyDone = (): boolean =>
  SEAMS.points ? SEAMS.points.dailyDone() : WAL.daily === new Date().toDateString();

/**
 * Take the daily bonus. Once a day; at or above 20,000 coins the day is used up and nothing is paid.
 * Otherwise pays `dailyAmt()`, moves the streak on by a day (9 at most) and shows a toast. Emits `coins` and `tape`.
 */
export function claimDaily(): void {
  if (SEAMS.points) return SEAMS.points.claimDaily(); /* the server pays it (seams.ts) */
  if (dailyDone()) {
    toast('Daily bonus already taken today');
    return;
  }
  if (ST.pts >= WAL.ceil) {
    WAL.daily = new Date().toDateString();
    toast(`Above ${cf(WAL.ceil)}: no free coins today`);
    emit('coins');
    return;
  }
  const a = dailyAmt();
  WAL.daily = new Date().toDateString();
  coinMove(a, `Daily bonus · day ${WAL.streak}`, 'tap');
  WAL.streak = Math.min(9, WAL.streak + 1);
  toast(`+${a} coins · daily bonus`);
  emit('coins');
  emit('tape');
}

/* ---------- bouts: the stake rides on your Edge, and the room's prize pays the seats that counted ---------- */

/**
 * You sat down in a bout: take the stake (`WAL.stake`, or whatever you have), burn 2% of it and hold the rest.
 * Solo sessions take no stake, and nothing happens while another stake is held or the wallet is empty.
 */
export function coinsBoutStart(sh: BoutShowRef): void {
  if (SEAMS.points) return; /* coins move only on the server (seams.ts): stakes with seam 5, pools with seam 3 */
  if (sh.cfg.solo || WAL.held) return;
  const s = Math.min(WAL.stake, Math.max(0, ST.pts));
  if (s <= 0) return;
  const b = Math.round(s * WAL.burnEntry);
  coinMove(-s, `Stake · ${sh.cfg.title}`, 'stake');
  burn(b, 'Entry burn 2%');
  WAL.held = { sh, stake: s, net: s - b, pool: roomPool() };
}

/**
 * The bout ended: pay the held stake back and the prize, write the net result to `rec.coins` and post a note.
 * - Counted (the bout has an Edge): the stake after the burn, moved by `stake × Edge ÷ 100`, never below zero.
 * - Not counted: the stake after the burn comes back, unless you left early, which loses it.
 * - Prize: 60% / 30% / 10% of the room's pool for places 1 to 3, only for a counted seat that did not tap out in
 *   a bout of more than one seat; a quarter of that when the bout was practice (`edgeScored === false`).
 * Does nothing unless a stake is held for this show.
 */
export function coinsBoutEnd(sh: BoutShowRef, rec: BoutCoinsRecord): void {
  if (SEAMS.points) return; /* coins move only on the server (seams.ts): stakes with seam 5, pools with seam 3 */
  const H = WAL.held;
  if (!H || H.sh !== sh) return;
  WAL.held = null;
  const e = rec.edge, counted = e != null, ret = counted ? Math.max(0, H.net + Math.round(H.stake * (e as number) / 100)) : rec.left ? 0 : H.net;
  const share = counted && !rec.out && (rec.n as number) > 1 ? [.6, .3, .1][(rec.rank as number) - 1] || 0 : 0, prize = Math.round(H.pool * share * (rec.edgeScored === false ? .25 : 1));
  if (ret) coinMove(ret, `Stake back · ${sh.cfg.title}`, 'stake');
  if (prize) coinMove(prize, `Prize · #${rec.rank} in ${sh.cfg.title}`, 'prize');
  const net = ret + prize - H.stake;
  rec.coins = net;
  note(`Coins · ${sh.cfg.title} ${cSgn(net)}`, `Stake ${cf(H.stake)}, 2% burned. ${counted ? `Edge ${edgeFmt(e as number)} moved it ${cSgn(Math.round(H.stake * (e as number) / 100))}.` : rec.left ? 'You left, so the stake is lost.' : 'You did not count, so the stake came back.'}${prize ? ` Prize ${cf(prize)} for #${rec.rank}${rec.edgeScored === false ? ', a quarter after your first three bouts' : ''}.` : ''} Balance ${cf(ST.pts)}.`, net >= 0 ? 'up' : 'dn');
}

/* ---------- your own call: stake 100 to 1,000, paid like its risk to reward ----------
   Stopped loses the stake. Take pays stake × 100 ÷ start. Anything between pays pro rata. A guess averages zero, then 3% of winnings burn. */

/** Where a call starts on its line, 0 to 100, never under 5 (so a payout is never divided by almost nothing). */
export const callStart = (c: EdgeCall): number => Math.max(5, edgeLine(callLine(c), callLine(c).entry));

/** Stake coins on your own call as you post it. Takes at most what you have; nothing happens with no amount or an empty wallet. */
export function stakeCall(c: Call, s: number): void {
  if (SEAMS.points) return; /* coins move only on the server (seams.ts): stakes with seam 5, pools with seam 3 */
  if (!s) return;
  s = Math.min(s, ST.pts);
  if (s <= 0) return;
  c.stake = s;
  coinMove(-s, `Stake · your ${c.pair.s} call`, 'stake');
}

/** What a staked call pays at Edge `e`, before the burn: `stake + stake × e ÷ start`, never below zero. The stop pays 0, the take pays `stake × 100 ÷ start`. */
export const callPay = (c: Call, e: number): number => Math.max(0, (c.stake as number) + (c.stake as number) * e / callStart(c));

/* ---------- back and fade pools on other people's calls ---------- */

const CP = new Map<Call, CallPool>();

/**
 * The back / fade pool of a call, made on first use and then kept. The house puts in 200 at the call's own odds,
 * and a crowd of 300 to 2,700 coins leans toward the back side by the call's starting point, the analyst's skill
 * and a little noise. The numbers are fixed by the call's id.
 */
export function poolOf(c: Call): CallPool {
  if (SEAMS.calls)
    return SEAMS.calls.pool(c); /* the real pool: the house's seed and real coins only, no crowd (seams.ts) */
  let P = CP.get(c);
  if (P) return P;
  const s = callStart(c) / 100, R = rRand('pool' + c.id), crowd = 300 + R() * 2400, lean = clamp(s + ((c.A.skill || .5) - .5) * .6 + (R() - .5) * .2, .1, .9);
  P = { back: Math.round(200 * s + crowd * lean), fade: Math.round(200 * (1 - s) + crowd * (1 - lean)), mine: null, done: false };
  CP.set(c, P);
  return P;
}

/**
 * Put coins on one side of a call's pool. Refused with a toast when the call has settled, when it is your own
 * call, or when you are already on the other side. The amount is cut to what is left of your 1,000 and to your
 * balance; nothing left means a toast and no bet. Otherwise the coins move, and the sheet shows the new pool.
 */
export function poolBet(c: Call, side: PoolSide, amt: number): void {
  if (SEAMS.calls) {
    SEAMS.calls.poolBet(c, side, amt);
    return;
  } /* the server takes the coins and answers (seams.ts) */
  if (SEAMS.points) return; /* coins move only on the server (seams.ts) */
  const P = poolOf(c);
  if (c.status !== 'open') { toast('This call has settled'); return; }
  if (c.a === 'you') { toast('Your own call takes a stake, not a side'); return; }
  if (P.mine && P.mine.side !== side) { toast(`You are already on ${P.mine.side}`); return; }
  const have = P.mine ? P.mine.amt : 0;
  amt = Math.min(amt, WAL.poolCap - have, ST.pts);
  if (amt <= 0) { toast(have >= WAL.poolCap ? `${cf(WAL.poolCap)} a person per pool` : 'Not enough coins'); return; }
  P[side] += amt;
  P.mine = P.mine ? { side, amt: have + amt } : { side, amt };
  coinMove(-amt, `${side === 'back' ? 'Back' : 'Fade'} · ${c.A.name} ${c.pair.s}`, 'pool');
  openPool(c);
}

/** About what `amt` on `side` would pay if that side wins outright: your share of the whole pool, your coins included. */
export const poolEst = (c: Call, side: PoolSide, amt: number): number => {
  const P = poolOf(c), tot = P.back + P.fade + amt, mine = side === 'back' ? P.back + amt : P.fade + amt;
  return Math.round(tot * amt / mine);
};

/**
 * A call settled.
 * - Your own staked call: pays `callPay` at its final Edge, less 3% of any winnings, once (`c.payDone`).
 * - A pool you are in: settles where the price ended on the line. With f = (Edge + start) ÷ 100, backers share
 *   f of the pool and faders 1 − f, in proportion to their coins; 3% of your winnings burn. Paid once (`P.done`).
 * Each posts a note. Ends by refreshing the wallet and pool sheets (`coins`, `pool`).
 */
function onCallClosed(c: Call): void {
  if (SEAMS.calls) {
    /* with a server: it paid the stake and the pool; the notes say what it paid, nothing moves here (seams.ts) */
    const S = SEAMS.calls.paid(c);
    if (c.mine && S && S.stake && S.paid != null && c.payDone == null) {
      c.payDone = S.paid;
      note(
        `Call stake ${cSgn(S.paid - S.stake)} coins`,
        `Your ${esc(c.pair.s)} ${c.side} call settled at Edge ${edgeFmt(callEdge(c))}. Stake ${cf(S.stake)}, back ${cf(S.paid)}.`,
        S.paid >= S.stake ? 'up' : 'dn',
      );
    }
    const P = SEAMS.calls.pool(c);
    if (P.mine && P.done && P.paid != null) {
      const M = P.mine;
      note(
        `${M.side === 'back' ? 'Back' : 'Fade'} ${cSgn(P.paid - M.amt)} coins`,
        `${esc(c.A.name)}'s ${esc(c.pair.s)} call ${statusTxt[c.status].toLowerCase()}. You put ${cf(M.amt)} on ${M.side} and got ${cf(P.paid)} back.`,
        P.paid >= M.amt ? 'up' : 'dn',
      );
    }
    emit('coins');
    emit('pool');
    return;
  }
  if (c.mine && c.stake && c.payDone == null) {
    const e = callEdge(c), pay = callPay(c, e), prof = pay - c.stake, b = prof > 0 ? Math.round(prof * WAL.burnWin) : 0;
    c.payDone = pay - b;
    if (c.payDone) coinMove(c.payDone, `Your ${c.pair.s} call settled`, 'stake');
    burn(b, '3% of winnings');
    note(
      `Call stake ${cSgn(c.payDone - c.stake)} coins`,
      `Your ${esc(c.pair.s)} ${c.side} call settled at Edge ${edgeFmt(e)}. Stake ${cf(c.stake)}, back ${cf(c.payDone)}.`,
      c.payDone >= c.stake ? 'up' : 'dn',
    );
  }
  const P = CP.get(c);
  if (P && P.mine && !P.done) {
    P.done = true;
    const f = (callEdge(c) + callStart(c)) / 100, tot = P.back + P.fade, M = P.mine, side = M.side === 'back' ? P.back : P.fade, gross = Math.round(tot * (M.side === 'back' ? f : 1 - f) * M.amt / side), prof = gross - M.amt, b = prof > 0 ? Math.round(prof * WAL.burnWin) : 0;
    P.paid = gross - b;
    if (P.paid) coinMove(P.paid, `${M.side === 'back' ? 'Back' : 'Fade'} settled · ${c.A.name} ${c.pair.s}`, 'pool');
    burn(b, '3% of winnings');
    note(
      `${M.side === 'back' ? 'Back' : 'Fade'} ${cSgn(P.paid - M.amt)} coins`,
      `${esc(c.A.name)}'s ${esc(c.pair.s)} call ${statusTxt[c.status].toLowerCase()}. You put ${cf(M.amt)} on ${M.side} and got ${cf(P.paid)} back.`,
      P.paid >= M.amt ? 'up' : 'dn',
    );
  }
  emit('coins');
  emit('pool');
}

/** What the back / fade sheet shows: the selected amount and the call. */
export const POOL_UI: PoolUIState = { amt: 250, call: null };

/** Open the back / fade sheet (`#shPool`) for a call, or refresh it when it is already open. Opened from the Edge tag on any call. Emits `pool`. */
export function openPool(c: Call): void {
  POOL_UI.call = c;
  emit('pool');
  if (UI.sheet !== 'shPool') openSheet('shPool');
}

/** Choose the amount for the next back / fade bet (100, 250, 500 or 1,000). Emits `pool`. */
export function setPoolAmt(v: number): void {
  POOL_UI.amt = v;
  emit('pool');
}

/* ---------- spending: six uses, so coins are worth keeping ---------- */

/** What coins can buy. The last two are not on sale yet. */
export const SHOP: ShopItem[] = [
  { k: 'alerts', n: 'Five extra Zuby alerts', p: 200 }, { k: 'render', n: 'A Studio render of your call', p: 300 }, { k: 'solo', n: 'An extra solo session today', p: 150 }, { k: 'style', n: 'Volt card style for your calls', p: 500 },
  { k: 'raffle', n: 'Raffle tickets', p: 0, later: 'After a legal check' }, { k: 'promo', n: 'Promoted call', p: 0, later: 'Not at launch' },
];

/** Buy a shop item by key: takes its price, counts it in `WAL.owned` and shows a toast. Refused when it is not on sale or you cannot afford it. Emits `coins`. */
export function buy(k: string): void {
  if (SEAMS.points) return SEAMS.points.buy(k); /* the server sells it (seams.ts) */
  const it = SHOP.find((x) => x.k === k);
  if (!it || it.later) return;
  if (ST.pts < it.p) { toast('Not enough coins'); return; }
  coinMove(-it.p, `Spent · ${it.n}`, 'spend');
  WAL.owned[k] = (WAL.owned[k] || 0) + 1;
  toast(`${it.n} · ${cf(it.p)} coins`);
  emit('coins');
}

/** Choose the stake each bout takes (100, 250, 500 or 1,000). Emits `coins`. */
export function setBoutStake(v: number): void {
  WAL.stake = v;
  emit('coins');
}

/* ---------- the wallet sheet ---------- */

/** Open the wallet sheet (`#shWallet`). */
export function openWallet(): void {
  if (UI.sheet !== 'shWallet') openSheet('shWallet');
}

let started = false;
/**
 * Start the wallet: 10,000 coins at sign-up, settle stakes and pools as calls close (`callClosed`), and swap the
 * rail's old daily draw for the daily bonus (nothing on the rail pays for a tap any more). Needs core/trade
 * initialised first, for the rail.
 */
export function init(): void {
  if (started) return;
  started = true;
  if (!SEAMS.points) ST.pts = 10000; /* one wallet: Live predictions spend from it too (with a server, its balance) */
  on('callClosed', (c) => onCallClosed(c as Call));
  /* the rail's daily slot is the daily bonus now. The guards only matter while core/trade is not there yet. */
  if (Array.isArray(RAIL.promos)) RAIL.promos = RAIL.promos.filter((p: { id: string }) => p.id !== 'draw');
  if (typeof RAIL.add === 'function') RAIL.add({ id: 'daily', label: 'Daily bonus', sub: `+${dailyAmt()} coins`, fn: claimDaily });
}
