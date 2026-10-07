// Venues on the server: the registry, the control calls to a venue, and the events a venue sends back.
// The principle: the display is never the score. A venue's widget shows a player their account; the numbers EarnDuel uses
// (equity, positions, fills) arrive here from the venue's servers, in order, once, and only inside the trading window.
// The venue owns the account and the funds (paper or real); EarnDuel never places an order.
//
//   registry  reference (the test venue, developers only) · nectarfi (awaiting the partner's details)
//   control   register a contest, make a seat's account, set the trading state, flatten, close: EarnDuel → the venue
//   ingest    the venue's events → verified (HMAC), de-duplicated by (account, seq), pulled when a gap shows,
//             out-of-window fills refused, folded into one state per room
//   board     ranked by realised profit after fees; open P&L shown, never ranked; a fold that disagrees with the venue's
//             own snapshot holds that seat's score
// Ported from server/lib/venues.js (tag v7-final). M6 moves signing to RFC 9421 (Ed25519) per VCP 1.0.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pass, Room } from '@earnduel/contract';
import type { Store } from '../db/store';
import { ApiError } from '../lib/errors';
import type { LaunchService } from '../lib/launch';
import type { RoomService } from '../services/rooms';

const MARKETS = ['SOL-PERP', 'BTC-PERP', 'JUP/USDC'];

export interface VenueSettings {
  NODE_ENV: string;
  VENUE_REFERENCE_URL?: string | undefined;
  VENUE_REFERENCE_PUBLIC_URL?: string | undefined;
  VENUE_REFERENCE_SECRET?: string | undefined;
  VENUE_NECTARFI_URL?: string | undefined;
  VENUE_NECTARFI_PUBLIC_URL?: string | undefined;
  VENUE_NECTARFI_WIDGET_PATH?: string | undefined;
  VENUE_NECTARFI_SECRET?: string | undefined;
  ED_ALLOW_UNSIGNED_VENUES?: boolean | undefined;
}

interface VenueDef {
  id: string;
  name: string;
  dev: boolean;
  paper: boolean;
  kind: string;
  blurb: string;
  funds: string;
  fundsLine: string;
  markets: string[];
  startBalance: number;
  apiBase: string;
  publicBase: string;
  widgetPath: string;
  signing: 'hmac' | 'none';
  launch: 'session' | 'token';
  secret: string;
  secretEnv: string;
  status: 'ready' | 'awaiting';
  note?: string;
  brand: { color: string; letter: string };
  eligibility: string;
}

export function venueRegistry(env: VenueSettings): Record<string, VenueDef> {
  const prod = env.NODE_ENV === 'production';
  const refReady = !!env.VENUE_REFERENCE_URL || !prod;
  return {
    reference: {
      id: 'reference',
      name: 'Test venue',
      dev: true,
      paper: false,
      kind: 'perp-dex',
      blurb:
        'A stand-in partner for building venue support (developers only): a venue in its own iframe, with its own accounts, orders and signed events.',
      funds: 'paper',
      fundsLine: '10,000 paper credit per player, made by the venue',
      markets: MARKETS,
      startBalance: 10000,
      apiBase: env.VENUE_REFERENCE_URL ?? 'http://localhost:4175',
      publicBase: env.VENUE_REFERENCE_PUBLIC_URL ?? 'http://127.0.0.1:4175',
      widgetPath: '/widget',
      signing: env.VENUE_REFERENCE_SECRET ? 'hmac' : 'none',
      launch: 'session',
      secret: env.VENUE_REFERENCE_SECRET ?? '',
      secretEnv: 'VENUE_REFERENCE_SECRET',
      status: refReady ? 'ready' : 'awaiting',
      ...(refReady
        ? {}
        : {
            note: 'Developers only: set VENUE_REFERENCE_URL and VENUE_REFERENCE_PUBLIC_URL to where the test venue runs.',
          }),
      brand: { color: '#F5B83D', letter: 'R' },
      eligibility: 'Anyone: paper money only',
    },
    nectarfi: {
      id: 'nectarfi',
      name: 'NectarFi',
      dev: false,
      paper: false,
      kind: 'app',
      blurb: 'A crypto and banking app. Players trade inside NectarFi’s own screen with their own account.',
      funds: 'set by NectarFi',
      fundsLine: 'Paper or real funds: NectarFi decides and says so',
      markets: [],
      startBalance: 10000,
      apiBase: env.VENUE_NECTARFI_URL ?? '',
      publicBase: env.VENUE_NECTARFI_PUBLIC_URL ?? '',
      widgetPath: env.VENUE_NECTARFI_WIDGET_PATH ?? '/earnduel',
      signing: 'hmac',
      launch: 'token',
      secret: env.VENUE_NECTARFI_SECRET ?? '',
      secretEnv: 'VENUE_NECTARFI_SECRET',
      status: env.VENUE_NECTARFI_URL && env.VENUE_NECTARFI_PUBLIC_URL ? 'ready' : 'awaiting',
      note: 'Waiting for NectarFi’s widget address, keys and sandbox.',
      brand: { color: '#F4C542', letter: 'N' },
      eligibility: 'Set by NectarFi (light verification)',
    },
  };
}

