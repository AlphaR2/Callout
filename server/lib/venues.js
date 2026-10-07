// @ts-check
// R415 (teammate line) · Venues on the server: the registry, the control calls to a venue, and the events a venue sends back.
// The principle is R107: the display is never the score. A venue's widget shows a player their account; the numbers EarnDuel
// uses (equity, positions, fills) arrive here, from the venue's servers, in order, once, and only inside the trading window.
// A venue is paper or real money as the venue decides (it owns the account and the funds); EarnDuel never places an order.
//
//   registry     reference (ready, paper money) · nectarfi (awaiting the partner's details). A venue is "ready" when it has
//                an API base here; its browser address is separate (publicBase) because a guest's browser may reach it by
//                another name than the server does.
//   control      register a contest, make a seat's account, set the trading state, flatten, close: EarnDuel → the venue.
//   ingest       the venue's events → verified (HMAC when a secret is set or the venue requires it), de-duplicated by
//                (account, seq), pulled when a gap shows, outside-the-window fills refused, folded into one state per room.
//   fold         equity, return, open positions and a reconciliation of fills against the venue's snapshots (D42).
import { createHmac, timingSafeEqual } from 'node:crypto';

const MARKETS = ['SOL-PERP', 'BTC-PERP', 'JUP/USDC'];
/** the venues EarnDuel knows. Keys and addresses come from the environment, never from this file. */
export function venueRegistry(env = process.env) {
  const ref = env.VENUE_REFERENCE_URL || 'http://localhost:4175', refPublic = env.VENUE_REFERENCE_PUBLIC_URL || 'http://127.0.0.1:4175';
  return {
    /* R419 · EarnDuel's own paper venue is what "Paper" means for players on their own devices: real orders, fills and positions with paper credit.
       On a deployment it is ready only once its address is set (a stand-in address on localhost is for local runs). */
    reference: { id: 'reference', name: 'Test venue', dev: true, /* R424: there is one Paper (EarnDuel's own engine); this is the developers' stand-in partner for venue work */ kind: 'perp-dex', blurb: 'A stand-in partner for building venue support (developers only): a venue in its own iframe, with its own accounts, orders and signed events.', funds: 'paper', fundsLine: '10,000 paper credit per player, made by the venue', markets: MARKETS, startBalance: 10000, apiBase: ref, publicBase: refPublic, widgetPath: '/widget', signing: env.VENUE_REFERENCE_SECRET ? 'hmac' : 'none', launch: 'session', secretEnv: 'VENUE_REFERENCE_SECRET', status: (env.VENUE_REFERENCE_URL || !env.VERCEL) ? 'ready' : 'awaiting', note: (env.VENUE_REFERENCE_URL || !env.VERCEL) ? undefined : 'Developers only: set VENUE_REFERENCE_URL and VENUE_REFERENCE_PUBLIC_URL to where the test venue runs (docs/DEPLOY.md).', brand: { color: '#F5B83D', letter: 'R' }, eligibility: 'Anyone: paper money only' },
    nectarfi: { id: 'nectarfi', name: 'NectarFi', kind: 'app', blurb: 'A crypto and banking app. Players trade inside NectarFi’s own screen with their own account.', funds: 'set by NectarFi', fundsLine: 'Paper or real funds: NectarFi decides and says so', markets: [], startBalance: 10000, apiBase: env.VENUE_NECTARFI_URL || '', publicBase: env.VENUE_NECTARFI_PUBLIC_URL || '', widgetPath: env.VENUE_NECTARFI_WIDGET_PATH || '/earnduel', signing: 'hmac', launch: 'token', secretEnv: 'VENUE_NECTARFI_SECRET', status: env.VENUE_NECTARFI_URL && env.VENUE_NECTARFI_PUBLIC_URL ? 'ready' : 'awaiting', brand: { color: '#F4C542', letter: 'N' }, eligibility: 'Set by NectarFi (light verification)', note: 'Waiting for NectarFi’s widget address, keys and sandbox. See docs/venues/nectarfi-integration.html.' }
  };
}
const pub = v => ({ id: v.id, name: v.name, paper: !!v.paper, dev: !!v.dev /* R424: the test venue is listed only on a developer's browser */, kind: v.kind, blurb: v.blurb, funds: v.funds, fundsLine: v.fundsLine, markets: v.markets, startBalance: v.startBalance, status: v.status, brand: v.brand, eligibility: v.eligibility, note: v.note || null });

