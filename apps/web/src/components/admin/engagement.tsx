'use client';
// Engagement: what people do: rooms made, results scored, callouts sent and follows a day for the last 30 days, the sizes of the
// rooms, and who hosts and plays most (their public handles). Totals; nothing here is a person's private activity.
import { useAdminEngagementQuery } from '@/store/api';
import { Await, Bars, Empty, PageHead, Panel, PersonLink, Stat, num } from './admin-ui';

export function EngagementPage() {
  const q = useAdminEngagementQuery(undefined, { pollingInterval: 60_000 });
  return (
    <>
      <PageHead page="engagement" />
      <Await q={q}>
        {(e) => {
          const sum = (k: 'rooms' | 'results' | 'callouts' | 'follows') => e.perDay.reduce((a, d) => a + d[k], 0);
          const total = e.roomsBySize.reduce((a, r) => a + r.rooms, 0);
          return (
            <>
              <section aria-label="Last 30 days" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Rooms made" value={num(sum('rooms'))} sub="last 30 days" />
                <Stat
                  label="Results scored"
                  term="finish"
                  value={num(sum('results'))}
                  sub="one per real person per room"
                />
                <Stat
                  label="Callouts sent"
                  term="callout"
                  value={num(e.callouts.sent)}
                  sub={`${num(e.callouts.accepted)} accepted${e.callouts.sent ? ` · ${Math.round((e.callouts.accepted / e.callouts.sent) * 100)}%` : ''}`}
                />
                <Stat
                  label="Average field"
                  term="field"
                  value={e.avgField == null ? '—' : String(e.avgField)}
                  sub="players in a scored room"
                />
              </section>
              <section aria-label="Each day" className="grid gap-3 lg:grid-cols-2">
                <Bars
                  title="Rooms a day"
                  points={e.perDay.map((d) => ({ label: d.day, value: d.rooms }))}
                  total={num(sum('rooms'))}
                />
                <Bars
                  title="Results a day"
                  points={e.perDay.map((d) => ({ label: d.day, value: d.results }))}
                  total={num(sum('results'))}
                />
                <Bars
                  title="Callouts a day"
                  points={e.perDay.map((d) => ({ label: d.day, value: d.callouts }))}
                  total={num(sum('callouts'))}
                />
                <Bars
                  title="Follows a day"
                  points={e.perDay.map((d) => ({ label: d.day, value: d.follows }))}
                  total={num(sum('follows'))}
                />
              </section>
              <div className="grid gap-5 lg:grid-cols-3">
                <Panel title="Room sizes">
                  {!e.roomsBySize.length ? (
                    <Empty title="No rooms in the last 30 days." />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {e.roomsBySize.map((r) => (
                        <li key={r.size} className="flex flex-col gap-1">
                          <div className="flex justify-between text-[14px]">
                            <span>{r.size === 1 ? 'Solo' : `${r.size} seats`}</span>
                            <span className="font-mono text-ink-300 tabular-nums">{num(r.rooms)}</span>
                          </div>
                          <span className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                            <span
                              className="block h-full rounded-full bg-signal"
                              style={{ width: `${total ? Math.round((r.rooms / total) * 100) : 0}%` }}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
                <Panel title="Top hosts">
                  {!e.top.hosts.length ? (
                    <Empty title="No one hosted in the last 30 days." />
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {e.top.hosts.map((h) => (
                        <li key={h.id} className="flex justify-between text-[14px]">
                          <PersonLink id={h.id} handle={h.handle} name="someone" />
                          <span className="font-mono text-ink-300 tabular-nums">{h.rooms} rooms</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
                <Panel title="Top players">
                  {!e.top.players.length ? (
                    <Empty title="No scored results in the last 30 days." />
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {e.top.players.map((p) => (
                        <li key={p.id} className="flex justify-between text-[14px]">
                          <PersonLink id={p.id} handle={p.handle} name="someone" />
                          <span className="font-mono text-ink-300 tabular-nums">{p.results} results</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            </>
          );
        }}
      </Await>
    </>
  );
}
