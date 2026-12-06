'use client';
// Health: is the platform itself well. The server's vitals, the outside services it depends on, its performance over time and the
// errors it has recorded lately. Polls on a timer and shows what the server last said.
import { useState } from 'react';
import type { AdminHouseWallet, ProbeResultBody } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card, Pill, type Tone } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { Segmented } from '@/components/ui/segmented';
import { useAdminErrorsQuery, useAdminMetricsQuery, useAdminOverviewQuery, useAdminProvidersQuery } from '@/store/api';
import { Await, Chart, Empty, ErrorLine, Loading, PageHead, Stat, ago, span, waiting } from './admin-ui';

/** the overview also feeds the sidebar's status line */
export const useOverview = () => useAdminOverviewQuery(undefined, { pollingInterval: 10_000 });

type Tab = 'vitals' | 'providers' | 'performance' | 'errors';

export function HealthPage() {
  const [tab, setTab] = useState<Tab>('vitals');
  const overview = useOverview();
  return (
    <>
      <PageHead page="health" />
      <Segmented<Tab>
        label="Health"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'vitals', label: 'Vitals' },
          { value: 'providers', label: 'Providers' },
          { value: 'performance', label: 'Performance' },
          { value: 'errors', label: 'Errors' },
        ]}
      />
      {tab === 'vitals' && <Vitals q={overview} />}
      {tab === 'providers' && <Providers />}
      {tab === 'performance' && <Performance heapLimitMb={overview.data?.process.heapLimitMb ?? null} />}
      {tab === 'errors' && <Errors />}
    </>
  );
}

function Vitals({ q }: { q: ReturnType<typeof useOverview> }) {
  return (
    <Await q={q}>
      {(o) => {
        const heapPct = Math.round((o.process.heapMb / o.process.heapLimitMb) * 100);
        return (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Uptime" term="uptime" value={span(o.uptimeSec)} sub={`node ${o.node}`} />
              <Stat
                label="Heap"
                term="heap"
                value={`${o.process.heapMb} MB`}
                sub={`${heapPct}% of the ${o.process.heapLimitMb} MB limit`}
                {...(heapPct > 85 ? { tone: 'short' as const } : heapPct > 70 ? { tone: 'amber' as const } : {})}
              />
              <Stat label="Memory (rss)" term="rss" value={`${o.process.rssMb} MB`} />
              <Stat
                label="Event loop p99"
                term="loop"
                value={`${o.process.loop.p99Ms} ms`}
                sub={`mean ${o.process.loop.meanMs} ms, worst ${o.process.loop.maxMs} ms`}
                {...(o.process.loop.p99Ms > 100
                  ? { tone: 'short' as const }
                  : o.process.loop.p99Ms > 50
                    ? { tone: 'amber' as const }
                    : {})}
              />
              <Stat
                label="Rooms running"
                term="engine"
                value={String(o.live.rooms)}
                sub="engines in memory on this server"
              />
              <Stat label="Live sockets" term="sockets" value={String(o.live.sockets)} />
              <Stat label="Database" term="store" value={o.store} sub={`jobs: ${o.jobs}`} />
              <Stat
                label="Engine"
                term="engine"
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
      }}
    </Await>
  );
}

const TONE: Record<ProbeResultBody['status'], Tone> = {
  ok: 'long',
  degraded: 'amber',
  down: 'short',
  skipped: 'neutral',
};

function Providers() {
  const q = useAdminProvidersQuery(undefined, { pollingInterval: 30_000 });
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data) return <ErrorLine q={q} />;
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

function Performance({ heapLimitMb }: { heapLimitMb: number | null }) {
  const q = useAdminMetricsQuery(undefined, { pollingInterval: 15_000 });
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data) return <ErrorLine q={q} />;
  const s = q.data.samples;
  const series = (f: (x: (typeof s)[number]) => number) => s.map((x) => ({ t: x.t, v: f(x) }));
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Chart title="Heap" term="heap" unit="MB" points={series((x) => x.heapMb)} limit={heapLimitMb} />
      <Chart title="Memory (rss)" term="rss" unit="MB" points={series((x) => x.rssMb)} />
      <Chart title="Event-loop delay p99" term="loop" unit="ms" points={series((x) => x.loopP99Ms)} />
      <Chart title="Live sockets" term="sockets" unit="" points={series((x) => x.sockets)} />
      <Chart title="Rooms running" term="engine" unit="" points={series((x) => x.rooms)} />
      <Card className="p-4 text-[13px] text-ink-500">
        Sampled every {Math.round(q.data.everyMs / 1000)} s, kept each minute in the database for seven days, so a
        restart does not empty it. The dashed line is the heap limit: the server restarts itself cleanly before it is
        reached.
      </Card>
      <Card className="flex flex-col gap-2 p-4 text-[14px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">Phoenix</span>
          <Pill tone={q.data.phoenix === 'signed in' ? 'long' : 'neutral'}>{q.data.phoenix}</Pill>
        </div>
        <p className="text-[13px] text-ink-500">
          {q.data.phoenix === 'signed in'
            ? 'Prices are read with our signed-in session, at its higher rate limits.'
            : 'Prices are read anonymously. Set PHOENIX_AUTH_SECRET on the server to sign in.'}
        </p>
      </Card>
      {q.data.chain && <HouseWallet w={q.data.chain} />}
    </div>
  );
}

function Errors() {
  const q = useAdminErrorsQuery(undefined, { pollingInterval: 15_000 });
  const rows = q.data ?? [];
  const page = usePage(rows);
  if (waiting(q)) return <Loading />;
  if (q.isError || !q.data) return <ErrorLine q={q} />;
  if (!rows.length)
    return (
      <Empty title="Nothing has gone wrong since this server started.">
        Errors the server catches (a failed request, a provider that did not answer, a background job that threw) appear
        here. The list empties when the server restarts; the logs keep the full record.
      </Empty>
    );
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

/** the server wallet behind the USDC questions: what it holds, and whether a market is stuck */
function HouseWallet({ w }: { w: AdminHouseWallet }) {
  const warn = w.low.length > 0 || w.stuck > 0;
  return (
    <Card className="flex flex-col gap-2 p-4 text-[14px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">USDC house wallet</span>
        <Pill tone={w.cluster === 'devnet' ? 'signal' : 'amber'}>{w.cluster}</Pill>
        {warn && <Pill tone="short">needs a look</Pill>}
      </div>
      <p className="font-mono text-[12px] break-all text-ink-300">{w.address}</p>
      <p className="tabular-nums">
        {w.sol == null ? '—' : w.sol.toFixed(3)} SOL · {w.usdc == null ? '—' : w.usdc.toFixed(2)} USDC · {w.open} open
        {w.stuck > 0 ? ` · ${w.stuck} past their end and not settled` : ''}
      </p>
      {w.low.length > 0 && <p className="text-[13px] text-short">Low: {w.low.join(', ')}. Top the wallet up.</p>}
    </Card>
  );
}
