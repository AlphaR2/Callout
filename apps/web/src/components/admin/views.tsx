'use client';
// The admin views. Plain tables and numbers, tokens only; each one asks the server on a timer and shows what it says.
import { useState } from 'react';
import type { AdminErrorRow, AdminSample, ProbeResultBody } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card, Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { messageOf } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import {
  useAdminAuditQuery,
  useAdminBroadcastStopMutation,
  useAdminBroadcastsQuery,
  useAdminErrorsQuery,
  useAdminMetricsQuery,
  useAdminOverviewQuery,
  useAdminProvidersQuery,
  useAdminPassResendMutation,
  useAdminRoomDetailQuery,
  useAdminRoomEndMutation,
  useAdminRoomEvictMutation,
  useAdminRoomsQuery,
} from '@/store/api';
import { cn } from '@/lib/cn';

/** the admin views poll the server on a timer (RTK Query `pollingInterval`) and show what it last said */
export const useOverview = () => useAdminOverviewQuery(undefined, { pollingInterval: 10_000 });

export const ago = (t: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 60
    ? `${s}s ago`
    : s < 3600
      ? `${Math.round(s / 60)}m ago`
      : s < 86400
        ? `${Math.round(s / 3600)}h ago`
        : `${Math.round(s / 86400)}d ago`;
};
const span = (sec: number) =>
  sec < 3600
    ? `${Math.round(sec / 60)} min`
    : sec < 172800
      ? `${(sec / 3600).toFixed(1)} h`
      : `${Math.round(sec / 86400)} days`;
export const failed = (q: { error?: unknown }) =>
  (q.error as { message?: string } | undefined)?.message ?? 'Could not load.';
/** nothing to show yet: not answered, and not failed */
const waiting = (q: { data?: unknown; error?: unknown }) => !q.data && !q.error;

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <span className="ed-label-mono text-ink-500">{label}</span>
      <span
        className={cn(
          'font-mono text-[26px] font-bold tabular-nums',
          tone === 'short' && 'text-short',
          tone === 'amber' && 'text-amber',
        )}
      >
        {value}
      </span>
      {sub && <span className="text-[13px] text-ink-300">{sub}</span>}
    </Card>
  );
}

function Loading() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24" />
      ))}
    </div>
  );
}

/* ---------------- overview ---------------- */
export function OverviewView({ query }: { query: ReturnType<typeof useOverview> }) {
  if (waiting(query)) return <Loading />;
  if (query.isError || !query.data)
    return (
      <p role="alert" className="text-short">
        {failed(query)}
      </p>
    );
  const o = query.data;
  const heapPct = Math.round((o.process.heapMb / o.process.heapLimitMb) * 100);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Uptime" value={span(o.uptimeSec)} sub={`node ${o.node}`} />
        <Stat
          label="Heap"
          value={`${o.process.heapMb} MB`}
          sub={`${heapPct}% of the ${o.process.heapLimitMb} MB limit`}
          {...(heapPct > 85 ? { tone: 'short' as const } : heapPct > 70 ? { tone: 'amber' as const } : {})}
        />
        <Stat label="Memory (rss)" value={`${o.process.rssMb} MB`} />
        <Stat
          label="Event loop p99"
          value={`${o.process.loop.p99Ms} ms`}
          sub={`mean ${o.process.loop.meanMs} ms, worst ${o.process.loop.maxMs} ms`}
          {...(o.process.loop.p99Ms > 100
            ? { tone: 'short' as const }
            : o.process.loop.p99Ms > 50
              ? { tone: 'amber' as const }
              : {})}
        />
        <Stat label="Rooms running" value={String(o.live.rooms)} sub="engines in memory on this server" />
        <Stat label="Live sockets" value={String(o.live.sockets)} />
        <Stat label="Database" value={o.store} sub={`jobs: ${o.jobs}`} />
        <Stat
          label="Engine"
          value={o.live.engine}
          {...(o.live.engine === 'starting' ? { tone: 'amber' as const } : {})}
        />
      </div>
      <Card className="flex flex-col gap-3 p-4">
        <span className="ed-label-mono text-ink-500">Rooms by state</span>
        <div className="flex flex-wrap gap-2">
          {Object.entries(o.roomsByState).length ? (
            Object.entries(o.roomsByState)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([state, n]) => (
                <Pill key={state} tone={state === 'live' ? 'long' : state === 'doors' ? 'signal' : 'neutral'}>
                  {state} {n}
                </Pill>
              ))
          ) : (
            <span className="text-ink-300">No rooms yet.</span>
          )}
        </div>
      </Card>
    </>
  );
}