const err = (status, code, message) => Object.assign(new Error(message), { status, code });
const emptyState = (venueId) => ({ venue: venueId, registered: false, trading: { state: 'locked', at: 0 }, windows: [], accounts: {}, pending: {}, audit: [], counts: { applied: 0, duplicates: 0, gaps: 0, outside: 0, pulled: 0 } });

export function venueService(env = process.env, fetchImpl = globalThis.fetch, store, clock = () => Date.now()) {
  const REG = venueRegistry(env);
  const get = id => (id && REG[id]) || null;
  const secretOf = v => (v.secretEnv && env[v.secretEnv]) || '';

  /* ---------------- control: EarnDuel → the venue ---------------- */
  async function call(v, method, path, body) {
    if (!v.apiBase) throw err(503, 'venue_not_ready', v.name + ' is not connected to this server yet');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetchImpl(v.apiBase.replace(/\/$/, '') + '/api/earnduel/v1' + path + (method === 'GET' && body ? '?' + new URLSearchParams(body) : ''), { method, signal: ctl.signal, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
      let b = {}; try { b = await r.json(); } catch { b = {}; }
      return { status: r.status, body: b };
    } catch (e) { throw err(502, 'venue_unreachable', v.name + ' did not answer'); }
    finally { clearTimeout(t); }
  }
  const load = async (room) => (await store.getDoc(room.id, 'venue')) || emptyState(room.drum && room.drum.venue);
  const save = (room, st) => store.putDoc(room.id, 'venue', st);

  /** the room's venue, if it is a venue room and the venue is one we know */
  const of = room => (room && room.play === 'canvas' && room.drum && room.drum.venue) ? get(room.drum.venue) : null;

  async function register(room, st) {
    const v = of(room); if (!v) throw err(400, 'no_venue', 'this room has no venue');
    const r = await call(v, 'PUT', '/contests/' + room.id, { name: room.name, startBalance: v.startBalance, markets: v.markets.length ? v.markets : undefined, roundMin: room.drum && room.drum.roundMin });
    if (r.status >= 400) throw err(502, 'venue_refused', 'the venue refused the contest');
    st.registered = true; return st;
  }

  /** a guest's account: made by the venue (paper credit, or the venue's own funding), then reported back as signed events */
  async function link(room, pass) {
    const v = of(room); if (!v) throw err(400, 'no_venue', 'this room has no venue');
    if (v.status !== 'ready') throw err(409, 'venue_not_ready', v.name + ' is not ready yet');
    const st = await load(room); if (!st.registered) await register(room, st);
    const r = await call(v, 'POST', '/contests/' + room.id + '/accounts', { seat: pass.seat, handle: pass.name });
    if (r.status >= 400) throw err(502, 'venue_refused', (r.body && r.body.message) || 'the venue could not make your account');
    const b = r.body, a = st.accounts[b.account] || (st.accounts[b.account] = { account: b.account, lastSeq: 0 });
    Object.assign(a, { pass: pass.id, seat: pass.seat, handle: pass.name, status: 'funded', start: Number(b.startBalance) || v.startBalance, equity: a.equity != null ? a.equity : (Number(b.startBalance) || v.startBalance), balance: a.balance != null ? a.balance : (Number(b.startBalance) || v.startBalance), unrealized: a.unrealized || 0, margin: a.margin || 0, positions: a.positions || [], fills: a.fills || 0, closed: a.closed || 0, foldRealized: a.foldRealized || 0, widget: b.widget || (v.launch === 'token' ? (v.widgetPath || '/widget') + '?mode=player' : '/widget?s=' + b.session), linkedAt: a.linkedAt || clock() });
    await save(room, st);
    return view(room, st, a);
  }
  /** what a guest's page may know about their own venue account */
  function view(room, st, a) {
    const v = of(room); return { venue: v.id, paper: !!v.paper, launch: v.launch === 'token', name: v.name, funds: v.funds, fundsLine: v.fundsLine, blurb: v.blurb, brand: v.brand, eligibility: v.eligibility, status: a ? a.status : 'not_linked', start: a ? a.start : v.startBalance, account: a ? a.account : null, url: a ? v.publicBase.replace(/\/$/, '') + a.widget + (a.widget.indexOf('?') >= 0 ? '&p=' : '?p=') : null };
  }
  /** the launch token for a linked guest: signed by EarnDuel, for this seat and this contest, a couple of minutes long */
  async function launchFor(room, pass, launch) {
    const v = of(room); if (!v) throw err(400, 'no_venue', 'this room has no venue'); if (v.launch !== 'token') throw err(400, 'no_launch', v.name + ' does not use launch tokens');
    const st = await load(room), a = accountOfPass(st, pass.id); if (!a || a.status !== 'funded') throw err(409, 'venue_not_linked', 'make your account first');
    return launch.mint({ aud: v.id, sub: a.account, contest: room.id, seat: pass.seat, mode: 'player' });
  }
  const accountOfPass = (st, passId) => Object.values(st.accounts).find(a => a.pass === passId) || null;
  async function forPass(room, pass, parentOrigin) {
    const v = of(room); if (!v) return null; const st = await load(room), a = accountOfPass(st, pass.id), o = view(room, st, a);
    if (o.url) o.url = o.url.replace(/&p=$/, '') + (parentOrigin ? '&p=' + encodeURIComponent(parentOrigin) : ''); return o;
  }
  async function linked(room, pass) { const v = of(room); if (!v) return true; const st = await load(room), a = accountOfPass(st, pass.id); return !!(a && a.status === 'funded'); }

  /* ---------------- the trading window ---------------- */
  /** open, locked, close_only or closed. A window is a span in which an open state held; fills are only valid inside one. */
  async function setTrading(room, state, reason) {
    const v = of(room); if (!v) return null; if (!['open', 'locked', 'closed', 'close_only'].includes(state)) throw err(400, 'bad_state', 'unknown trading state');
    const st = await load(room); if (!st.registered) await register(room, st);
    const at = clock(), was = st.trading.state;
    if (state === was || was === 'closed') return st.trading; /* a closed contest stays closed: the console's last tick must not reopen or relock it */
    const open = s => s === 'open' || s === 'close_only', last = st.windows[st.windows.length - 1];
    if (open(state) && !open(was)) st.windows.push({ from: at, to: null }); else if (!open(state) && open(was) && last && last.to == null) last.to = at;
    st.trading = { state, at, reason: reason || '' };
    await save(room, st);
    try { await call(v, 'PUT', '/contests/' + room.id + '/trading', { state, effectiveAt: at, reason: reason || '' }); } catch (e) { st.audit.unshift({ at, note: 'the venue did not take the trading state: ' + e.message }); await save(room, st); throw e; }
    return st.trading;
  }
  async function flatten(room, seat) { const v = of(room); if (!v) return null; const r = await call(v, 'POST', '/contests/' + room.id + '/flatten', seat ? { seat } : {}); return r.body; }
  async function close(room) { const v = of(room); if (!v) return null; const st = await load(room); const at = clock(), last = st.windows[st.windows.length - 1]; if (last && last.to == null) last.to = at; st.trading = { state: 'closed', at, reason: 'the event ended' }; await save(room, st); try { await call(v, 'POST', '/contests/' + room.id + '/close', {}); } catch { /* the venue is down: the room is closed on our side regardless */ } return st.trading; }
  async function announce(room, text, kind) { const v = of(room); if (!v) return; try { await call(v, 'POST', '/contests/' + room.id + '/announce', { text, kind }); } catch { /* an announcement is a courtesy */ } }

  /* ---------------- events: the venue → EarnDuel ---------------- */
  /** authenticate a delivery. 'hmac': the signature over "<timestamp>.<raw body>" with the venue's shared secret, ±5 minutes. 'none' (paper demo venues): accepted, but a signature that is present must be right. */
  function authenticate(v, headers, raw) {
    const secret = secretOf(v), sig = String(headers['x-ed-signature'] || ''), ts = String(headers['x-ed-timestamp'] || '');
    if (v.signing === 'hmac' && !secret) throw err(503, 'venue_not_configured', v.name + ' has no signing secret on this server');
    /* a deployment (Vercel) never accepts unsigned events: anyone on the internet could post a fill. Local runs and tests may. */
    if (!sig && v.signing !== 'hmac') { if (env.VERCEL && env.ED_ALLOW_UNSIGNED_VENUES !== '1') throw err(503, 'venue_not_configured', v.name + ' must sign its events on a deployment: set ' + v.secretEnv + ' here and on the venue'); return 'unsigned'; }
    if (!secret) throw err(401, 'bad_signature', 'this venue is not set up for signed events');
    if (!sig.startsWith('v1=') || !ts) throw err(401, 'bad_signature', 'a signature and a timestamp are required');
    if (Math.abs(clock() / 1000 - Number(ts)) > 300) throw err(401, 'stale_signature', 'the timestamp is more than 5 minutes off');
    const want = createHmac('sha256', secret).update(ts + '.' + raw).digest('hex'), got = sig.slice(3);
    if (want.length !== got.length || !timingSafeEqual(Buffer.from(want), Buffer.from(got))) throw err(401, 'bad_signature', 'the signature does not match');
    return 'signed';
  }
  const inWindow = (st, ts) => st.windows.some(w => ts >= w.from - 1500 && (w.to == null || ts <= w.to + 1500));

  /** apply one event to the room's state. Returns what it did. */
  async function apply(room, st, e, ctx) {
    const a = st.accounts[e.account] || (st.accounts[e.account] = { account: e.account, lastSeq: 0, seat: e.seat, handle: e.handle, status: 'linking', start: 0, equity: 0, balance: 0, unrealized: 0, margin: 0, positions: [], fills: 0, closed: 0, foldRealized: 0 });
    if (!a.pass) { const p = room.passes.find(x => x.seat === e.seat && x.status !== 'revoked'); if (p) a.pass = p.id; }
    const d = e.data || {};
    switch (e.type) {
      case 'account.funded': a.status = 'funded'; a.start = Number(d.start) || a.start; if (d.player) a.player = String(d.player).slice(0, 64); /* VCP 1.0: the linked player's anonymous venue id */ if (!a.equity) { a.equity = a.start; a.balance = a.start; } break;
      case 'account.linked': if (a.status === 'linking') a.status = 'linked'; break;
      case 'order.filled':
        if (!inWindow(st, e.ts)) { st.counts.outside++; st.audit.unshift({ at: clock(), note: 'a fill outside the trading window was ignored (' + a.seat + ' seq ' + e.seq + ')' }); ctx.ignored++; break; }
        a.fills++; a.foldRealized += Number(d.realized) || 0; ctx.fills.push({ seat: a.seat, market: d.market, side: d.side, qty: d.qty, price: d.price }); break;
      case 'position.closed': a.closed++; break;
      case 'balance.snapshot': {
        a.equity = Number(d.equity); a.balance = Number(d.balance); a.unrealized = Number(d.unrealized); a.margin = Number(d.margin) || 0; if (d.start) a.start = Number(d.start); a.fees = Number(d.fees) || 0; a.realized = Number(d.realized) || 0; a.updatedAt = e.ts;
        /* D42: our fold of fills against the venue's own books; a disagreement holds this seat's score, not the show */
        const diff = Math.abs((Number(d.realized) || 0) - a.foldRealized); a.mismatch = a.fills > 0 && !a.gapOpen && diff > 0.5 ? { snapshot: Number(d.realized) || 0, fold: Math.round(a.foldRealized * 100) / 100 } : null; break; }
      case 'position.snapshot': a.positions = Array.isArray(d.positions) ? d.positions.slice(0, 8) : []; break;
      default: break;
    }
    a.lastSeq = e.seq; st.counts.applied++; ctx.applied++;
  }

  /** a batch of events from a venue: verified, de-duplicated, in order; a gap is pulled from the venue before anything after it applies */
  async function ingest(rooms, venueId, headers, raw, body) {
    const v = get(venueId); if (!v) throw err(404, 'no_venue', 'no such venue');
    const how = authenticate(v, headers, raw);
    const events = (Array.isArray(body && body.events) ? body.events : body && body.type ? [body] : []).filter(e => e && e.account && e.type && Number.isInteger(e.seq) && e.contest);
    if (!events.length) return { how, applied: 0, duplicates: 0 };
    const byRoom = new Map(); for (const e of events) { const l = byRoom.get(e.contest) || []; l.push(e); byRoom.set(e.contest, l); }
    const total = { how, applied: 0, duplicates: 0, gaps: 0, ignored: 0, unknown: 0 };
    for (const [roomId, list] of byRoom) {
      let room; try { room = await rooms.get(roomId); } catch { total.unknown += list.length; continue; }
      if (!of(room) || of(room).id !== v.id) { total.unknown += list.length; continue; }
      const st = await load(room), ctx = { applied: 0, ignored: 0, fills: [] };
      list.sort((x, y) => x.account === y.account ? x.seq - y.seq : String(x.account).localeCompare(String(y.account)));
      for (const e of list) {
        const a = st.accounts[e.account], last = a ? a.lastSeq : 0;
        if (e.seq <= last) { st.counts.duplicates++; total.duplicates++; continue; }
        if (e.seq > last + 1) {
          /* a gap: pull what is missing from the venue, apply it, then this event (R108) */
          st.counts.gaps++; total.gaps++; if (a) a.gapOpen = true;
          let got = []; try { const r = await call(v, 'GET', '/accounts/' + e.account + '/events', { after: String(last) }); got = (r.body && r.body.events) || []; } catch { got = []; }
          for (const g of got.filter(x => x.seq > last).sort((x, y) => x.seq - y.seq)) { const cur = (st.accounts[g.account] || { lastSeq: 0 }).lastSeq; if (g.seq === cur + 1) { await apply(room, st, g, ctx); st.counts.pulled++; } }
          if (a) a.gapOpen = false;
          const now = (st.accounts[e.account] || { lastSeq: 0 }).lastSeq;
          if (e.seq !== now + 1) { (st.pending[e.account] = st.pending[e.account] || []).push(e); if (st.pending[e.account].length > 200) st.pending[e.account].shift(); continue; }
        }
        await apply(room, st, e, ctx);
        /* anything held for this account that now fits */
        const held = st.pending[e.account]; if (held && held.length) { held.sort((x, y) => x.seq - y.seq); while (held.length && held[0].seq <= (st.accounts[e.account].lastSeq + 1)) { const h = held.shift(); if (h.seq === st.accounts[e.account].lastSeq + 1) await apply(room, st, h, ctx); } }
      }
      st.updatedAt = clock(); await save(room, st);
      for (const f of ctx.fills.slice(0, 20)) { try { await rooms.appendVenue(room.id, 'venue.fill', { seat: f.seat, market: f.market, side: f.side, qty: f.qty, price: f.price }); } catch { /* the ledger never blocks a fill */ } }
      total.applied += ctx.applied; total.ignored += ctx.ignored;
    }
    return total;
  }

  /* ---------------- the fold: what the console and the stage read ---------------- */
  async function board(room) {
    const v = of(room); if (!v) return null; const st = await load(room);
    /** @type {any[]} */ const rows = Object.values(st.accounts).filter(a => a.status === 'funded' || a.status === 'linked').map(a => ({ account: a.account, pass: a.pass || null, seat: a.seat, handle: a.handle, status: a.status, start: a.start, equity: a.equity, balance: a.balance, unrealized: a.unrealized, margin: a.margin, net: Math.round(((a.realized || 0) - (a.fees || 0)) * 100) / 100 /* R424 · the rank: realised profit after fees (VCP 1.0) */, open: Math.round((a.unrealized || 0) * 100) / 100, ret: a.start ? Math.round(((a.realized || 0) - (a.fees || 0)) / a.start * 10000) / 100 : 0, positions: a.positions || [], fills: a.fills, closed: a.closed, held: !!a.mismatch, mismatch: a.mismatch || null, updatedAt: a.updatedAt || null }));
    rows.sort((x, y) => (y.net - x.net) || (y.equity - x.equity)); /* R424: realised profit; equity only breaks a tie */ rows.forEach((r, i) => { r.rank = i + 1; });
    return { venue: pub(v), trading: st.trading, windows: st.windows, registered: st.registered, counts: st.counts, audit: st.audit.slice(0, 10), rows };
  }

  return { list: () => Object.values(REG).map(pub), get, pub, of, link, forPass, launchFor, linked, setTrading, flatten, close, announce, ingest, board, register: async room => { const st = await load(room); await register(room, st); await save(room, st); return st; }, authenticate };
}
