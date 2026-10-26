'use client';
// Growth: where people come from, whether they come back, and how far each step of joining gets. All totals (nothing here names a
// visitor). Also the link builder: add a tag to a link so the people it brings are counted under it.
import { Copy } from 'lucide-react';
import { useState } from 'react';
import type { AdminGrowth } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Card } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { useAdminGrowthQuery } from '@/store/api';
import { Await, Bars, Chart, Empty, PageHead, Panel, PersonLink, Stat, num } from './admin-ui';
import { InfoTip } from './info';

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function GrowthPage() {
  const q = useAdminGrowthQuery(undefined, { pollingInterval: 60_000 });
  return (
    <>
      <PageHead page="growth" />
      <Await q={q}>
        {(g) => (
          <>
            <Headline g={g} />
            <PeopleOverTime g={g} />
            <div className="grid gap-5 lg:grid-cols-2">
              <Sources g={g} />
              <Funnel g={g} />
            </div>
            <Retention g={g} />
            <div className="grid gap-5 lg:grid-cols-2">
              <Active g={g} />
              <Visits g={g} />
            </div>
            <Referrals g={g} />
            <LinkBuilder />
          </>
        )}
      </Await>
    </>
  );
}

function Headline({ g }: { g: AdminGrowth }) {
  const last30 = g.people.slice(-30).reduce((a, d) => a + d.joined, 0);
  const total = g.people.at(-1)?.total ?? 0;
  return (
    <section aria-label="At a glance" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label="People" value={num(total)} sub={`+${num(last30)} in 30 days`} />
      <Stat
        label="Active today"
        term="dau"
        value={num(g.active.dau)}
        sub={`${num(g.active.wau)} in 7 days · ${num(g.active.mau)} in 30`}
      />
      <Stat
        label="Stickiness"
        term="stickiness"
        value={g.active.stickiness == null ? '—' : `${g.active.stickiness}%`}
        sub={g.active.stickiness == null ? 'needs a month of data' : 'active today of active this month'}
      />
      <Stat
        label="Visits, 7 days"
        term="visits"
        value={num(g.visits.views7)}
        sub={`${num(g.visits.visitors7)} first visits of the day`}
      />
    </section>
  );
}

function PeopleOverTime({ g }: { g: AdminGrowth }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Chart
        title="People, last 90 days"
        unit=""
        points={g.people.map((d) => ({ t: Date.parse(d.day), v: d.total }))}
      />
      <Bars
        title="New people a day, last 90 days"
        points={g.people.map((d) => ({ label: d.day, value: d.joined }))}
        total={num(g.people.reduce((a, d) => a + d.joined, 0))}
      />
    </div>
  );
}

