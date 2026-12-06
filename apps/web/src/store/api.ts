'use client';
// Every REST read the web app makes, as one RTK Query API over the typed ts-rest client (packages/contract): each endpoint
// returns exactly what its contract route declares, so a route that changes breaks the build here, not in the browser.
//
// Conventions
//  - An endpoint is `queryFn`, not a URL: the ts-rest client is the transport (`fakeBaseQuery`), so URLs, bodies and
//    response types stay defined once, in the contract.
//  - Errors are plain objects (`Failure`), because Redux state must be serialisable. `failureOf()` reads one.
//  - Retries: a read is retried twice on a lost connection or a 5xx, never on a 4xx (a refusal does not change by asking
//    again). `retries: 0` where the caller polls anyway.
//  - Reads of one room share a cache entry whatever token asked (the key is the room), so a host's console, its broadcast
//    panel and its wrap-up sheet look at the same data; writes that return the new state put it straight into the cache
//    (`api.util.upsertQueryData`), the way the pages used to call `setQueryData`.
import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import type { z } from 'zod';
import type { inviteView } from '@earnduel/contract';
import type {
  AdminAccountChange,
  AdminAccountRow,
  AdminAttention,
  AdminCard,
  AdminCoins,
  AdminDuplicates,
  AdminSeason,
  AdminPersonCoins,
  CardKind,
  CardSize,
  AdminEngagement,
  AdminGrowth,
  AdminBroadcasts,
  AdminBoutRow,
  AdminCalloutRow,
  PeopleFilter,
  AdminStats,
  AdminGrantHolder,
  AdminMe,
  AdminPerson,
  AdminPersonRow,
  AdminRole,
  Grant,
  AdminReport,
  AdminResultRow,
  Badge,
  CalloutView,
  LeaderboardPage,
  Me,
  MyCallouts,
  MyRoom,
  PlayState,
  Notification,
  PublicProfile,
  ShowRow,
  ShowView,
  UpcomingRow,
  Standing,
  AdminAuditRow,
  AdminErrorRow,
  AdminOverview,
  AdminPassRow,
  AdminRoomRow,
  AdminSample,
  AdminHouseWallet,
  LedgerEvent,
  ProbeResultBody,
  Room,
} from '@earnduel/contract';
import { ApiFailure, api, bearer, data } from '@/lib/api';
import { adminFetch } from '@/lib/admin-api';

