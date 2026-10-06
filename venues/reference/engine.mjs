// The reference venue's market and account engine (paper money).
// A venue the way a real one is built: a price process per market, an order book, an order matcher, accounts with
// margin and positions, fees, take-profit and stop. It knows nothing about EarnDuel; the server wraps it.
// Everything is deterministic for a seed and a clock, so tests can replay it.

export const MARKETS = [
  { id: 'SOL-PERP', name: 'SOL-PERP', kind: 'perp', base: 'SOL', quote: 'USD', tick: 0.01, lot: 0.01, price: 148.2, vol: 0.00085, maxLev: 10, depth: 600 },
  { id: 'BTC-PERP', name: 'BTC-PERP', kind: 'perp', base: 'BTC', quote: 'USD', tick: 0.5, lot: 0.001, price: 67420, vol: 0.0006, maxLev: 10, depth: 8 },
  { id: 'JUP/USDC', name: 'JUP/USDC', kind: 'spot', base: 'JUP', quote: 'USDC', tick: 0.0001, lot: 1, price: 0.874, vol: 0.0012, maxLev: 1, depth: 90000 }
];
export const FEES = { taker: 0.0005, maker: 0.0002 };
export const RULES = { maxOpen: 3 };

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const round = (x, step) => Math.round(x / step) * step;
const dec = step => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
export const fix = (x, step) => Number(round(x, step).toFixed(dec(step) + 2));

/** the markets: a mean-reverting random walk with momentum, 2 ticks a second, 1-second candles kept for two hours */
export function createMarkets({ seed = 7, now = Date.now, saved = null } = {}) {
  const r = rng(seed), M = {};
  for (const m of MARKETS) M[m.id] = { ...m, mid: saved && saved[m.id] ? saved[m.id].mid : m.price, anchor: m.price, prev: 0, candles: saved && saved[m.id] ? saved[m.id].candles || [] : [], t: 0 };
  function step(at) {
    const t = at == null ? now() : at;
    for (const m of Object.values(M)) {
      const pull = (m.anchor - m.mid) / m.anchor * 0.02, ret = m.vol * gauss(r) * 0.7 + 0.18 * m.prev + pull; m.prev = ret;
      m.mid = Math.max(m.tick * 10, fix(m.mid * (1 + ret), m.tick)); m.t = t;
      const sec = Math.floor(t / 1000), c = m.candles[m.candles.length - 1];
      if (c && c.time === sec) { c.high = Math.max(c.high, m.mid); c.low = Math.min(c.low, m.mid); c.close = m.mid; c.n++; }
      else { m.candles.push({ time: sec, open: m.mid, high: m.mid, low: m.mid, close: m.mid, n: 1 }); if (m.candles.length > 7200) m.candles.shift(); }
    }
  }
  /* a venue that has been running: half an hour of history, so the first chart is not empty */
  if (!saved || !saved[MARKETS[0].id] || !(saved[MARKETS[0].id].candles || []).length) { const t0 = now(); const back = 1800; for (let i = back; i > 0; i--) step(t0 - i * 1000); for (const m of Object.values(M)) m.t = t0; }
  /** the order book around the mid: 12 levels a side, sizes that breathe with the time */
  function book(id, t = now()) {
    const m = M[id], half = Math.max(m.tick, m.tick * Math.round(m.mid * 0.00012 / m.tick)), bids = [], asks = [];
    for (let i = 0; i < 12; i++) {
      const w = 0.55 + 0.45 * Math.sin(t / 1900 + i * 1.7 + m.mid), size = Math.max(m.lot, fix(m.depth * (0.25 + i * 0.22) * w, m.lot));
      asks.push({ price: fix(m.mid + half + i * m.tick * Math.max(1, Math.round(m.mid * 0.0001 / m.tick)), m.tick), size });
      bids.push({ price: fix(m.mid - half - i * m.tick * Math.max(1, Math.round(m.mid * 0.0001 / m.tick)), m.tick), size: Math.max(m.lot, fix(m.depth * (0.25 + i * 0.22) * (1.1 - w * 0.4), m.lot)) });
    }
    return { bids, asks, bid: bids[0].price, ask: asks[0].price, mid: m.mid };
  }
  /** candles at a timeframe (seconds) from the 1-second series, optionally only up to a time (the spectator's delay) */
  function candles(id, tf = 15, until = Infinity, limit = 300) {
    const src = M[id].candles, out = []; let cur = null;
    for (const c of src) { if (c.time * 1000 > until) break; const k = Math.floor(c.time / tf) * tf; if (cur && cur.time === k) { cur.high = Math.max(cur.high, c.high); cur.low = Math.min(cur.low, c.low); cur.close = c.close; } else { cur = { time: k, open: c.open, high: c.high, low: c.low, close: c.close }; out.push(cur); } }
    return out.slice(-limit);
  }
  return { M, step, book, candles, save: () => Object.fromEntries(Object.entries(M).map(([k, m]) => [k, { mid: m.mid, candles: m.candles.slice(-1800) }])) };
}