/* ---------------- providers ---------------- */
const TONE: Record<ProbeResultBody['status'], Tone> = {
  ok: 'long',
  degraded: 'amber',
  down: 'short',
  skipped: 'neutral',
};

export function ProvidersView() {
  const q = useAdminProvidersQuery(undefined, { pollingInterval: 30_000 });
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-short">
        {failed(q)}
      </p>
    );
  const { results, at } = q.data;
  const n = (s: ProbeResultBody['status']) => results.filter((r) => r.status === s).length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Pill tone="long">{n('ok')} ok</Pill>
        {n('degraded') > 0 && <Pill tone="amber">{n('degraded')} degraded</Pill>}
        {n('down') > 0 && <Pill tone="short">{n('down')} down</Pill>}
        <Pill>{n('skipped')} not set up</Pill>
        <span className="text-[13px] text-ink-500">checked {ago(at)} · refreshes every 30 s</span>
        <Button size="sm" className="ml-auto" loading={q.isFetching} onClick={() => void q.refetch()}>
          Check now
        </Button>
      </div>
      <Card className="divide-y divide-ink-700">
        {results.map((r) => (
          <div
            key={r.id}
            className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 p-4 sm:grid-cols-[110px_240px_70px_1fr] sm:items-center"
          >
            <Pill tone={TONE[r.status]} dot>
              {r.status}
            </Pill>
            <span className="font-semibold">{r.name}</span>
            <span className="font-mono text-[13px] text-ink-500 sm:text-right">{r.ms == null ? '' : `${r.ms} ms`}</span>
            <span className="col-span-2 text-[14px] text-ink-300 sm:col-span-1">{r.detail}</span>
          </div>
        ))}
      </Card>
      <p className="text-[13px] text-ink-500">
        Providers are asked from this server, so what you see is what it sees. A venue that only answers partner
        addresses reports “degraded” anywhere else.
      </p>
    </>
  );
}

/* ---------------- rooms ---------------- */
/** A destructive button asks twice: the first click arms it for four seconds, the second does it. */
export function ConfirmButton({
  label,
  confirm,
  onConfirm,
  busy,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      size="sm"
      variant={armed ? 'danger' : 'secondary'}
      loading={!!busy}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          setTimeout(() => setArmed(false), 4000);
        } else {
          setArmed(false);
          onConfirm();
        }
      }}
    >
      {armed ? confirm : label}
    </Button>
  );
}