/** a refusal or a failure, as state */
export interface Failure {
  status: number;
  code: string;
  message: string;
}
export const failureOf = (e: unknown): Failure =>
  e instanceof ApiFailure
    ? { status: e.status, code: e.code, message: e.message }
    : { status: 0, code: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' };

type InviteView = z.infer<typeof inviteView>;

/** what a call's declared 200 body is */
type Ok<F extends (...a: never[]) => Promise<{ status: number; body: unknown }>> = Extract<
  Awaited<ReturnType<F>>,
  { status: 200 }
>['body'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** run a read: its answer, or a Failure. A lost connection (status 0) or a 5xx is tried again, with a short wait. */
async function run<T>(fn: () => Promise<T>, retries = 2): Promise<{ data: T } | { error: Failure }> {
  for (let n = 0; ; n++) {
    try {
      return { data: await fn() };
    } catch (e) {
      const f = failureOf(e);
      if (n >= retries || !(f.status === 0 || (f.status >= 500 && f.status !== 501))) return { error: f };
      await sleep(500 * 2 ** n);
    }
  }
}

interface RoomArg {
  roomId: string;
  token: string | null;
}
/** one cache entry per room, whoever asks */
const byRoom = ({ endpointName, queryArgs }: { endpointName: string; queryArgs: { roomId: string } }) =>
  `${endpointName}(${queryArgs.roomId})`;

type AdminMetricsBody = {
  everyMs: number;
  samples: AdminSample[];
  phoenix: 'signed in' | 'anonymous';
  chain: AdminHouseWallet | null;
};

export const rest = createApi({
  reducerPath: 'rest',
  baseQuery: fakeBaseQuery<Failure>(),
  /* a room's host view is refetched when something that changes it says so (`invalidateTags`) */
  tagTypes: [
    'HostRoom',
    'AdminRooms',
    'AdminRoom',
    'AdminAudit',
    'AdminResults',
    'AdminReports',
    'AdminAdmins',
    'AdminPeople',
    'AdminBroadcasts',
    'Me',
    'Profile',
    'Callouts',
    'Notifications',
    'Play',
    'Wallet',
    'Markets',
  ],
  /* a tab brought to the front or a network that came back asks again (setupListeners, store/index.ts) */
  refetchOnFocus: true,
  refetchOnReconnect: true,
  keepUnusedDataFor: 60,
  endpoints: (b) => ({
    /* ---- public ---- */
    health: b.query<Ok<typeof api.health>, void>({ queryFn: () => run(() => data(api.health(), 200)) }),
    venues: b.query<Ok<typeof api.venues>, void>({ queryFn: () => run(() => data(api.venues(), 200)) }),
    inviteCard: b.query<Ok<typeof api.inviteCard>, string>({
      queryFn: (token) => run(() => data(api.inviteCard({ params: { token } }), 200)),
    }),
    watch: b.query<Ok<typeof api.watch>, string>({
      queryFn: (roomId) => run(() => data(api.watch({ params: { id: roomId } }), 200)),
    }),
    watchStream: b.query<Ok<typeof api.watchStream>, string>({
      queryFn: (roomId) => run(() => data(api.watchStream({ params: { id: roomId } }), 200)),
    }),
    watchToken: b.query<Ok<typeof api.watchToken>, string>({
      queryFn: (roomId) => run(() => data(api.watchToken({ params: { id: roomId }, body: {} }), 200)),
    }),
    /** the seats' profile pictures (by seat), for a camera that is off */
    seatFaces: b.query<Ok<typeof api.seatFaces>, string>({
      queryFn: (roomId) => run(() => data(api.seatFaces({ params: { id: roomId } }), 200)),
    }),

    /* ---- the signed-in person (the session cookie; a 401 is "signed out", not a failure to retry) ---- */
    me: b.query<Me, void>({
      queryFn: () => run(() => data(api.me(), 200), 1),
      providesTags: ['Me'],
    }),
    /** where this person first came from, told once after sign-in (kept on their profile, counted in the admin area) */
    setAttribution: b.mutation<{ ok: true }, { src?: string; ref?: string }>({
      queryFn: (body) => run(() => data(api.meAttribution({ body }), 200), 0),
    }),
    myRooms: b.query<MyRoom[], void>({
      queryFn: () => run(async () => (await data(api.myRooms(), 200)).rooms, 1),
      providesTags: ['Me'],
    }),
    /** the person's rating, season points, record, badges and recent results */
    myStanding: b.query<Standing, void>({
      queryFn: () => run(() => data(api.myStanding(), 200), 1),
      providesTags: ['Me'],
    }),
    /** the boards: public, a page at a time (the signed-in person's own row comes with it) */
    leaderboard: b.query<LeaderboardPage, { scope: 'global' | 'season'; offset: number; season?: number }>({
      queryFn: ({ scope, offset, season }) =>
        run(
          () =>
            data(api.leaderboard({ query: { scope, offset, limit: 25, ...(season != null ? { season } : {}) } }), 200),
          1,
        ),
      keepUnusedDataFor: 30,
    }),
    /** solo sessions left today, and the streak */
    playState: b.query<PlayState, void>({
      queryFn: () => run(() => data(api.playState(), 200), 1),
      providesTags: ['Play'],
    }),
    /** one callout: public; what the viewer may do comes with it */
    callout: b.query<CalloutView, string>({
      queryFn: (id) => run(() => data(api.getCallout({ params: { id } }), 200), 1),
      providesTags: (_r, _e, id) => [{ type: 'Callouts', id }, 'Me'],
    }),
    myCallouts: b.query<MyCallouts, void>({
      queryFn: () => run(() => data(api.myCallouts(), 200), 1),
      providesTags: ['Callouts'],
    }),
    /** live and upcoming shows people opened to the public (the landing page) */
    shows: b.query<ShowRow[], void>({
      queryFn: () => run(async () => (await data(api.shows(), 200)).shows, 1),
      keepUnusedDataFor: 20,
    }),
    /** live and upcoming duels (callouts and listed shows); signed in, a person's own duels are left out */
    upcoming: b.query<UpcomingRow[], void>({
      queryFn: () => run(async () => (await data(api.upcoming(), 200)).duels, 1),
      providesTags: ['Me'],
      keepUnusedDataFor: 20,
    }),
    /** one listed show's public page */
    showView: b.query<ShowView, string>({
      queryFn: (id) => run(() => data(api.showView({ params: { id } }), 200)),
      providesTags: ['Me'],
    }),
    /* ---- prediction markets ---- */
    predictionsStatus: b.query<Ok<typeof api.predictionsStatus>, void>({
      queryFn: () => run(() => data(api.predictionsStatus(), 200)),
      keepUnusedDataFor: 120,
    }),
    myWallet: b.query<Ok<typeof api.myWallet>, void>({
      queryFn: () => run(() => data(api.myWallet(), 200), 1),
      providesTags: ['Wallet'],
    }),
    showMarkets: b.query<Ok<typeof api.showMarkets>, string>({
      queryFn: (id) => run(() => data(api.showMarkets({ params: { id } }), 200)),
      providesTags: (_r, _e, id) => [{ type: 'Markets', id }, 'Me', 'Wallet'],
    }),
    /* the Predictions tab: every open market across the duels, and the latest on them */
    openMarkets: b.query<Ok<typeof api.openMarkets>, void>({
      queryFn: () => run(() => data(api.openMarkets(), 200), 1),
      providesTags: ['Markets', 'Me', 'Wallet'],
    }),
    marketActivity: b.query<Ok<typeof api.marketActivity>['items'], void>({
      queryFn: () => run(async () => (await data(api.marketActivity(), 200)).items, 1),
      providesTags: ['Markets'],
    }),
    myPredictions: b.query<Ok<typeof api.myPredictions>, void>({
      queryFn: () => run(() => data(api.myPredictions(), 200), 1),
      providesTags: ['Markets', 'Wallet'],
    }),
    notifications: b.query<{ items: Notification[]; unread: number }, void>({
      queryFn: () => run(() => data(api.notifications(), 200), 1),
      providesTags: ['Notifications'],
    }),
    /** a profile by handle: what the server shows this viewer (a private one is cut down) */
    profile: b.query<PublicProfile, string>({
      queryFn: (handle) => run(() => data(api.profile({ params: { handle } }), 200), 1),
      providesTags: (_r, _e, h) => [{ type: 'Profile', id: h }, 'Me'],
    }),
    /* can I call this handle out? (the form asks when a person is picked; asked again after a follow) */
    checkCallout: b.query<Ok<typeof api.checkCallout>, string>({
      queryFn: (to) => run(() => data(api.checkCallout({ query: { to } }), 200), 0),
      keepUnusedDataFor: 0,
    }),
    /* a market's price history as the server recorded it from the live book (a desk's 1 m and 5 m chart) */
    marketCandles: b.query<Ok<typeof api.marketCandles>['candles'], { sym: string; tf: '1m' | '5m' }>({
      queryFn: ({ sym, tf }) =>
        run(async () => (await data(api.marketCandles({ params: { sym }, query: { tf } }), 200)).candles, 1),
      keepUnusedDataFor: 60,
    }),
    /* can this room send a pass to this @handle (the host's token; nothing is written) */
    checkInvite: b.query<Ok<typeof api.checkInvite>, { room: string; handle: string; token: string }>({
      queryFn: ({ room, handle, token }) =>
        run(
          () => data(api.checkInvite({ params: { id: room }, query: { handle }, extraHeaders: bearer(token) }), 200),
          0,
        ),
      keepUnusedDataFor: 0,
    }),
    /* people by handle or name, as someone types (no retries: the next keystroke asks again) */
    searchPeople: b.query<Ok<typeof api.searchPeople>['people'], string>({
      queryFn: (q) => run(async () => (await data(api.searchPeople({ query: { q } }), 200)).people, 0),
      keepUnusedDataFor: 30,
    }),
    handleFree: b.query<Ok<typeof api.handleFree>, string>({
      queryFn: (handle) => run(() => data(api.handleFree({ params: { handle } }), 200), 0),
      keepUnusedDataFor: 30,
    }),

    /* ---- a guest's pass ---- */
    invite: b.query<InviteView, string>({
      /* a pass that does not exist (404) or was revoked (410) is final: no retry */
      queryFn: (token) => run(() => data(api.openInvite({ params: { token }, headers: {}, query: {} }), 200)),
      /* whether the pass is this person's changes when they sign in or keep it */
      providesTags: ['Me'],
    }),

    /* ---- a LiveKit grant: the host's or a seat's capability buys one, scoped to the room ---- */
    realtimeGrant: b.query<Ok<typeof api.realtime>, { roomId: string; capability: string }>({
      queryFn: ({ roomId, capability }) =>
        run(() => data(api.realtime({ params: { id: roomId }, body: {}, extraHeaders: bearer(capability) }), 200)),
      serializeQueryArgs: ({ endpointName, queryArgs }) =>
        `${endpointName}(${queryArgs.roomId},${queryArgs.capability})`,
      keepUnusedDataFor: 3600,
    }),

    /* ---- the host's room ---- */
    hostRoom: b.query<Room, RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(async () => (await data(api.getRoom({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).room),
      serializeQueryArgs: byRoom,
      providesTags: (_r, _e, { roomId }) => [{ type: 'HostRoom', id: roomId }],
    }),
    hostSeatToken: b.query<Ok<typeof api.hostSeatToken>, RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(() => data(api.hostSeatToken({ params: { id: roomId }, body: {}, extraHeaders: bearer(token) }), 200)),
      serializeQueryArgs: byRoom,
      keepUnusedDataFor: 3600,
    }),
    /** a trader's terminal for the host's console (never asked by a seat): polled while the charts sheet is open */
    seatChart: b.query<Ok<typeof api.seatChart>['chart'], RoomArg & { seat: string }>({
      queryFn: ({ roomId, token, seat }) =>
        run(
          async () =>
            (await data(api.seatChart({ params: { id: roomId, seat }, extraHeaders: bearer(token) }), 200)).chart,
        ),
      serializeQueryArgs: ({ endpointName, queryArgs }) => `${endpointName}:${queryArgs.roomId}:${queryArgs.seat}`,
      keepUnusedDataFor: 10,
    }),
    broadcast: b.query<Ok<typeof api.broadcastGet>['broadcast'], RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(
          async () =>
            (await data(api.broadcastGet({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).broadcast,
          0,
        ),
      serializeQueryArgs: byRoom,
    }),
    recordings: b.query<Ok<typeof api.recordings>['recordings'], RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(
          async () =>
            (await data(api.recordings({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).recordings,
          0,
        ),
      serializeQueryArgs: byRoom,
    }),
    /* your coin balance (28 Nov 2026): the boarding pass warns when it is short of a bout's stake */
    myCoins: b.query<Ok<typeof api.myCoins>, void>({ queryFn: () => run(() => data(api.myCoins(), 200), 0) }),
    /* his saved settings (29 Nov 2026): the bout guide is shown once per person, kept here (`seenBoutGuide`) */
    myPrefs: b.query<Ok<typeof api.myPrefs>['prefs'], void>({
      queryFn: () => run(async () => (await data(api.myPrefs(), 200)).prefs, 0),
    }),
    savePrefs: b.mutation<null, Record<string, unknown>>({
      queryFn: (prefs) => run(async () => (await data(api.savePrefs({ body: { prefs } }), 200), null), 0),
    }),
    /* a Callout bout's own view (28 Nov 2026): its stake, and once placed each player's place, Edge and coins */
    bout: b.query<Ok<typeof api.bout>, string>({
      queryFn: (id) => run(() => data(api.bout({ params: { id } }), 200), 1),
    }),
    recap: b.query<Ok<typeof api.recap>['recap'], RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(async () => (await data(api.recap({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).recap, 1),
      serializeQueryArgs: byRoom,
    }),
    venueBoard: b.query<Ok<typeof api.venueBoard>['board'], RoomArg>({
      queryFn: ({ roomId, token }) =>
        run(
          async () => (await data(api.venueBoard({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).board,
          0,
        ),
      serializeQueryArgs: byRoom,
    }),
    /** The room's ledger, kept as one growing list per room: each ask is "after the last event I have" and what comes back is
     *  appended (`merge`), never replacing the list. The caller's `after` only decides what to ask for. */
    roomEvents: b.query<LedgerEvent[], RoomArg & { after: number }>({
      queryFn: ({ roomId, token, after }) =>
        run(
          async () =>
            (await data(api.roomEvents({ params: { id: roomId }, query: { after }, extraHeaders: bearer(token) }), 200))
              .events,
          0,
        ),
      serializeQueryArgs: byRoom,
      merge: (current, incoming) => {
        const last = current.at(-1)?.seq ?? 0;
        current.push(...incoming.filter((e) => e.seq > last));
        /* the activity feed shows the latest 300 */
        if (current.length > 300) current.splice(0, current.length - 300);
      },
      /* a poll, or a new "after", asks again */
      forceRefetch: ({ currentArg, previousArg }) => currentArg?.after !== previousArg?.after,
    }),

    /* ---- the admin area: through this site's own proxy (the operator's token is an httpOnly cookie); a 401 signs out ---- */
    adminOverview: b.query<AdminOverview, void>({ queryFn: () => admin<AdminOverview>('overview') }),
    adminProviders: b.query<{ at: number; results: ProbeResultBody[] }, void>({
      queryFn: () => admin<{ at: number; results: ProbeResultBody[] }>('providers'),
    }),
    adminMetrics: b.query<AdminMetricsBody, void>({
      queryFn: () => admin<AdminMetricsBody>('metrics'),
    }),
    adminRooms: b.query<AdminRoomRow[], AdminRoomsArgs | void>({
      queryFn: async (f) => {
        const q = new URLSearchParams();
        if (f?.q) q.set('q', f.q);
        if (f?.state) q.set('state', f.state);
        if (f?.broadcast) q.set('broadcast', f.broadcast);
        if (f?.hidden) q.set('hidden', f.hidden);
        const r = await admin<{ rooms: AdminRoomRow[] }>('rooms' + (q.size ? '?' + q : ''));
        return 'data' in r ? { data: r.data.rooms } : r;
      },
      providesTags: ['AdminRooms'],
    }),
    adminRoomDetail: b.query<AdminRoomDetail, string>({
      queryFn: (roomId) => admin<AdminRoomDetail>(`rooms/${roomId}`),
      providesTags: (_r, _e, id) => [{ type: 'AdminRoom', id }],
    }),
    adminErrors: b.query<AdminErrorRow[], void>({
      queryFn: async () => {
        const r = await admin<{ errors: AdminErrorRow[] }>('errors');
        return 'data' in r ? { data: r.data.errors } : r;
      },
    }),
    adminAudit: b.query<AdminAuditRow[], AdminAuditArgs | void>({
      queryFn: async (f) => {
        const q = new URLSearchParams();
        if (f?.actor) q.set('actor', f.actor);
        if (f?.action) q.set('action', f.action);
        if (f?.q) q.set('q', f.q);
        const r = await admin<{ audit: AdminAuditRow[] }>('audit' + (q.size ? '?' + q : ''));
        return 'data' in r ? { data: r.data.audit } : r;
      },
      providesTags: ['AdminAudit'],
    }),
    adminResults: b.query<AdminResultRow[], { room?: string }>({
      queryFn: async ({ room }) => {
        const q = new URLSearchParams();
        if (room) q.set('room', room);
        const r = await admin<{ results: AdminResultRow[] }>('results' + (q.size ? '?' + q : ''));
        return 'data' in r ? { data: r.data.results } : r;
      },
      providesTags: ['AdminResults'],
    }),
    adminReports: b.query<AdminReport[], 'open' | 'dismissed' | 'actioned'>({
      queryFn: async (state) => {
        const r = await admin<{ reports: AdminReport[] }>('reports?state=' + state);
        return 'data' in r ? { data: r.data.reports } : r;
      },
      providesTags: ['AdminReports'],
    }),
    adminReportResolve: b.mutation<AdminReport, { id: number; action: 'dismiss' | 'cancel_callout'; note: string }>({
      queryFn: ({ id, ...body }) => admin<AdminReport>(`reports/${id}/resolve`, { method: 'POST', body }),
      invalidatesTags: ['AdminReports', 'AdminAudit', 'Callouts'],
    }),
    /* the operator's actions: each refreshes what it changed, and the audit list */
    adminResultVoid: b.mutation<{ changed: number }, { room: string; user?: string; why: string; void: boolean }>({
      queryFn: (body) => admin<{ changed: number }>('results/void', { method: 'POST', body }),
      invalidatesTags: ['AdminResults', 'AdminAudit', 'Profile'],
    }),
    adminBadge: b.mutation<{ badges: Badge[] }, { handle: string; badge: string; grant: boolean }>({
      queryFn: (body) => admin<{ badges: Badge[] }>('badges', { method: 'POST', body }),
      invalidatesTags: ['AdminAudit', 'Profile'],
    }),
    /* the emergency controls over a live show (super admins; a typed reason) */
    adminRoomEnd: b.mutation<{ state: string }, { roomId: string; why: string }>({
      queryFn: ({ roomId, why }) => admin<{ state: string }>(`rooms/${roomId}/end`, { method: 'POST', body: { why } }),
      invalidatesTags: ['AdminRooms', 'AdminAudit'],
    }),
    adminRoomEvict: b.mutation<{ evicted: boolean }, { roomId: string; why: string }>({
      queryFn: ({ roomId, why }) =>
        admin<{ evicted: boolean }>(`rooms/${roomId}/evict`, { method: 'POST', body: { why } }),
      invalidatesTags: ['AdminRooms', 'AdminAudit'],
    }),
    adminShowHide: b.mutation<{ hidden: boolean }, { roomId: string; hidden: boolean; why: string }>({
      queryFn: ({ roomId, ...body }) => admin<{ hidden: boolean }>(`rooms/${roomId}/hide`, { method: 'POST', body }),
      invalidatesTags: ['AdminRooms', 'AdminAudit'],
    }),
    adminPassResend: b.mutation<{ queued: boolean }, { roomId: string; passId: string }>({
      queryFn: ({ roomId, passId }) =>
        admin<{ queued: boolean }>(`rooms/${roomId}/passes/${passId}/resend`, { method: 'POST', body: {} }),
      invalidatesTags: (_r, _e, a) => [{ type: 'AdminRoom', id: a.roomId }, 'AdminAudit'],
    }),

    /* ---- the admins: who is signed in; managing the others (super admins only) ---- */
    adminMe: b.query<AdminMe, void>({ queryFn: () => admin<AdminMe>('me'), providesTags: ['AdminAdmins'] }),
    adminAccounts: b.query<AdminAccountRow[], void>({
      queryFn: async () => {
        const r = await admin<{ admins: AdminAccountRow[] }>('admins');
        return 'data' in r ? { data: r.data.admins } : r;
      },
      providesTags: ['AdminAdmins'],
    }),
    adminInvite: b.mutation<
      { account: AdminAccountRow; link: string; emailed: boolean },
      { email: string; role: AdminRole }
    >({
      queryFn: (body) =>
        admin<{ account: AdminAccountRow; link: string; emailed: boolean }>('admins', { method: 'POST', body }),
      invalidatesTags: ['AdminAdmins', 'AdminAudit'],
    }),
    adminAccountChange: b.mutation<{ account: AdminAccountRow | null; link: string | null }, AdminAccountChange>({
      queryFn: (body) =>
        admin<{ account: AdminAccountRow | null; link: string | null }>('admins/change', { method: 'POST', body }),
      invalidatesTags: ['AdminAdmins', 'AdminAudit'],
    }),
    adminPasscode: b.mutation<{ ok: true }, { current: string; next: string }>({
      queryFn: (body) => admin<{ ok: true }>('passcode', { method: 'POST', body }),
    }),

    /* ---- people and what they may do ---- */
    adminPeople: b.query<{ people: AdminPersonRow[]; next: number | null }, AdminPeopleArgs>({
      queryFn: ({ q, filter, before }) => {
        const p = new URLSearchParams({ filter });
        if (q) p.set('q', q);
        if (before) p.set('before', String(before));
        return admin<{ people: AdminPersonRow[]; next: number | null }>('people?' + p);
      },
      providesTags: ['AdminPeople'],
    }),
    adminPerson: b.query<AdminPerson, string>({
      queryFn: async (id) => {
        const r = await admin<{ person: AdminPerson }>('people/' + id);
        return 'data' in r ? { data: r.data.person } : r;
      },
      providesTags: ['AdminPeople'],
    }),
    adminGrant: b.mutation<AdminPerson, { id: string; grant: Grant; on: boolean; note: string }>({
      queryFn: async ({ id, ...body }) => {
        const r = await admin<{ person: AdminPerson }>(`people/${id}/grants`, { method: 'POST', body });
        return 'data' in r ? { data: r.data.person } : r;
      },
      invalidatesTags: ['AdminPeople', 'AdminAudit'],
    }),
    adminGrants: b.query<AdminGrantHolder[], Grant>({
      queryFn: async (grant) => {
        const r = await admin<{ holders: AdminGrantHolder[] }>('grants?grant=' + grant);
        return 'data' in r ? { data: r.data.holders } : r;
      },
      providesTags: ['AdminPeople'],
    }),

    adminLimit: b.mutation<AdminPerson, { id: string; minutes: number | null; note: string }>({
      queryFn: async ({ id, ...body }) => {
        const r = await admin<{ person: AdminPerson }>(`people/${id}/limit`, { method: 'POST', body });
        return 'data' in r ? { data: r.data.person } : r;
      },
      invalidatesTags: ['AdminPeople', 'AdminBroadcasts', 'AdminAudit'],
    }),
    adminNoteAdd: b.mutation<AdminPerson, { id: string; text: string }>({
      queryFn: async ({ id, ...body }) => {
        const r = await admin<{ person: AdminPerson }>(`people/${id}/notes`, { method: 'POST', body });
        return 'data' in r ? { data: r.data.person } : r;
      },
      invalidatesTags: ['AdminPeople', 'AdminAudit'],
    }),
    adminEmailReveal: b.mutation<{ email: string }, { id: string; why: string }>({
      queryFn: ({ id, why }) => admin<{ email: string }>(`people/${id}/email`, { method: 'POST', body: { why } }),
      invalidatesTags: ['AdminAudit'],
    }),
    adminCallouts: b.query<{ callouts: AdminCalloutRow[]; next: number | null }, { state?: string; before?: number }>({
      queryFn: ({ state, before }) => {
        const p = new URLSearchParams();
        if (state) p.set('state', state);
        if (before) p.set('before', String(before));
        return admin<{ callouts: AdminCalloutRow[]; next: number | null }>('callouts' + (p.size ? '?' + p : ''));
      },
    }),
    adminSeason: b.query<AdminSeason, void>({
      queryFn: () => admin<AdminSeason>('season'),
      providesTags: ['AdminPeople'],
    }),
    adminBoardExclude: b.mutation<{ excluded: boolean }, { id: string; excluded: boolean; why: string }>({
      queryFn: ({ id, ...body }) => admin<{ excluded: boolean }>(`people/${id}/boards`, { method: 'POST', body }),
      invalidatesTags: ['AdminPeople', 'AdminAudit'],
    }),
    adminBoardsRecompute: b.mutation<{ ok: true }, { why: string }>({
      queryFn: (body) => admin<{ ok: true }>('boards/recompute', { method: 'POST', body }),
      invalidatesTags: ['AdminPeople', 'AdminAudit'],
    }),
    adminDuplicates: b.query<AdminDuplicates, void>({
      queryFn: () => admin<AdminDuplicates>('duplicates'),
      providesTags: ['AdminPeople'],
    }),
    adminCoins: b.query<AdminCoins, void>({ queryFn: () => admin<AdminCoins>('coins') }),
    adminPersonCoins: b.query<AdminPersonCoins, { id: string; before?: number }>({
      queryFn: ({ id, before }) => admin<AdminPersonCoins>(`people/${id}/coins` + (before ? `?before=${before}` : '')),
    }),
    adminBouts: b.query<
      { bouts: AdminBoutRow[]; next: number | null },
      { state?: string; hidden?: 'yes'; before?: number }
    >({
      queryFn: ({ state, hidden, before }) => {
        const p = new URLSearchParams();
        if (state) p.set('state', state);
        if (hidden) p.set('hidden', hidden);
        if (before) p.set('before', String(before));
        return admin<{ bouts: AdminBoutRow[]; next: number | null }>('bouts' + (p.size ? '?' + p : ''));
      },
      providesTags: ['AdminRooms'],
    }),
    /** a card as a preview (not audited) … */
    adminCardPreview: b.query<AdminCard, { kind: CardKind; size: CardSize }>({
      queryFn: (a) => admin<AdminCard>('cards', { method: 'POST', body: { ...a, download: false } }),
      keepUnusedDataFor: 120,
    }),
    /** … and saved to post (written to the audit list) */
    adminCardSave: b.mutation<AdminCard, { kind: CardKind; size: CardSize }>({
      queryFn: (a) => admin<AdminCard>('cards', { method: 'POST', body: { ...a, download: true } }),
      invalidatesTags: ['AdminAudit'],
    }),
    adminGrowth: b.query<AdminGrowth, void>({ queryFn: () => admin<AdminGrowth>('growth') }),
    adminEngagement: b.query<AdminEngagement, void>({ queryFn: () => admin<AdminEngagement>('engagement') }),
    adminAttention: b.query<AdminAttention, void>({
      queryFn: () => admin<AdminAttention>('attention'),
      providesTags: ['AdminAudit', 'AdminBroadcasts', 'AdminReports', 'AdminRooms'],
    }),
    adminStats: b.query<AdminStats, void>({
      queryFn: () => admin<AdminStats>('stats'),
      providesTags: ['AdminPeople', 'AdminRooms'],
    }),

    /* ---- broadcasts ---- */
    adminBroadcasts: b.query<AdminBroadcasts, void>({
      queryFn: () => admin<AdminBroadcasts>('broadcasts'),
      providesTags: ['AdminBroadcasts'],
    }),
    adminBroadcastStop: b.mutation<{ state: string }, { roomId: string; why: string }>({
      queryFn: ({ roomId, why }) =>
        admin<{ state: string }>(`rooms/${roomId}/broadcast/stop`, { method: 'POST', body: { why } }),
      invalidatesTags: ['AdminBroadcasts', 'AdminRooms', 'AdminAudit'],
    }),
  }),
});

export interface AdminRoomsArgs {
  q?: string;
  state?: string;
  broadcast?: 'on' | 'off';
  hidden?: 'yes' | 'no';
}
export interface AdminAuditArgs {
  actor?: string;
  action?: string;
  q?: string;
}
export interface AdminPeopleArgs {
  q?: string;
  filter: PeopleFilter;
  before?: number;
}
export interface AdminRoomDetail {
  passes: AdminPassRow[];
  broadcast: { state: string; error: string | null } | null;
}

/** a call to the admin proxy: no retries (the page polls), the answer or a Failure; a 401 signs the operator out (adminFetch) */
async function admin<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}) {
  return run(() => adminFetch<T>(path, init), 0);
}

export const {
  useMeQuery,
  useSetAttributionMutation,
  useMyRoomsQuery,
  useMyStandingQuery,
  useLeaderboardQuery,
  useProfileQuery,
  useCalloutQuery,
  usePlayStateQuery,
  useMyCalloutsQuery,
  useShowsQuery,
  useNotificationsQuery,
  useAdminReportsQuery,
  useAdminReportResolveMutation,
  useAdminResultsQuery,
  useAdminResultVoidMutation,
  useAdminBadgeMutation,
  useHandleFreeQuery,
  useSearchPeopleQuery,
  useCheckCalloutQuery,
  useCheckInviteQuery,
  useMarketCandlesQuery,
  useHealthQuery,
  useVenuesQuery,
  useInviteCardQuery,
  useWatchQuery,
  useWatchStreamQuery,
  useWatchTokenQuery,
  useSeatFacesQuery,
  useInviteQuery,
  useRealtimeGrantQuery,
  useHostRoomQuery,
  useHostSeatTokenQuery,
  useSeatChartQuery,
  useUpcomingQuery,
  usePredictionsStatusQuery,
  useMyWalletQuery,
  useShowMarketsQuery,
  useMyPredictionsQuery,
  useOpenMarketsQuery,
  useMarketActivityQuery,
  useShowViewQuery,
  useBroadcastQuery,
  useRecordingsQuery,
  useRecapQuery,
  useBoutQuery,
  useMyCoinsQuery,
  useMyPrefsQuery,
  useSavePrefsMutation,
  useVenueBoardQuery,
  useRoomEventsQuery,
  useAdminOverviewQuery,
  useAdminProvidersQuery,
  useAdminMetricsQuery,
  useAdminRoomsQuery,
  useAdminErrorsQuery,
  useAdminAuditQuery,
  useAdminRoomDetailQuery,
  useAdminMeQuery,
  useAdminAccountsQuery,
  useAdminInviteMutation,
  useAdminAccountChangeMutation,
  useAdminPasscodeMutation,
  useAdminPeopleQuery,
  useAdminPersonQuery,
  useAdminGrantMutation,
  useAdminGrantsQuery,
  useAdminBroadcastsQuery,
  useAdminBroadcastStopMutation,
  useAdminRoomEndMutation,
  useAdminRoomEvictMutation,
  useAdminPassResendMutation,
  useAdminShowHideMutation,
  useAdminCoinsQuery,
  useAdminDuplicatesQuery,
  useAdminSeasonQuery,
  useAdminBoardExcludeMutation,
  useAdminBoardsRecomputeMutation,
  useAdminPersonCoinsQuery,
  useAdminLimitMutation,
  useAdminNoteAddMutation,
  useAdminEmailRevealMutation,
  useAdminCalloutsQuery,
  useAdminBoutsQuery,
  useAdminAttentionQuery,
  useAdminStatsQuery,
  useAdminGrowthQuery,
  useAdminCardPreviewQuery,
  useAdminCardSaveMutation,
  useAdminEngagementQuery,
} = rest;