let nid = 0; const uid = p => p + '_' + Date.now().toString(36) + (++nid).toString(36);

/** an account: cash, positions, resting orders and the fills it has had */
export function createAccount({ id, contest, seat, handle, start = 10000 }) {
  return { id, contest, seat, handle, start, balance: start, positions: {}, orders: [], fills: [], realized: 0, fees: 0, closed: 0, peak: start, ack: false, createdAt: Date.now() };
}

const sideSign = s => s === 'buy' || s === 'long' ? 1 : -1;
/** unrealised P&L of a position at a price */
export const upnl = (p, mark) => (mark - p.entry) * p.qty * (p.side === 'long' ? 1 : -1);
export function equity(acct, markets) {
  let u = 0, used = 0;
  for (const [id, p] of Object.entries(acct.positions)) { const mk = markets.M[id].mid; u += upnl(p, mk); used += p.margin; }
  const eq = acct.balance + u; return { equity: eq, unrealized: u, used, free: eq - used };
}
export function snapshotOf(acct, markets) {
  const e = equity(acct, markets);
  return { balance: fix(acct.balance, 0.01), equity: fix(e.equity, 0.01), unrealized: fix(e.unrealized, 0.01), margin: fix(e.used, 0.01), free: fix(e.free, 0.01), start: acct.start, realized: fix(acct.realized, 0.01), fees: fix(acct.fees, 0.01),
    positions: Object.entries(acct.positions).map(([id, p]) => ({ market: id, side: p.side, qty: p.qty, entry: fix(p.entry, markets.M[id].tick), mark: markets.M[id].mid, upnl: fix(upnl(p, markets.M[id].mid), 0.01), lev: p.lev, margin: fix(p.margin, 0.01), tp: p.tp || null, sl: p.sl || null })) };
}

const reject = (acct, reason, o) => ({ rejected: { reason, order: o } });

/** place an order. Returns { order?, fills[], closed[], rejected? }. The caller has already checked the trading window. */
export function placeOrder(acct, markets, o, { now = Date.now() } = {}) {
  const m = markets.M[o.market]; if (!m) return reject(acct, 'unknown_market', o);
  const side = o.side === 'long' ? 'buy' : o.side === 'short' ? 'sell' : o.side; if (side !== 'buy' && side !== 'sell') return reject(acct, 'bad_side', o);
  const qty = fix(Number(o.qty), m.lot); if (!(qty >= m.lot)) return reject(acct, 'size_too_small', o);
  const type = o.type === 'limit' ? 'limit' : 'market', lev = Math.max(1, Math.min(m.maxLev, Math.round(Number(o.lev) || 1)));
  const pos = acct.positions[m.id], opening = !pos || pos.side === (side === 'buy' ? 'long' : 'short');
  if (m.kind === 'spot' && side === 'sell' && !pos) return reject(acct, 'spot_cannot_short', o);
  if (o.reduceOnly && opening) return reject(acct, 'reduce_only', o);
  if (opening && !pos && Object.keys(acct.positions).length >= RULES.maxOpen) return reject(acct, 'max_open_positions', o);
  const bk = markets.book(m.id, now), refPx = type === 'limit' ? Number(o.price) : (side === 'buy' ? bk.ask : bk.bid);
  if (type === 'limit' && !(refPx > 0)) return reject(acct, 'bad_price', o);
  if (opening) { const need = (qty * refPx) / (m.kind === 'spot' ? 1 : lev) + qty * refPx * FEES.taker, e = equity(acct, markets); if (need > e.free + 1e-9) return reject(acct, 'insufficient_margin', o); }
  const order = { id: uid('ord'), market: m.id, side, type, qty, price: type === 'limit' ? fix(refPx, m.tick) : null, lev, reduceOnly: !!o.reduceOnly, tp: o.tp ? Number(o.tp) : null, sl: o.sl ? Number(o.sl) : null, status: 'open', at: now };
  const crosses = type === 'market' || (side === 'buy' ? order.price >= bk.ask : order.price <= bk.bid);
  if (!crosses) { acct.orders.push(order); return { order, fills: [], closed: [] }; }
  return { order, ...execute(acct, markets, order, bk, now, type === 'market') };
}

/** match an order against the ladder; the rest of a limit order rests */
function execute(acct, markets, order, bk, now, taker) {
  const m = markets.M[order.market], levels = (order.side === 'buy' ? bk.asks : bk.bids).map(l => ({ ...l })), fills = [], closed = [];
  let left = order.qty;
  for (const l of levels) {
    if (left <= 0) break; if (order.type === 'limit' && (order.side === 'buy' ? l.price > order.price : l.price < order.price)) break;
    const q = Math.min(left, l.size); if (q <= 0) continue; fills.push(fillAt(acct, markets, order, q, order.type === 'limit' ? Math.min(order.side === 'buy' ? order.price : Infinity, l.price) || l.price : l.price, taker, now, closed)); left = fix(left - q, m.lot);
  }
  if (left > 0 && order.type === 'market') { const worst = levels[levels.length - 1].price * (order.side === 'buy' ? 1.0015 : 0.9985); fills.push(fillAt(acct, markets, order, left, fix(worst, m.tick), true, now, closed)); left = 0; }
  order.filledQty = fix(order.qty - left, m.lot);
  if (left > 0) { order.qty = left; order.status = 'open'; acct.orders.push(order); } else order.status = 'filled';
  return { fills, closed };
}

