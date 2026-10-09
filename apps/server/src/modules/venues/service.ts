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
// Ported from server/lib/venues.js (tag v7-final). A partner venue (NectarFi) speaks VCP 1.0 the way its arena is built:
// every call we make is signed (RFC 9421, Ed25519, lib/httpsig.ts) with an Idempotency-Key, every event it sends is checked
// against its published keys, and a player links their account once through an OAuth popup (PKCE, a client assertion signed
// with our key) before their seat's account is made. The test venue keeps its simpler HMAC and session start.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual, type KeyObject } from 'node:crypto';
import { PAPER_HOUSE, type Pass, type Room } from '@earnduel/contract';
import type { Store } from '../../db/store';
import { ApiError } from '../../core/errors';
import { publicKeyOf, signRequest, verifyRequest, type HttpSigner } from './httpsig';
import type { LaunchService } from './launch';
import type { RoomService } from '../rooms/service';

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
  VENUE_NECTARFI_CLIENT_ID?: string | undefined;
  VENUE_NECTARFI_JWKS_URL?: string | undefined;
  VENUE_NECTARFI_AUTHORIZE_URL?: string | undefined;
  VENUE_NECTARFI_REDIRECT_URI?: string | undefined;
  VENUE_NECTARFI_MARKETS?: string | undefined;
  /** this server's own public address: what a venue's signed events are checked against */
  ED_PUBLIC_API_URL?: string | undefined;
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
  signing: 'hmac' | 'none' | 'ed25519';
  /** where the venue's control API lives under its base address */
  apiPath: string;
  /** a partner that links players with OAuth (NectarFi) */
  oauth?: { clientId: string; jwksUrl: string; authorizeUrl: string; redirectUri: string };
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
  const nOauth =
    env.VENUE_NECTARFI_CLIENT_ID &&
    env.VENUE_NECTARFI_JWKS_URL &&
    env.VENUE_NECTARFI_AUTHORIZE_URL &&
    env.VENUE_NECTARFI_REDIRECT_URI
      ? {
          clientId: env.VENUE_NECTARFI_CLIENT_ID,
          jwksUrl: env.VENUE_NECTARFI_JWKS_URL,
          authorizeUrl: env.VENUE_NECTARFI_AUTHORIZE_URL,
          redirectUri: env.VENUE_NECTARFI_REDIRECT_URI,
        }
      : null;
  const nMarkets = (env.VENUE_NECTARFI_MARKETS ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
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
      apiPath: '/api/earnduel/v1',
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
      markets: nMarkets,
      startBalance: 10000,
      apiBase: env.VENUE_NECTARFI_URL ?? '',
      publicBase: env.VENUE_NECTARFI_PUBLIC_URL ?? '',
      widgetPath: env.VENUE_NECTARFI_WIDGET_PATH ?? '/earnduel',
      apiPath: '/arena/v1/venues/earnduel',
      signing: 'ed25519',
      ...(nOauth ? { oauth: nOauth } : {}),
      launch: 'token',
      secret: '',
      secretEnv: 'EARNDUEL_SIGNING_KEYS',
      status:
        env.VENUE_NECTARFI_URL && env.VENUE_NECTARFI_PUBLIC_URL && nOauth && nMarkets.length ? 'ready' : 'awaiting',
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
  /** the highest equity seen (the 15% drawdown is measured from it) and whether the seat has been put out */
  peak?: number;
  out?: boolean;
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
  /** link attempts in flight: the OAuth state, the pass it is for, the PKCE verifier */
  links?: Record<string, { pass: string; verifier: string; at: number }>;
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
  deps: { signer?: HttpSigner; launch?: LaunchService } = {},
) {
  const REG = venueRegistry(env);
  const prod = env.NODE_ENV === 'production';
  const get = (id: string | null | undefined): VenueDef | null => (id && REG[id]) || null;

  /* ---------------- control: EarnDuel → the venue ---------------- */
  /** One signed call to the venue. `retries`: how many more times to ask when there is no answer, or it says 5xx or 429, with
   *  a short growing wait (the venue's blip must not cost a seat-out or a trading-window change). Every attempt is signed
   *  afresh (a new time and nonce) but carries the SAME Idempotency-Key, so the venue does the work once however many
   *  attempts arrive. Control calls are idempotent by contract; do not retry a call that is not. */
  async function call(
    v: VenueDef,
    method: string,
    path: string,
    body?: Record<string, unknown>,
    opts: { retries?: number } = {},
  ) {
    if (!v.apiBase) throw err(503, 'venue_not_ready', v.name + ' is not connected to this server yet');
    const idempotencyKey = randomUUID();
    const attempts = (opts.retries ?? 0) + 1;
    const wait = (n: number) => new Promise((r) => setTimeout(r, 400 * 2 ** (n - 1)));
    const once = async () => {
      const ctl = new AbortController(),
        t = setTimeout(() => ctl.abort(), 6000);
      try {
        const qs = method === 'GET' && body ? '?' + new URLSearchParams(body as Record<string, string>) : '';
        const target = v.apiBase.replace(/\/$/, '') + v.apiPath + path + qs;
        const payload = method === 'GET' ? undefined : JSON.stringify(body ?? {});
        /* a partner's server takes only signed calls: the method, the full address and the body's digest, a time and a nonce,
           with an Idempotency-Key so a repeat of one command does the work once */
        let signed: Record<string, string> = {};
        if (v.signing === 'ed25519') {
          if (!deps.signer) throw err(503, 'venue_not_ready', 'EarnDuel has no signing key to call ' + v.name + ' with');
          signed = { ...signRequest(deps.signer, method, target, payload, clock()), 'idempotency-key': idempotencyKey };
        }
        const r = await fetchImpl(target, {
          method,
          signal: ctl.signal,
          headers: { 'content-type': 'application/json', ...signed },
          ...(payload !== undefined ? { body: payload } : {}),
        });
        let b: Record<string, unknown> = {};
        try {
          b = (await r.json()) as Record<string, unknown>;
        } catch {
          b = {};
        }
        return { status: r.status, body: b };
      } finally {
        clearTimeout(t);
      }
    };
    for (let n = 1; ; n++) {
      try {
        const res = await once();
        if (n < attempts && (res.status >= 500 || res.status === 429)) {
          await wait(n);
          continue;
        }
        return res;
      } catch (e) {
        if (e instanceof ApiError) throw e; // ours (no signing key, not connected): asking again changes nothing
        if (n < attempts) {
          await wait(n);
          continue;
        }
        throw err(502, 'venue_unreachable', v.name + ' did not answer');
      }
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
    }, { retries: 2 });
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
      /** the guest links with a popup on the venue's own site (NectarFi) instead of a button on ours */
      oauth: !!v.oauth,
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

  /** a guest's account: made by the venue, then reported back as events. A partner that links with OAuth makes it only for a
   *  player who has linked (`player` is their anonymous id from the link); the test venue makes it on a button. */
  async function link(room: Room, pass: Pass, player?: string) {
    const v = need(room);
    if (v.status !== 'ready') throw err(409, 'venue_not_ready', v.name + ' is not ready yet');
    if (v.oauth && !player)
      throw err(409, 'use_popup', 'link your ' + v.name + ' account from the pass: it opens in a popup');
    const st = await load(room);
    if (!st.registered) await register(room, st);
    const r = await call(v, 'POST', '/contests/' + room.id + '/accounts', {
      seat: pass.seat,
      handle: pass.name,
      ...(player ? { player } : {}),
    });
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
      ...(player ? { player } : {}),
      status: 'funded',
      start,
      widget: b.widget ?? (v.launch === 'token' ? v.widgetPath + '?mode=player' : '/widget?s=' + b.session),
      linkedAt: a.linkedAt ?? clock(),
    });
    await save(room, st);
    return view(room, a);
  }

  /* ---------------- linking: the OAuth popup (a partner like NectarFi) ---------------- */
  const LINK_TTL_MS = 10 * 60_000;
  /** Where the guest's popup goes: the venue's own /link page, with our client id, our exact redirect address, a state only we can
   *  match back to this pass, and a PKCE challenge (the verifier stays here). */
  async function linkStart(room: Room, pass: Pass) {
    const v = need(room);
    if (!v.oauth) throw err(400, 'no_oauth', v.name + ' does not link with a popup');
    if (v.status !== 'ready') throw err(409, 'venue_not_ready', v.name + ' is not ready yet');
    const st = await load(room);
    const now = clock();
    const links = Object.fromEntries(Object.entries(st.links ?? {}).filter(([, l]) => now - l.at < LINK_TTL_MS));
    const verifier = randomBytes(32).toString('base64url');
    const state = room.id + '.' + randomBytes(24).toString('base64url');
    links[state] = { pass: pass.id, verifier, at: now };
    st.links = links;
    await save(room, st);
    const url = new URL(v.oauth.authorizeUrl);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: v.oauth.clientId,
      redirect_uri: v.oauth.redirectUri,
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      scope: 'vcp.link',
    }).toString();
    return { url: url.toString() };
  }

  /** The popup came back with a code. Trade it, server to server, for the player's anonymous id (we prove who we are with a
   *  client assertion signed with our key), then make their seat's account. The state is single use and tied to the pass. */
  async function linkComplete(rooms: RoomService, venueId: string, state: string, code: string) {
    const v = get(venueId);
    if (!v?.oauth) throw err(404, 'no_venue', 'no such venue');
    if (!deps.launch) throw err(503, 'venue_not_ready', 'EarnDuel has no signing key to link with');
    const roomId = state.split('.')[0] ?? '';
    let room: Room;
    try {
      room = await rooms.get(roomId);
    } catch {
      throw err(400, 'bad_state', 'this link attempt is not valid any more: start again from your pass');
    }
    if (of(room)?.id !== v.id)
      throw err(400, 'bad_state', 'this link attempt is not valid any more: start again from your pass');
    const st = await load(room);
    const rec = st.links?.[state];
    if (!rec || clock() - rec.at > LINK_TTL_MS)
      throw err(400, 'bad_state', 'this link attempt is not valid any more: start again from your pass');
    delete st.links![state]; // single use, whatever happens next
    await save(room, st);
    const pass = room.passes.find((p) => p.id === rec.pass);
    if (!pass || pass.status === 'revoked' || pass.left) throw err(409, 'gone', 'this pass is no longer in the room');
    const endpoint = v.apiBase.replace(/\/$/, '') + '/arena/v1/oauth/token';
    const body = {
      grant_type: 'authorization_code',
      code,
      redirect_uri: v.oauth.redirectUri,
      code_verifier: rec.verifier,
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
      client_assertion: await deps.launch.assertion({ clientId: v.oauth.clientId, aud: endpoint }),
    };
    let r: { status: number; json(): Promise<unknown> };
    try {
      r = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw err(502, 'venue_unreachable', v.name + ' did not answer');
    }
    const out = (await r.json().catch(() => ({}))) as { account_id?: unknown };
    if (r.status >= 400 || typeof out.account_id !== 'string' || !out.account_id)
      throw err(502, 'venue_refused', v.name + ' did not accept the link: start again from your pass');
    await link(room, pass, out.account_id.slice(0, 64));
    return { status: 'funded' as const };
  }

  /** a seat is out (the 15% drawdown, it left): the venue closes its positions and refuses further orders */
  async function seatOut(room: Room, seat: string, reason: 'drawdown' | 'left' | 'cut', retries = 0) {
    const v = of(room);
    if (!v) return null;
    if (v.signing === 'ed25519')
      return (await call(v, 'POST', '/contests/' + room.id + '/seats/' + seat + '/out', { reason }, { retries })).body;
    return flatten(room, seat);
  }

  /* A seat-out the venue did not take (it was down, or answered 5xx after three tries) must not be forgotten: the seat
     would keep trading on the venue after EarnDuel put it out. It is kept in a document of its own (not in the venue's
     main state, which the event ingest rewrites on every batch) and asked again every 5 s while the board is read, up to
     12 times. The caller still sees the failure (it records it in the audit list). */
  interface PendingOut {
    seat: string;
    reason: 'drawdown' | 'left' | 'cut';
    at: number;
    tries: number;
    last: number;
  }
  const OUTS = 'venue-outs';
  const loadOuts = async (room: Room) => (await store.getDoc<PendingOut[]>(room.id, OUTS)) ?? [];
  async function seatOutQueued(room: Room, seat: string, reason: PendingOut['reason']) {
    try {
      return await seatOut(room, seat, reason, 2);
    } catch (e) {
      const list = await loadOuts(room);
      if (!list.some((p) => p.seat === seat)) {
        list.push({ seat, reason, at: clock(), tries: 1, last: clock() });
        await store.putDoc(room.id, OUTS, list);
      }
      throw e;
    }
  }
  async function retryOuts(room: Room) {
    const list = await loadOuts(room);
    if (!list.length) return;
    const now = clock();
    const keep: PendingOut[] = [];
    let changed = false;
    for (const p of list) {
      if (now - p.last < 5000) {
        keep.push(p);
        continue;
      }
      changed = true;
      try {
        await seatOut(room, p.seat, p.reason);
      } catch {
        if (p.tries + 1 < 12) keep.push({ ...p, tries: p.tries + 1, last: now });
      }
    }
    if (changed) await store.putDoc(room.id, OUTS, keep);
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
      await call(v, 'PUT', '/contests/' + room.id + '/trading', { state, effectiveAt: at, reason: reason ?? '' }, { retries: 2 });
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
    return (await call(v, 'POST', '/contests/' + room.id + '/flatten', seat ? { seat } : {}, { retries: 2 })).body;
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
      await call(v, 'POST', '/contests/' + room.id + '/close', {}, { retries: 1 });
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
  /** a partner's published keys (fetched from its JWKS, kept ten minutes, refetched once in 30 s when a key id is unknown) */
  const theirKeys = new Map<string, { at: number; keys: Map<string, KeyObject> }>();
  async function theirKey(v: VenueDef, kid: string): Promise<KeyObject | null> {
    const url = v.oauth?.jwksUrl;
    if (!url) return null;
    const c = theirKeys.get(v.id);
    const fresh = !!c && clock() - c.at < 10 * 60_000;
    if (c && fresh && c.keys.has(kid)) return c.keys.get(kid)!;
    if (c && fresh && clock() - c.at < 30_000) return null;
    try {
      const r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
      if (r.status !== 200) return c?.keys.get(kid) ?? null;
      const j = (await r.json()) as { keys?: Array<Record<string, unknown>> };
      const keys = new Map<string, KeyObject>();
      for (const k of j.keys ?? []) {
        const pk = publicKeyOf(k);
        if (pk && typeof k.kid === 'string') keys.set(k.kid, pk);
      }
      theirKeys.set(v.id, { at: clock(), keys });
      return keys.get(kid) ?? null;
    } catch {
      return c?.keys.get(kid) ?? null;
    }
  }
  /** nonces seen in the last quarter hour (a request is refused if its nonce comes twice) */
  const nonces = new Map<string, number>();
  async function authenticateSigned(v: VenueDef, headers: Record<string, unknown>, raw: string) {
    if (!v.oauth?.jwksUrl || !env.ED_PUBLIC_API_URL)
      throw err(
        503,
        'venue_not_configured',
        v.name + ' is not set up here: its key set and this server’s public address are needed',
      );
    const input = String(headers['signature-input'] ?? ''),
      sig = String(headers['signature'] ?? '');
    if (!input || !sig) throw err(401, 'bad_signature', 'a partner’s events must be signed (RFC 9421)');
    const target = env.ED_PUBLIC_API_URL.replace(/\/$/, '') + '/v1/venues/' + v.id + '/events';
    const r = await verifyRequest({
      method: 'POST',
      targetUri: target,
      body: raw,
      digestHeader: String(headers['content-digest'] ?? '') || null,
      signatureInput: input,
      signature: sig,
      nowMs: clock(),
      keyFor: (kid) => theirKey(v, kid),
    });
    if (!r.ok)
      throw err(
        401,
        r.reason === 'stale' ? 'stale_signature' : 'bad_signature',
        'the signature was refused: ' + r.reason,
      );
    const now = clock();
    for (const [k, until] of nonces) if (until < now) nonces.delete(k);
    const nk = v.id + ':' + r.nonce;
    if (nonces.has(nk)) throw err(401, 'bad_signature', 'the signature was refused: replayed');
    nonces.set(nk, now + 15 * 60_000);
    return 'signed' as const;
  }
  async function authenticate(
    v: VenueDef,
    headers: Record<string, unknown>,
    raw: string,
  ): Promise<'signed' | 'unsigned'> {
    if (v.signing === 'ed25519') return authenticateSigned(v, headers, raw);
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
    /** seats that crossed the drawdown limit in this batch */
    outs: string[];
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
        /* the 15% drawdown, on equity including open P&L, from the account's peak: a partner's seat past it is put out */
        a.peak = Math.max(a.peak ?? a.start, a.equity);
        if (
          of(room)?.signing === 'ed25519' &&
          !a.out &&
          a.seat &&
          a.peak > 0 &&
          a.equity <= a.peak * (1 - PAPER_HOUSE.ddLock)
        ) {
          a.out = true;
          ctx.outs.push(a.seat);
        }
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
    const how = await authenticate(v, headers, raw);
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
        ctx: Ctx = { applied: 0, ignored: 0, fills: [], outs: [] };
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
      for (const seat of ctx.outs) {
        try {
          await seatOutQueued(room, seat, 'drawdown');
        } catch (e) {
          st.audit.unshift({
            at: clock(),
            note: seat + ' crossed the drawdown limit but the venue did not take seat.out: ' + (e as Error).message,
          });
          await save(room, st);
        }
      }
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
    await retryOuts(room).catch(() => undefined); // seat-outs the venue has not taken yet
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
        out: !!a.out,
        mismatch: a.mismatch ?? null,
        updatedAt: a.updatedAt ?? null,
        rank: 0,
      }));
    rows.sort((x, y) => Number(x.out) - Number(y.out) || y.net - x.net || x.account.localeCompare(y.account)); // realised profit ranks; open P&L never breaks a tie; a seat that is out is last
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
    linkStart,
    linkComplete,
    seatOut: seatOutQueued,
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
