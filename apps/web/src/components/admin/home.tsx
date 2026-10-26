'use client';
// Home: what needs an admin now, the growth goal, and today's numbers. Every number is a count from the database.
import type { AdminAttentionItem, AdminStats } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useAdminAttentionQuery, useAdminStatsQuery } from '@/store/api';
import { Await, Bars, Empty, PageHead, Panel, Stat, num } from './admin-ui';
import { go } from './admin-route';
import { InfoTip } from './info';

export function HomePage() {
  const stats = useAdminStatsQuery(undefined, { pollingInterval: 30_000 });
  const att = useAdminAttentionQuery(undefined, { pollingInterval: 30_000 });
  return (
    <>
      <PageHead page="home" />
      <Panel title="Needs attention">
        <Await q={att} rows={1}>
          {(a) =>
            a.items.length ? (
              <ul className="flex flex-col gap-2">
                {a.items.map((i) => (
                  <Attention key={i.id} item={i} />
                ))}
              </ul>
            ) : (
              <Empty title="Nothing needs you.">
                No failed broadcasts, no open reports, no pass emails stuck, every provider answering. This list fills
                up by itself when something does.
              </Empty>
            )
          }
        </Await>
      </Panel>
      <Await q={stats} rows={4}>
        {(s) => (
          <>
            <section aria-label="Today" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Stat
                label="People"
                term="onboarded"
                value={num(s.people.total)}
                sub={`+${num(s.people.today)} today · +${num(s.people.week)} this week · ${pct(s.people.onboarded, s.people.total)} onboarded`}
              />
              <Stat
                label="Rooms"
                value={num(s.rooms.total)}
                sub={`+${num(s.rooms.today)} today · ${num(s.rooms.onAir)} on air now`}
                onClick={() => go('rooms')}
              />
              <Stat
                label="Results"
                term="finish"
                value={num(s.results.total)}
                sub={`${num(s.results.week)} in the last 7 days`}
                onClick={() => go('battles')}
              />
              <Stat
                label="Callouts"
                term="callout"
                value={num(s.callouts.total)}
                sub={`${num(s.callouts.week)} this week · ${num(s.callouts.accepted)} accepted so far`}
                onClick={() => go('callouts')}
              />
              <Stat
                label="Broadcast minutes"
                term="usage"
                value={num(s.broadcasts.minutes)}
                sub={`${num(s.broadcasts.shows)} shows this month · ${num(s.broadcasts.onAir)} on air now`}
                onClick={() => go('broadcasts')}
              />
              <Stat
                label="Open reports"
                term="report"
                value={num(s.reports.open)}
                {...(s.reports.open ? { tone: 'amber' as const } : {})}
                sub={s.reports.open ? 'waiting for an admin' : 'all settled'}
                onClick={() => go('moderation')}
              />
            </section>
            <section aria-label="The last 14 days" className="grid gap-3 lg:grid-cols-3">
              <Bars
                title="New people a day"
                points={s.perDay.map((d) => ({ label: d.day, value: d.people }))}
                total={num(s.perDay.reduce((a, d) => a + d.people, 0))}
              />
              <Bars
                title="Rooms a day"
                points={s.perDay.map((d) => ({ label: d.day, value: d.rooms }))}
                total={num(s.perDay.reduce((a, d) => a + d.rooms, 0))}
              />
              <Bars
                title="Results a day"
                points={s.perDay.map((d) => ({ label: d.day, value: d.results }))}
                total={num(s.perDay.reduce((a, d) => a + d.results, 0))}
              />
            </section>
            <Goal s={s} />
          </>
        )}
      </Await>
    </>
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '0%');

const DOT = { high: 'bg-short', medium: 'bg-amber', info: 'bg-signal' } as const;

function Attention({ item }: { item: AdminAttentionItem }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-700 bg-ink-950/40 p-3">
      <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', DOT[item.severity])} />
      <div className="flex min-w-0 flex-1 basis-64 flex-col">
        <span className="font-semibold text-paper">{item.title}</span>
        <span className="text-[13px] text-ink-300">{item.detail}</span>
      </div>
      <Button size="sm" onClick={() => go(item.page)}>
        Open
      </Button>
    </li>
  );
}

/** the goal, quietly: one small line (people now, the target, what each remaining day needs, the last week's pace) */
function Goal({ s }: { s: AdminStats }) {
  const g = s.goal;
  const reached = s.people.total >= g.target;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[13px] text-ink-500">
      <span>
        Goal {num(g.target)} by {g.by}
      </span>
      <InfoTip term="goal" />
      <span aria-hidden>·</span>
      <span>
        {reached
          ? 'reached'
          : `${num(g.needPerDay)} a day needed · ${num(g.nowPerDay)} a day now · ${num(g.projected)} projected`}
      </span>
    </p>
  );
}