const pub = (v: VenueDef) => ({
  id: v.id,
  name: v.name,
  paper: v.paper,
  dev: v.dev,
  kind: v.kind,
  blurb: v.blurb,
  funds: v.funds,
  fundsLine: v.fundsLine,
  markets: v.markets,
  startBalance: v.startBalance,
  status: v.status,
  brand: v.brand,
  eligibility: v.eligibility,
  note: v.note ?? null,
});

interface Account {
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
  widget?: string;
  linkedAt?: number;
  updatedAt?: number;
  gapOpen?: boolean;
  mismatch?: { snapshot: number; fold: number } | null;
}
type TradingState = 'open' | 'locked' | 'closed' | 'close_only';
interface VenueState {
  venue: string | null;
  registered: boolean;
  trading: { state: TradingState; at: number; reason?: string };
  windows: Array<{ from: number; to: number | null }>;
  accounts: Record<string, Account>;
  pending: Record<string, VenueEvent[]>;
  audit: Array<{ at: number; note: string }>;
  counts: { applied: number; duplicates: number; gaps: number; outside: number; pulled: number };
  updatedAt?: number;
}
interface VenueEvent {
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

const emptyState = (venueId: string | null): VenueState => ({
  venue: venueId,
  registered: false,
  trading: { state: 'locked', at: 0 },
  windows: [],
  accounts: {},
  pending: {},
  audit: [],
  counts: { applied: 0, duplicates: 0, gaps: 0, outside: 0, pulled: 0 },
});
const err = (status: number, code: string, message: string) => new ApiError(status, code, message);

export function venueService(
  env: VenueSettings,
  fetchImpl: typeof fetch,
  store: Store,
  clock: () => number = Date.now,
) {
  const REG = venueRegistry(env);
  const prod = env.NODE_ENV === 'production';
  const get = (id: string | null | undefined): VenueDef | null => (id && REG[id]) || null;

  /* ---------------- control: EarnDuel → the venue ---------------- */
  async function call(v: VenueDef, method: string, path: string, body?: Record<string, unknown>) {
    if (!v.apiBase) throw err(503, 'venue_not_ready', v.name + ' is not connected to this server yet');
    const ctl = new AbortController(),
      t = setTimeout(() => ctl.abort(), 6000);
    try {
      const qs = method === 'GET' && body ? '?' + new URLSearchParams(body as Record<string, string>) : '';
      const r = await fetchImpl(v.apiBase.replace(/\/$/, '') + '/api/earnduel/v1' + path + qs, {
        method,
        signal: ctl.signal,
        headers: { 'content-type': 'application/json' },
        ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
      });
      let b: Record<string, unknown> = {};
      try {
        b = (await r.json()) as Record<string, unknown>;
      } catch {
        b = {};
      }
      return { status: r.status, body: b };
    } catch {
      throw err(502, 'venue_unreachable', v.name + ' did not answer');
    } finally {
      clearTimeout(t);
    }
  }
  const load = async (room: Room) =>
    (await store.getDoc<VenueState>(room.id, 'venue')) ?? emptyState(room.drum.venue ?? null);
  const save = (room: Room, st: VenueState) => store.putDoc(room.id, 'venue', st);

  /** the room's venue, if it is a venue room and the venue is one we know */
  const of = (room: Room | null | undefined) =>
    room && room.play === 'canvas' && room.drum.venue ? get(room.drum.venue) : null;
  const need = (room: Room) =>
    of(room) ??
    (() => {
      throw err(400, 'no_venue', 'this room has no venue');
    })();

  async function register(room: Room, st: VenueState) {
    const v = need(room);
    const r = await call(v, 'PUT', '/contests/' + room.id, {
      name: room.name,
      startBalance: v.startBalance,
      markets: v.markets.length ? v.markets : undefined,
      roundMin: room.drum.roundMin,
    });
    if (r.status >= 400) throw err(502, 'venue_refused', 'the venue refused the contest');
    st.registered = true;
    return st;
  }

  const accountOfPass = (st: VenueState, passId: string) =>
    Object.values(st.accounts).find((a) => a.pass === passId) ?? null;

  /** what a guest's page may know about their own venue account */
  function view(room: Room, a: Account | null) {
    const v = need(room);
    return {
      venue: v.id,
      paper: v.paper,
      launch: v.launch === 'token',
      name: v.name,
      funds: v.funds,
      fundsLine: v.fundsLine,
      blurb: v.blurb,
      brand: v.brand,
      eligibility: v.eligibility,
      status: a ? a.status : ('not_linked' as const),
      start: a ? a.start : v.startBalance,
      account: a ? a.account : null,
      url: a && a.widget ? v.publicBase.replace(/\/$/, '') + a.widget + (a.widget.includes('?') ? '&p=' : '?p=') : null,
    };
  }

  /** a guest's account: made by the venue, then reported back as events */
  async function link(room: Room, pass: Pass) {
    const v = need(room);
    if (v.status !== 'ready') throw err(409, 'venue_not_ready', v.name + ' is not ready yet');
    const st = await load(room);
    if (!st.registered) await register(room, st);
    const r = await call(v, 'POST', '/contests/' + room.id + '/accounts', { seat: pass.seat, handle: pass.name });
    if (r.status >= 400)
      throw err(502, 'venue_refused', String(r.body.message ?? 'the venue could not make your account'));
    const b = r.body as { account: string; startBalance?: number; widget?: string; session?: string };
    const start = Number(b.startBalance) || v.startBalance;
    const a = (st.accounts[b.account] ??= {
      account: b.account,
      lastSeq: 0,
      status: 'linking',
      start,
      equity: start,
      balance: start,
      unrealized: 0,
      margin: 0,
      positions: [],
      fills: 0,
      closed: 0,
      foldRealized: 0,
    });
    Object.assign(a, {
      pass: pass.id,
      seat: pass.seat,
      handle: pass.name,
      status: 'funded',
      start,
      widget: b.widget ?? (v.launch === 'token' ? v.widgetPath + '?mode=player' : '/widget?s=' + b.session),
      linkedAt: a.linkedAt ?? clock(),
    });
    await save(room, st);
    return view(room, a);
  }

  async function forPass(room: Room, pass: Pass, parentOrigin: string) {
    if (!of(room)) return null;
    const st = await load(room);
    const o = view(room, accountOfPass(st, pass.id));
    if (o.url) o.url = o.url.replace(/&p=$|\?p=$/, (m) => (parentOrigin ? m + encodeURIComponent(parentOrigin) : ''));
    return o;
  }

  async function linked(room: Room, pass: Pass) {
    if (!of(room)) return true;
    const a = accountOfPass(await load(room), pass.id);
    return !!(a && a.status === 'funded');
  }

  /** the launch token for a linked guest: for this seat and this contest, a couple of minutes long */
  async function launchFor(room: Room, pass: Pass, launch: LaunchService) {
    const v = need(room);
    if (v.launch !== 'token') throw err(400, 'no_launch', v.name + ' does not use launch tokens');
    const a = accountOfPass(await load(room), pass.id);
    if (!a || a.status !== 'funded') throw err(409, 'venue_not_linked', 'make your account first');
    return launch.mint({ aud: v.id, sub: a.account, contest: room.id, seat: pass.seat ?? '', mode: 'player' });
  }

  /* ---------------- the trading window ---------------- */
  async function setTrading(room: Room, state: string, reason?: string) {
    const v = of(room);
    if (!v) return null;
    if (!['open', 'locked', 'closed', 'close_only'].includes(state))
      throw err(400, 'bad_state', 'unknown trading state');
    const st = await load(room);
    if (!st.registered) await register(room, st);
    const at = clock(),
      was = st.trading.state;
    if (state === was || was === 'closed') return st.trading; // a closed contest stays closed
    const open = (s: string) => s === 'open' || s === 'close_only';
    const last = st.windows[st.windows.length - 1];
    if (open(state) && !open(was)) st.windows.push({ from: at, to: null });
    else if (!open(state) && open(was) && last && last.to == null) last.to = at;
    st.trading = { state: state as TradingState, at, reason: reason ?? '' };
    await save(room, st);
    try {
      await call(v, 'PUT', '/contests/' + room.id + '/trading', { state, effectiveAt: at, reason: reason ?? '' });
    } catch (e) {
      st.audit.unshift({ at, note: 'the venue did not take the trading state: ' + (e as Error).message });
      await save(room, st);
      throw e;
    }
    return st.trading;
  }
  async function flatten(room: Room, seat?: string) {
    const v = of(room);
    if (!v) return null;
    return (await call(v, 'POST', '/contests/' + room.id + '/flatten', seat ? { seat } : {})).body;
  }
  async function close(room: Room) {
    const v = of(room);
    if (!v) return null;
    const st = await load(room),
      at = clock(),
      last = st.windows[st.windows.length - 1];
    if (last && last.to == null) last.to = at;
    st.trading = { state: 'closed', at, reason: 'the event ended' };
    await save(room, st);
    try {
      await call(v, 'POST', '/contests/' + room.id + '/close', {});
    } catch {
      /* the venue is down: the room is closed on our side regardless */
    }
    return st.trading;
  }
  async function announce(room: Room, text: string, kind: string) {
    const v = of(room);
    if (!v) return;
    try {
      await call(v, 'POST', '/contests/' + room.id + '/announce', { text, kind });
    } catch {
      /* an announcement is a courtesy */
    }
  }

  /* ---------------- events: the venue → EarnDuel ---------------- */
  /** 'hmac': the signature over "<timestamp>.<raw body>" with the venue's shared secret, ±5 minutes. Unsigned only off production. */
  function authenticate(v: VenueDef, headers: Record<string, unknown>, raw: string): 'signed' | 'unsigned' {
    const sig = String(headers['x-ed-signature'] ?? ''),
      ts = String(headers['x-ed-timestamp'] ?? '');
    if (v.signing === 'hmac' && !v.secret)
      throw err(503, 'venue_not_configured', v.name + ' has no signing secret on this server');
    if (!sig && v.signing !== 'hmac') {
      if (prod && !env.ED_ALLOW_UNSIGNED_VENUES)
        throw err(
          503,
          'venue_not_configured',
          v.name + ' must sign its events in production: set ' + v.secretEnv + ' here and on the venue',
        );
      return 'unsigned';
    }
    if (!v.secret) throw err(401, 'bad_signature', 'this venue is not set up for signed events');
    if (!sig.startsWith('v1=') || !ts) throw err(401, 'bad_signature', 'a signature and a timestamp are required');
    if (Math.abs(clock() / 1000 - Number(ts)) > 300)
      throw err(401, 'stale_signature', 'the timestamp is more than 5 minutes off');
    const want = createHmac('sha256', v.secret)
        .update(ts + '.' + raw)
        .digest('hex'),
      got = sig.slice(3);
    if (want.length !== got.length || !timingSafeEqual(Buffer.from(want), Buffer.from(got)))
      throw err(401, 'bad_signature', 'the signature does not match');
    return 'signed';
  }
  const inWindow = (st: VenueState, ts: number) =>
    st.windows.some((w) => ts >= w.from - 1500 && (w.to == null || ts <= w.to + 1500));

  interface Ctx {
    applied: number;
    ignored: number;
    fills: Array<{ seat?: string; market: unknown; side: unknown; qty: unknown; price: unknown }>;
  }
  function apply(room: Room, st: VenueState, e: VenueEvent, ctx: Ctx) {
    const a = (st.accounts[e.account] ??= {
      account: e.account,
      lastSeq: 0,
      ...(e.seat ? { seat: e.seat } : {}),
      ...(e.handle ? { handle: e.handle } : {}),
      status: 'linking',
      start: 0,
      equity: 0,
      balance: 0,
      unrealized: 0,
      margin: 0,
      positions: [],
      fills: 0,
      closed: 0,
      foldRealized: 0,
    });
    if (!a.pass) {
      const p = room.passes.find((x) => x.seat === e.seat && x.status !== 'revoked');
      if (p) a.pass = p.id;
    }
    const d = e.data ?? {};
    switch (e.type) {
      case 'account.funded':
        a.status = 'funded';
        a.start = Number(d.start) || a.start;
        if (d.player) a.player = String(d.player).slice(0, 64); // VCP 1.0: the linked player's anonymous venue id
        if (!a.equity) {
          a.equity = a.start;
          a.balance = a.start;
        }
        break;
      case 'account.linked':
        if (a.status === 'linking') a.status = 'linked';
        break;
      case 'order.filled':
        if (!inWindow(st, e.ts)) {
          st.counts.outside++;
          st.audit.unshift({
            at: clock(),
            note: 'a fill outside the trading window was ignored (' + a.seat + ' seq ' + e.seq + ')',
          });
          ctx.ignored++;
          break;
        }
        a.fills++;
        a.foldRealized += Number(d.realized) || 0;
        ctx.fills.push({
          ...(a.seat ? { seat: a.seat } : {}),
          market: d.market,
          side: d.side,
          qty: d.qty,
          price: d.price,
        });
        break;
      case 'position.closed':
        a.closed++;
        break;
      case 'balance.snapshot': {
        a.equity = Number(d.equity);
        a.balance = Number(d.balance);
        a.unrealized = Number(d.unrealized);
        a.margin = Number(d.margin) || 0;
        if (d.start) a.start = Number(d.start);
        a.fees = Number(d.fees) || 0;
        a.realized = Number(d.realized) || 0;
        a.updatedAt = e.ts;
        /* our fold of fills against the venue's own books; a disagreement holds this seat's score, not the show */
        const diff = Math.abs((Number(d.realized) || 0) - a.foldRealized);
        a.mismatch =
          a.fills > 0 && !a.gapOpen && diff > 0.5
            ? { snapshot: Number(d.realized) || 0, fold: Math.round(a.foldRealized * 100) / 100 }
            : null;
        break;
      }
      case 'position.snapshot':
        a.positions = Array.isArray(d.positions) ? d.positions.slice(0, 8) : [];
        break;
      default:
        break;
    }
    a.lastSeq = e.seq;
    st.counts.applied++;
    ctx.applied++;
  }

  /** a batch of events from a venue: verified, de-duplicated, in order; a gap is pulled from the venue before anything after it applies */
  async function ingest(
    rooms: RoomService,
    venueId: string,
    headers: Record<string, unknown>,
    raw: string,
    body: unknown,
  ) {
    const v = get(venueId);
    if (!v) throw err(404, 'no_venue', 'no such venue');
    const how = authenticate(v, headers, raw);
    const b = (body ?? {}) as { events?: unknown; type?: unknown };
    const list0 = Array.isArray(b.events) ? b.events : b.type ? [b] : [];
    const events = (list0 as VenueEvent[]).filter(
      (e) => e && e.account && e.type && Number.isInteger(e.seq) && e.contest,
    );
    const total = { how, applied: 0, duplicates: 0, gaps: 0, ignored: 0, unknown: 0 };
    if (!events.length) return total;
    const byRoom = new Map<string, VenueEvent[]>();
    for (const e of events) byRoom.set(e.contest, [...(byRoom.get(e.contest) ?? []), e]);
    for (const [roomId, list] of byRoom) {
      let room: Room;
      try {
        room = await rooms.get(roomId);
      } catch {
        total.unknown += list.length;
        continue;
      }
      if (of(room)?.id !== v.id) {
        total.unknown += list.length;
        continue;
      }
      const st = await load(room),
        ctx: Ctx = { applied: 0, ignored: 0, fills: [] };
      list.sort((x, y) =>
        x.account === y.account ? x.seq - y.seq : String(x.account).localeCompare(String(y.account)),
      );
      for (const e of list) {
        const a = st.accounts[e.account],
          last = a ? a.lastSeq : 0;
        if (e.seq <= last) {
          st.counts.duplicates++;
          total.duplicates++;
          continue;
        }
        if (e.seq > last + 1) {
          /* a gap: pull what is missing from the venue, apply it, then this event */
          st.counts.gaps++;
          total.gaps++;
          if (a) a.gapOpen = true;
          let got: VenueEvent[];
          try {
            const r = await call(v, 'GET', '/accounts/' + e.account + '/events', { after: String(last) });
            got = (r.body.events as VenueEvent[] | undefined) ?? [];
          } catch {
            got = [];
          }
          for (const g of got.filter((x) => x.seq > last).sort((x, y) => x.seq - y.seq)) {
            const cur = st.accounts[g.account]?.lastSeq ?? 0;
            if (g.seq === cur + 1) {
              apply(room, st, g, ctx);
              st.counts.pulled++;
            }
          }
          if (a) a.gapOpen = false;
          const now = st.accounts[e.account]?.lastSeq ?? 0;
          if (e.seq !== now + 1) {
            const held = (st.pending[e.account] ??= []);
            held.push(e);
            if (held.length > 200) held.shift();
            continue;
          }
        }
        apply(room, st, e, ctx);
        /* anything held for this account that now fits */
        const held = st.pending[e.account];
        if (held?.length) {
          held.sort((x, y) => x.seq - y.seq);
          while (held.length && held[0]!.seq <= st.accounts[e.account]!.lastSeq + 1) {
            const h = held.shift()!;
            if (h.seq === st.accounts[e.account]!.lastSeq + 1) apply(room, st, h, ctx);
          }
        }
      }
      st.updatedAt = clock();
      await save(room, st);
      for (const f of ctx.fills.slice(0, 20)) {
        try {
          await rooms.appendVenue(room.id, 'venue.fill', f);
        } catch {
          /* the ledger never blocks a fill */
        }
      }
      total.applied += ctx.applied;
      total.ignored += ctx.ignored;
    }
    return total;
  }

  /* ---------------- the fold: what the console and the stage read ---------------- */
  async function board(room: Room) {
    const v = of(room);
    if (!v) return null;
    const st = await load(room);
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const rows = Object.values(st.accounts)
      .filter((a) => a.status === 'funded' || a.status === 'linked')
      .map((a) => ({
        account: a.account,
        pass: a.pass ?? null,
        ...(a.seat ? { seat: a.seat } : {}),
        ...(a.handle ? { handle: a.handle } : {}),
        status: a.status,
        start: a.start,
        equity: a.equity,
        balance: a.balance,
        unrealized: a.unrealized,
        margin: a.margin,
        /* the rank: realised profit after fees (VCP 1.0) */
        net: r2((a.realized ?? 0) - (a.fees ?? 0)),
        open: r2(a.unrealized ?? 0),
        ret: a.start ? Math.round((((a.realized ?? 0) - (a.fees ?? 0)) / a.start) * 10000) / 100 : 0,
        positions: (a.positions ?? []) as Array<Record<string, unknown>>,
        fills: a.fills,
        closed: a.closed,
        held: !!a.mismatch,
        mismatch: a.mismatch ?? null,
        updatedAt: a.updatedAt ?? null,
        rank: 0,
      }));
    rows.sort((x, y) => y.net - x.net || y.equity - x.equity); // realised profit; equity only breaks a tie
    rows.forEach((r, i) => (r.rank = i + 1));
    return {
      venue: pub(v),
      trading: st.trading,
      windows: st.windows,
      registered: st.registered,
      counts: st.counts,
      audit: st.audit.slice(0, 10),
      rows,
    };
  }

  return {
    /* the test venue is a developer tool: listed only where it runs (locally, or a server that sets its address) */
    list: () =>
      Object.values(REG)
        .filter((v) => !v.dev || v.status === 'ready')
        .map(pub),
    get,
    of,
    link,
    forPass,
    launchFor,
    linked,
    setTrading,
    flatten,
    close,
    announce,
    ingest,
    board,
  };
}
export type VenueService = ReturnType<typeof venueService>;