function Sources({ g }: { g: AdminGrowth }) {
  const total = g.sources.reduce((a, s) => a + s.joined, 0);
  return (
    <Panel title="Where new people come from" term="source">
      {!g.sources.length ? (
        <Empty title="No one joined in the last 30 days." />
      ) : (
        <ul className="flex flex-col gap-2">
          {g.sources.map((s) => (
            <li key={s.src} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[14px]">
                <span className="font-semibold">{s.src}</span>
                <span className="font-mono text-ink-300 tabular-nums">
                  {num(s.joined)} · {pct(s.joined, total)}% · {pct(s.onboarded, s.joined)}% set up
                </span>
              </div>
              <span className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                <span className="block h-full rounded-full bg-signal" style={{ width: `${pct(s.joined, total)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[13px] text-ink-500">
        “unknown” is anyone who joined before sources were counted, or whose browser did not say.
      </p>
    </Panel>
  );
}

function Funnel({ g }: { g: AdminGrowth }) {
  const f = g.funnel;
  const steps: Array<[string, number]> = [
    ['Joined', f.joined],
    ['Finished setting up', f.onboarded],
    ['Played a battle', f.played],
    ['Hosted a room', f.hosted],
    ['Came back on a later day', f.returned],
  ];
  return (
    <Panel title={`From joining to coming back (last ${f.days} days)`} term="funnel">
      {!f.joined ? (
        <Empty title="No one joined in this period." />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {steps.map(([label, n], i) => (
            <li key={label} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[14px]">
                <span>{label}</span>
                <span className="font-mono text-ink-300 tabular-nums">
                  {num(n)} · {pct(n, f.joined)}%
                  {i > 0 && steps[i - 1]![1] > n && f.joined ? ` · −${pct(steps[i - 1]![1] - n, f.joined)} pts` : ''}
                </span>
              </div>
              <span className="h-2 overflow-hidden rounded-full bg-ink-700">
                <span className="block h-full rounded-full bg-volt" style={{ width: `${pct(n, f.joined)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Retention({ g }: { g: AdminGrowth }) {
  const cell = (v: number | null) =>
    v == null ? <span className="text-ink-500">—</span> : <span className="font-mono tabular-nums">{v}%</span>;
  return (
    <Panel title="Do they come back? (weekly cohorts)" term="retention">
      {!g.retention.length ? (
        <Empty title="No cohorts yet.">A cohort is a week of new people. They appear as people join.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-[14px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                <th className="p-2 font-normal">Joined the week of</th>
                <th className="p-2 font-normal">People</th>
                <th className="p-2 font-normal">Back within 1 day</th>
                <th className="p-2 font-normal">within 7 days</th>
                <th className="p-2 font-normal">within 30 days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {g.retention.map((r) => (
                <tr key={r.week}>
                  <td className="p-2 font-mono">{r.week}</td>
                  <td className="p-2 font-mono tabular-nums">{num(r.size)}</td>
                  <td className="p-2">{cell(r.d1)}</td>
                  <td className="p-2">{cell(r.d7)}</td>
                  <td className="p-2">{cell(r.d30)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[13px] text-ink-500">A dash means the window is not over yet for everyone in that week.</p>
    </Panel>
  );
}

function Active({ g }: { g: AdminGrowth }) {
  return (
    <div className="flex flex-col gap-2">
      <Bars
        title="Active people a day, last 30 days"
        term="dau"
        points={g.active.perDay.map((d) => ({ label: d.day, value: d.active }))}
        total={num(g.active.dau)}
      />
      <p className="px-1 text-[13px] text-ink-500">
        {g.active.since
          ? `Counted since ${g.active.since}; earlier days show zero because nothing was known.`
          : 'No activity counted yet.'}
      </p>
    </div>
  );
}

function Visits({ g }: { g: AdminGrowth }) {
  const v = g.visits;
  return (
    <div className="flex flex-col gap-3">
      <Bars
        title="Visits a day, last 14 days"
        term="visits"
        points={v.perDay.map((d) => ({ label: d.day, value: d.views }))}
        total={`${num(v.views7)} / 7 d`}
      />
      {(v.byPage.length > 0 || v.bySource.length > 0) && (
        <Card className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <span className="ed-label-mono text-ink-500">Pages, 7 days</span>
            {v.byPage.map((p) => (
              <span key={p.page} className="flex justify-between text-[14px]">
                <span>{p.page}</span>
                <span className="font-mono tabular-nums text-ink-300">{num(p.views)}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <span className="ed-label-mono text-ink-500">Sources, 7 days</span>
            {v.bySource.map((p) => (
              <span key={p.src} className="flex justify-between text-[14px]">
                <span>{p.src}</span>
                <span className="font-mono tabular-nums text-ink-300">
                  {num(p.views)} · {num(p.visitors)} new
                </span>
              </span>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Referrals({ g }: { g: AdminGrowth }) {
  const r = g.referrals;
  return (
    <Panel title="Referrals (last 30 days)" term="viral">
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
        <span>
          <span className="font-mono text-[22px] font-bold tabular-nums">{num(r.referred)}</span>{' '}
          <span className="text-[14px] text-ink-300">of {num(r.joined)} joined by someone’s share link</span>
        </span>
        <span className="flex items-center gap-1 text-[14px] text-ink-300">
          Referral rate{' '}
          <span className="font-mono text-paper tabular-nums">{r.viral == null ? '—' : r.viral.toFixed(2)}</span>
          <InfoTip term="viral" />
        </span>
      </div>
      {!r.top.length ? (
        <p className="text-[14px] text-ink-300">
          No one has been brought by a share link yet. A profile or callout shared from the app carries its owner’s
          link.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {r.top.map((t) => (
            <li key={t.id} className="flex items-baseline justify-between gap-2 text-[14px]">
              <PersonLink id={t.id} handle={t.handle} name="someone" />
              <span className="font-mono text-ink-300 tabular-nums">{t.joined} joined</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const PAGES: Array<[string, string]> = [
  ['/', 'The home page'],
  ['/leaderboard', 'The leaderboard'],
  ['/signin', 'Sign in'],
  ['/welcome', 'Welcome'],
];

/** a link with a source tag on it, so everyone who arrives by it is counted under that tag */
function LinkBuilder() {
  const [path, setPath] = useState('/');
  const [tag, setTag] = useState('');
  const clean = tag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .slice(0, 40);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const url = clean ? `${origin}${path}?src=${clean}` : '';
  return (
    <Panel title="Link builder" term="source">
      <p className="text-[14px] text-ink-300">
        Make a link for one place you will post (a tweet, a video, a newsletter). Everyone who arrives by it is counted
        under its tag. Use a different tag for each place.
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-2">
          <label htmlFor="lb-page" className="ed-label-mono text-ink-300">
            Page
          </label>
          <select
            id="lb-page"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            className="h-12 w-full min-w-0 rounded-xl border border-ink-700 bg-ink-900 px-4 text-[16px] text-paper"
          >
            {PAGES.map(([p, l]) => (
              <option key={p} value={p}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <TextField
          label="Tag"
          placeholder="x-launch, youtube-ada, newsletter-oct"
          hint="Letters, digits, dot, dash and underscore."
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 basis-72 rounded-xl border border-ink-700 bg-ink-950 px-3 py-2 font-mono text-[13px] break-all">
          {url || 'Type a tag to make the link'}
        </code>
        <Button
          size="sm"
          disabled={!url}
          onClick={() => void navigator.clipboard?.writeText(url).then(() => toast.ok('Link copied'))}
        >
          <Copy className="size-4" aria-hidden /> Copy
        </Button>
      </div>
    </Panel>
  );
}