function RoomPasses({ roomId }: { roomId: string }) {
  const q = useAdminRoomDetailQuery(roomId);
  const [resend, { isLoading }] = useAdminPassResendMutation();
  if (!q.data) return <p className="p-3 text-[13px] text-ink-500">{q.error ? failed(q) : 'Loading passes…'}</p>;
  if (!q.data.length) return <p className="p-3 text-[13px] text-ink-500">No passes.</p>;
  return (
    <div className="divide-y divide-ink-700">
      {q.data.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-[13px]">
          <span className="font-semibold">{p.name}</span>
          <Pill>{p.status}</Pill>
          {p.seat && <span className="font-mono text-ink-300">{p.seat}</span>}
          <span className="font-mono text-ink-500">{p.contact ?? 'no email'}</span>
          {p.mail && (
            <Pill tone={p.mail === 'sent' || p.mail === 'outbox' ? 'long' : p.mail === 'failed' ? 'short' : 'neutral'}>
              {p.mail}
            </Pill>
          )}
          {p.mailWhy && <span className="text-ink-500">{p.mailWhy}</span>}
          {p.contact && (
            <Button
              size="sm"
              className="ml-auto"
              loading={isLoading}
              onClick={() =>
                void resend({ roomId, passId: p.id })
                  .unwrap()
                  .then(() => toast.ok('Pass email queued'))
                  .catch((e) => toast.error('Could not queue it', messageOf(e)))
              }
            >
              Resend email
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

/** what is on air now (each with a stop), and this month's recorder minutes: the cost of broadcasting at a glance */
function Broadcasts() {
  const q = useAdminBroadcastsQuery(undefined, { pollingInterval: 15_000 });
  const [stop, stopping] = useAdminBroadcastStopMutation();
  const b = q.data;
  return (
    <Card className="flex flex-col gap-3 p-4" label="Broadcasts">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Broadcasts</h2>
        {b && (
          <span className="text-[13px] text-ink-300">
            {b.month.label}: {b.month.broadcasts} broadcast{b.month.broadcasts === 1 ? '' : 's'},{' '}
            <span className="font-mono tabular-nums text-paper">{b.month.minutes}</span> recorder minutes
          </span>
        )}
      </div>
      {!b ? (
        <p className="text-[13px] text-ink-500">{q.isError ? failed(q) : 'Loading…'}</p>
      ) : !b.live.length ? (
        <p className="text-[13px] text-ink-500">Nothing on air.</p>
      ) : (
        <ul className="divide-y divide-ink-700">
          {b.live.map((l) => (
            <li key={l.room} className="flex flex-wrap items-center gap-3 py-2 text-[14px]">
              <Pill tone={l.state === 'live' ? 'long' : 'amber'} dot>
                {l.state}
              </Pill>
              <span className="font-semibold">{l.name}</span>
              <span className="text-ink-300">{l.host ? '@' + l.host : ''}</span>
              <span className="font-mono text-[13px] text-ink-500">{l.minutes} min</span>
              <span className="ml-auto">
                <ConfirmButton
                  label="Stop broadcast"
                  confirm="Sure? The battle goes on"
                  busy={stopping.isLoading}
                  onConfirm={() =>
                    void stop({ roomId: l.room, why: 'stopped by an admin' })
                      .unwrap()
                      .then(() => toast.ok('The broadcast is stopping'))
                      .catch((e) => toast.error('Could not stop it', messageOf(e)))
                  }
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function RoomsView() {
  const q = useAdminRoomsQuery(undefined, { pollingInterval: 15_000 });
  const rows = q.data ?? [];
  const page = usePage(rows);
  const [open, setOpen] = useState<string | null>(null);
  const [end, ending] = useAdminRoomEndMutation();
  const [evict, evicting] = useAdminRoomEvictMutation();
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-short">
        {failed(q)}
      </p>
    );
  if (!rows.length) return <p className="text-ink-300">No rooms yet.</p>;
  const over = (state: string) => state === 'ended' || state === 'closed';
  return (
    <div className="flex flex-col gap-3">
      <Broadcasts />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[14px]">
          <thead className="ed-label-mono text-ink-500">
            <tr>
              {['Room', 'State', 'Format', 'Passes', 'Seated', 'Engine', 'Broadcast', 'Updated', ''].map((h) => (
                <th key={h} className="p-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700">
            {page.items.map((r) => (
              <FragmentRow key={r.id}>
                <tr>
                  <td className="p-3">
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                      aria-expanded={open === r.id}
                    >
                      <span className="font-semibold">{r.name}</span>
                      <span className="block font-mono text-[12px] text-ink-500">{r.id}</span>
                    </button>
                  </td>
                  <td className="p-3">
                    <Pill tone={r.state === 'live' ? 'long' : r.state === 'doors' ? 'signal' : 'neutral'}>
                      {r.state}
                    </Pill>
                  </td>
                  <td className="p-3 text-ink-300">
                    {r.play} · {r.size}
                  </td>
                  <td className="p-3 font-mono tabular-nums">{r.passes}</td>
                  <td className="p-3 font-mono tabular-nums">{r.seated}</td>
                  <td className="p-3">
                    {r.running ? (
                      <Pill tone="long" dot>
                        running
                      </Pill>
                    ) : (
                      <span className="text-ink-500">idle</span>
                    )}
                  </td>
                  <td className="p-3">
                    {r.broadcast ? <Pill tone="signal">on</Pill> : <span className="text-ink-500">off</span>}
                  </td>
                  <td className="p-3 text-ink-300">{ago(r.updatedAt)}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      {r.watch && (
                        <a
                          className="self-center text-signal underline-offset-2 hover:underline"
                          href={r.watch}
                          target="_blank"
                          rel="noreferrer"
                        >
                          watch
                        </a>
                      )}
                      {r.running && (
                        <ConfirmButton
                          label="Evict engine"
                          confirm="Sure? Sockets reconnect"
                          busy={evicting.isLoading}
                          onConfirm={() =>
                            void evict(r.id)
                              .unwrap()
                              .then((o) =>
                                toast.ok(
                                  o.evicted
                                    ? 'Engine stopped; it restarts when someone connects'
                                    : 'No engine was running',
                                ),
                              )
                              .catch((e) => toast.error('Could not evict', messageOf(e)))
                          }
                        />
                      )}
                      {!over(r.state) && (
                        <ConfirmButton
                          label="End room"
                          confirm="Sure? This ends the show"
                          busy={ending.isLoading}
                          onConfirm={() =>
                            void end({ roomId: r.id, why: 'ended by an operator' })
                              .unwrap()
                              .then(() => toast.ok('Room ended'))
                              .catch((e) => toast.error('Could not end it', messageOf(e)))
                          }
                        />
                      )}
                    </div>
                  </td>
                </tr>
                {open === r.id && (
                  <tr>
                    <td colSpan={9} className="bg-ink-950/40">
                      <RoomPasses roomId={r.id} />
                    </td>
                  </tr>
                )}
              </FragmentRow>
            ))}
          </tbody>
        </table>
      </Card>
      <Pager {...page.pager} label="Rooms" />
    </div>
  );
}

/** a row group with its own key (a table body takes rows, not fragments with keys, in one place) */
function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/* ---------------- audit ---------------- */
export function AuditView() {
  const q = useAdminAuditQuery(undefined, { pollingInterval: 15_000 });
  const rows = q.data ?? [];
  const page = usePage(rows);
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-short">
        {failed(q)}
      </p>
    );
  if (!rows.length) return <p className="text-ink-300">Nothing has been done from the admin area yet.</p>;
  return (
    <div className="flex flex-col gap-3">
      <Card className="divide-y divide-ink-700">
        {page.items.map((a, i) => (
          <div key={`${a.at}-${i}`} className="flex flex-wrap items-center gap-3 p-4 text-[14px]">
            <Pill tone={a.detail.ok === false ? 'short' : 'long'}>{a.detail.ok === false ? 'failed' : 'done'}</Pill>
            <span className="font-semibold">{a.action}</span>
            <span className="font-mono text-[13px] text-ink-300">{a.target}</span>
            <span className="text-ink-500">by {a.actor}</span>
            <span className="ml-auto text-[13px] text-ink-500">{ago(a.at)}</span>
            {typeof a.detail.why === 'string' && (
              <span className="w-full text-[13px] text-ink-300">{a.detail.why}</span>
            )}
          </div>
        ))}
      </Card>
      <Pager {...page.pager} label="Audit" />
    </div>
  );
}

/* ---------------- performance ---------------- */
function Chart({
  title,
  unit,
  points,
  limit,
  className,
}: {
  title: string;
  unit: string;
  points: Array<{ t: number; v: number }>;
  /** a line the value must not reach (the heap limit) */
  limit?: number | null;
  className?: string;
}) {
  const W = 600,
    H = 120;
  const vs = points.map((p) => p.v);
  const max = Math.max(1, ...(limit ? [limit] : []), ...vs);
  const t0 = points[0]?.t ?? 0,
    t1 = points.at(-1)?.t ?? 1;
  const x = (t: number) => (t1 === t0 ? W : ((t - t0) / (t1 - t0)) * W);
  const y = (v: number) => H - (v / max) * (H - 6) - 3;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = vs.at(-1);
  return (
    <Card className={cn('flex flex-col gap-2 p-4', className)}>
      <div className="flex items-baseline justify-between">
        <span className="ed-label-mono text-ink-500">{title}</span>
        <span className="font-mono text-[15px] tabular-nums">{last == null ? '' : `${last} ${unit}`}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} over time`} className="h-28 w-full text-signal">
        {limit ? (
          <line
            x1="0"
            x2={W}
            y1={y(limit)}
            y2={y(limit)}
            className="stroke-short"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        ) : null}
        {points.length > 1 && (
          <path d={line} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <span className="text-[12px] text-ink-500">
        {points.length > 1
          ? `last ${span(Math.round((t1 - t0) / 1000))}, peak ${Math.max(...vs)} ${unit}`
          : 'collecting samples…'}
      </span>
    </Card>
  );
}

export function PerformanceView({ heapLimitMb }: { heapLimitMb: number | null }) {
  const q = useAdminMetricsQuery(undefined, { pollingInterval: 15_000 });
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-short">
        {failed(q)}
      </p>
    );
  const s: AdminSample[] = q.data.samples;
  const series = (f: (x: AdminSample) => number) => s.map((x) => ({ t: x.t, v: f(x) }));
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Chart title="Heap" unit="MB" points={series((x) => x.heapMb)} limit={heapLimitMb} />
      <Chart title="Memory (rss)" unit="MB" points={series((x) => x.rssMb)} />
      <Chart title="Event-loop delay p99" unit="ms" points={series((x) => x.loopP99Ms)} />
      <Chart title="Live sockets" unit="" points={series((x) => x.sockets)} />
      <Chart title="Rooms running" unit="" points={series((x) => x.rooms)} />
      <Card className="p-4 text-[13px] text-ink-500">
        Sampled every {Math.round(q.data.everyMs / 1000)} s and kept in the server’s memory (about six hours); a restart
        empties it. The dashed line is the heap limit: the server restarts itself cleanly before it is reached.
      </Card>
    </div>
  );
}

/* ---------------- errors ---------------- */
export function ErrorsView() {
  const q = useAdminErrorsQuery(undefined, { pollingInterval: 15_000 });
  const rows: AdminErrorRow[] = q.data ?? [];
  const page = usePage(rows);
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-short">
        {failed(q)}
      </p>
    );
  if (!rows.length) return <p className="text-ink-300">Nothing has gone wrong since this server started.</p>;
  return (
    <div className="flex flex-col gap-3">
      <Card className="divide-y divide-ink-700">
        {page.items.map((e, i) => (
          <div key={`${e.at}-${i}`} className="flex flex-col gap-1 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="short">{e.kind}</Pill>
              <span className="text-[13px] text-ink-500">{ago(e.at)}</span>
              {e.where && <span className="font-mono text-[12px] text-ink-300">{e.where}</span>}
            </div>
            <p className="font-mono text-[13px] break-words text-paper">{e.message}</p>
          </div>
        ))}
      </Card>
      <Pager {...page.pager} label="Errors" />
    </div>
  );
}
