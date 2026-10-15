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
  Me,
  MyRoom,
  AdminAuditRow,
  AdminErrorRow,
  AdminOverview,
  AdminPassRow,
  AdminRoomRow,
  AdminSample,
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

export const rest = createApi({
  reducerPath: 'rest',
  baseQuery: fakeBaseQuery<Failure>(),
  /* a room's host view is refetched when something that changes it says so (`invalidateTags`) */
  tagTypes: ['HostRoom', 'AdminRooms', 'AdminRoom', 'AdminAudit', 'Me'],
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

    /* ---- the signed-in person (the session cookie; a 401 is "signed out", not a failure to retry) ---- */
    me: b.query<Me, void>({
      queryFn: () => run(() => data(api.me(), 200), 1),
      providesTags: ['Me'],
    }),
    myRooms: b.query<MyRoom[], void>({
      queryFn: () => run(async () => (await data(api.myRooms(), 200)).rooms, 1),
      providesTags: ['Me'],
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
    adminMetrics: b.query<{ everyMs: number; samples: AdminSample[] }, void>({
      queryFn: () => admin<{ everyMs: number; samples: AdminSample[] }>('metrics'),
    }),
    adminRooms: b.query<AdminRoomRow[], void>({
      queryFn: async () => {
        const r = await admin<{ rooms: AdminRoomRow[] }>('rooms');
        return 'data' in r ? { data: r.data.rooms } : r;
      },
      providesTags: ['AdminRooms'],
    }),
    adminRoomDetail: b.query<AdminPassRow[], string>({
      queryFn: async (roomId) => {
        const r = await admin<{ passes: AdminPassRow[] }>(`rooms/${roomId}`);
        return 'data' in r ? { data: r.data.passes } : r;
      },
      providesTags: (_r, _e, id) => [{ type: 'AdminRoom', id }],
    }),
    adminErrors: b.query<AdminErrorRow[], void>({
      queryFn: async () => {
        const r = await admin<{ errors: AdminErrorRow[] }>('errors');
        return 'data' in r ? { data: r.data.errors } : r;
      },
    }),
    adminAudit: b.query<AdminAuditRow[], void>({
      queryFn: async () => {
        const r = await admin<{ audit: AdminAuditRow[] }>('audit');
        return 'data' in r ? { data: r.data.audit } : r;
      },
      providesTags: ['AdminAudit'],
    }),
    /* the operator's actions: each refreshes what it changed, and the audit list */
    adminRoomEnd: b.mutation<{ state: string }, { roomId: string; why?: string }>({
      queryFn: ({ roomId, why }) =>
        admin<{ state: string }>(`rooms/${roomId}/end`, { method: 'POST', body: why ? { why } : {} }),
      invalidatesTags: ['AdminRooms', 'AdminAudit'],
    }),
    adminRoomEvict: b.mutation<{ evicted: boolean }, string>({
      queryFn: (roomId) => admin<{ evicted: boolean }>(`rooms/${roomId}/evict`, { method: 'POST', body: {} }),
      invalidatesTags: ['AdminRooms', 'AdminAudit'],
    }),
    adminPassResend: b.mutation<{ queued: boolean }, { roomId: string; passId: string }>({
      queryFn: ({ roomId, passId }) =>
        admin<{ queued: boolean }>(`rooms/${roomId}/passes/${passId}/resend`, { method: 'POST', body: {} }),
      invalidatesTags: (_r, _e, a) => [{ type: 'AdminRoom', id: a.roomId }, 'AdminAudit'],
    }),
  }),
});

/** a call to the admin proxy: no retries (the page polls), the answer or a Failure; a 401 signs the operator out (adminFetch) */
async function admin<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}) {
  return run(() => adminFetch<T>(path, init), 0);
}

export const {
  useMeQuery,
  useMyRoomsQuery,
  useHandleFreeQuery,
  useHealthQuery,
  useVenuesQuery,
  useInviteCardQuery,
  useWatchQuery,
  useWatchStreamQuery,
  useWatchTokenQuery,
  useInviteQuery,
  useRealtimeGrantQuery,
  useHostRoomQuery,
  useHostSeatTokenQuery,
  useBroadcastQuery,
  useRecordingsQuery,
  useRecapQuery,
  useVenueBoardQuery,
  useRoomEventsQuery,
  useAdminOverviewQuery,
  useAdminProvidersQuery,
  useAdminMetricsQuery,
  useAdminRoomsQuery,
  useAdminErrorsQuery,
  useAdminAuditQuery,
  useAdminRoomDetailQuery,
  useAdminRoomEndMutation,
  useAdminRoomEvictMutation,
  useAdminPassResendMutation,
} = rest;