/** apply one fill to the account: open, add, reduce, close or flip; fees; realised P&L; margin; protective orders */
function fillAt(acct, markets, order, qty, price, taker, now, closed) {
  const m = markets.M[order.market], dir = order.side === 'buy' ? 'long' : 'short', fee = qty * price * (taker ? FEES.taker : FEES.maker);
  acct.balance -= fee; acct.fees += fee;
  let pos = acct.positions[m.id], realized = 0, effect = 'open';
  if (!pos) { acct.positions[m.id] = pos = { side: dir, qty, entry: price, lev: order.lev, margin: (qty * price) / (m.kind === 'spot' ? 1 : order.lev), tp: order.tp, sl: order.sl, at: now }; }
  else if (pos.side === dir) { const nq = pos.qty + qty; pos.entry = (pos.entry * pos.qty + price * qty) / nq; pos.qty = fix(nq, m.lot); pos.margin = (pos.qty * pos.entry) / (m.kind === 'spot' ? 1 : pos.lev); effect = 'add'; if (order.tp) pos.tp = order.tp; if (order.sl) pos.sl = order.sl; }
  else {
    const cq = Math.min(qty, pos.qty); realized = (price - pos.entry) * cq * (pos.side === 'long' ? 1 : -1); acct.balance += realized; acct.realized += realized; pos.qty = fix(pos.qty - cq, m.lot); pos.margin = (pos.qty * pos.entry) / (m.kind === 'spot' ? 1 : pos.lev); effect = 'reduce';
    if (pos.qty <= 0) { closed.push({ market: m.id, side: pos.side, qty: cq, entry: fix(pos.entry, m.tick), exit: price, realized: fix(realized, 0.01), at: now }); delete acct.positions[m.id]; acct.closed++; effect = 'close'; const rest = fix(qty - cq, m.lot); if (rest > 0 && m.kind !== 'spot') { acct.positions[m.id] = { side: dir, qty: rest, entry: price, lev: order.lev, margin: (rest * price) / order.lev, tp: order.tp, sl: order.sl, at: now }; effect = 'flip'; } }
  }
  const f = { id: uid('fil'), order: order.id, market: m.id, side: order.side, qty, price: fix(price, m.tick), fee: fix(fee, 0.0001), taker, realized: fix(realized, 0.01), effect, at: now };
  acct.fills.push(f); if (acct.fills.length > 500) acct.fills.shift();
  const e = equity(acct, markets); acct.peak = Math.max(acct.peak, e.equity);
  return f;
}

export function cancelOrder(acct, id) { const i = acct.orders.findIndex(o => o.id === id); if (i < 0) return null; const [o] = acct.orders.splice(i, 1); o.status = 'cancelled'; return o; }

/** close a position at the book (a flatten, or the Close button) */
export function closePosition(acct, markets, id, { now = Date.now() } = {}) {
  const p = acct.positions[id]; if (!p) return { fills: [], closed: [] };
  return placeOrder(acct, markets, { market: id, side: p.side === 'long' ? 'sell' : 'buy', type: 'market', qty: p.qty, lev: p.lev, reduceOnly: true }, { now });
}
export function flatten(acct, markets, opts) { const out = { fills: [], closed: [] }; for (const id of Object.keys(acct.positions)) { const r = closePosition(acct, markets, id, opts); out.fills.push(...r.fills); out.closed.push(...r.closed); } acct.orders = []; return out; }

/** each tick: resting limit orders that the price reached, then take-profit and stop on positions */
export function sweep(acct, markets, { now = Date.now() } = {}) {
  const out = { fills: [], closed: [] };
  for (const o of acct.orders.slice()) {
    const bk = markets.book(o.market, now), hit = o.side === 'buy' ? bk.ask <= o.price : bk.bid >= o.price; if (!hit) continue;
    acct.orders.splice(acct.orders.indexOf(o), 1); const e = execute(acct, markets, o, bk, now, false); out.fills.push(...e.fills); out.closed.push(...e.closed);
  }
  for (const [id, p] of Object.entries(acct.positions)) {
    const mk = markets.M[id].mid, hitTp = p.tp && (p.side === 'long' ? mk >= p.tp : mk <= p.tp), hitSl = p.sl && (p.side === 'long' ? mk <= p.sl : mk >= p.sl);
    if (hitTp || hitSl) { const r = closePosition(acct, markets, id, { now }); out.fills.push(...r.fills); out.closed.push(...r.closed.map(c => ({ ...c, trigger: hitTp ? 'take_profit' : 'stop' }))); }
  }
  return out;
}
