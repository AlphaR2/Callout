'use client';
// Coins: the books (what moved, what is in circulation, the largest balances), the check that every wallet equals its
// ledger and all accounts hold the 10B, the daily-bonus claimers worth a look, and the ledger as CSV; and the Token tab
// (docs/COINS.md: the supply split, paid out against burned, the coin index, the holders' spread, the pools and this
// week's top-ups). Read only: no admin gives or takes coins. Admin only: none of this is shown to users.
import { useState } from 'react';
import type { AdminCoinEntry, AdminCoinToken, AdminCoins, CoinFlow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Facts, Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { useAdminCoinsQuery, useAdminPersonCoinsQuery } from '@/store/api';
import {
  Await,
  Chart,
  Empty,
  ErrorLine,
  Loading,
  PageHead,
  Panel,
  PersonLink,
  Stat,
  num,
  waiting,
  when,
} from './admin-ui';
import { go } from './admin-route';
import { ExportCsv } from './export-csv';

const FLOW: Record<CoinFlow, string> = {
  welcome: 'Welcome coins',
  daily: 'Daily bonus',
  staked: 'Staked',
  returned: 'Paid back from stakes',
  prizes: 'Prizes',
  shop: 'Spent in the shop',
  other: 'Other (net)',
};
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n));

const TABS = [
  ['books', 'Books'],
  ['token', 'Token'],
] as const;
type Tab = (typeof TABS)[number][0];

export function CoinsPage() {
  const q = useAdminCoinsQuery(undefined, { pollingInterval: 60_000 });
  const [tab, setTab] = useState<Tab>('books');
  return (
    <>
      <PageHead page="coins" />
      <div role="tablist" aria-label="Coins" className="flex gap-1 self-start rounded-full border border-ink-700 p-1">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'rounded-full px-4 py-1.5 text-[14px] transition-colors',
              tab === id ? 'bg-ink-700 font-semibold text-ink-50' : 'text-ink-300 hover:text-ink-50',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Await q={q}>
        {(d) =>
          tab === 'token' ? (
            <Token t={d.token} />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              <Moved d={d} />
              <Reconcile d={d} />
              <Predictions d={d} />
              <Top d={d} />
              <Daily d={d} />
            </div>
          )
        }
      </Await>
    </>
  );
}

function Moved({ d }: { d: AdminCoins }) {
  const rows = d.flows.filter((f) => f.flow !== 'other' || f.all || f.week || f.today);
  return (
    <Panel title="Coins moved" term="coins.circulation">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-[26px] font-bold tabular-nums">{num(d.circulation)}</span>
        <span className="text-[13px] text-ink-300">in circulation, {num(d.wallets)} wallets</span>
      </p>
      <table className="w-full text-right text-[13px]">
        <thead className="ed-label-mono text-ink-500">
          <tr>
            <th className="py-1 text-left font-normal">UTC</th>
            <th className="hidden py-1 font-normal sm:table-cell">Today</th>
            <th className="py-1 pl-2 font-normal">Week</th>
            <th className="py-1 pl-2 font-normal">All time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-700">
          {rows.map((f) => (
            <tr key={f.flow}>
              <th scope="row" className="py-1.5 text-left font-normal text-ink-300">
                {FLOW[f.flow]}
              </th>
              <td className="hidden py-1.5 font-mono tabular-nums sm:table-cell">{num(f.today)}</td>
              <td className="py-1.5 pl-2 font-mono tabular-nums">{num(f.week)}</td>
              <td className="py-1.5 pl-2 font-mono tabular-nums">{num(f.all)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-auto border-t border-ink-700 pt-3">
        <ExportCsv path="coins/ledger.csv" what="Coin ledger" />
      </div>
    </Panel>
  );
}

const LIST = 'max-h-[320px] divide-y divide-ink-700 overflow-y-auto';
const ROW = 'flex flex-wrap items-center gap-2 py-2 text-[14px]';

function Reconcile({ d }: { d: AdminCoins }) {
  const r = d.reconcile;
  const s = d.supply;
  const off = s.accounts.filter((a) => a.diff);
  return (
    <Panel
      title="Wallets against the ledger"
      term="coins.reconcile"
      actions={
        r.mismatched ? <Pill tone="short">{num(r.mismatched)} do not match</Pill> : <Pill tone="long">match</Pill>
      }
    >
      <p className="flex flex-wrap items-center gap-2 text-[14px]">
        <span className="text-ink-300">All accounts together</span>
        <span className="font-mono tabular-nums">
          {num(s.total)} of {num(s.expected)}
        </span>
        {!s.opened ? (
          <Pill tone="amber">books not opened yet</Pill>
        ) : s.ok ? (
          <Pill tone="long">balanced</Pill>
        ) : (
          <Pill tone="short">off by {signed(s.total - s.expected)}</Pill>
        )}
      </p>
      {off.length > 0 && (
        <ul className={LIST}>
          {off.map((a) => (
            <li key={a.name} className={ROW}>
              <span className="font-mono text-[13px]">{a.name}</span>
              <span className="hidden font-mono text-[12px] text-ink-500 sm:inline">
                balance {num(a.balance)} · ledger {num(a.ledger)}
              </span>
              <span className="ml-auto font-mono text-short tabular-nums">{signed(a.diff)}</span>
            </li>
          ))}
        </ul>
      )}
      {!r.rows.length ? (
        <Empty title="Every wallet equals its ledger." />
      ) : (
        <ul className={LIST}>
          {r.rows.map((x) => (
            <li key={x.id} className={ROW}>
              <PersonLink id={x.id} handle={x.handle} />
              <span className="hidden font-mono text-[12px] text-ink-500 sm:inline">
                wallet {num(x.balance)} · ledger {num(x.ledger)}
              </span>
              <span className="ml-auto font-mono text-short tabular-nums">{signed(x.diff)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Predictions({ d }: { d: AdminCoins }) {
  const p = d.predictions;
  const used = Math.max(0, p.budget - p.left);
  return (
    <Panel
      title="Coin predictions"
      term="coins.predictions"
      actions={p.warn ? <Pill tone="amber">budget 80% used</Pill> : <Pill tone="long">within budget</Pill>}
    >
      <Facts
        rows={[
          ['Open questions · coins seeded in them', `${num(p.open)} · ${num(p.seeds)}`],
          ['House result this week', signed(p.netWeek)],
          ['Weekly budget · used · left', `${num(p.budget)} · ${num(used)} · ${num(p.left)}`],
          ['Budget starts again', when(p.resetsAt)],
        ]}
      />
      <div className="h-2 overflow-hidden rounded-full bg-ink-700" aria-hidden="true">
        <div
          className={cn('h-full', p.warn ? 'bg-amber' : 'bg-long')}
          style={{ width: `${p.budget ? Math.min(100, (used / p.budget) * 100) : 0}%` }}
        />
      </div>
    </Panel>
  );
}

function Top({ d }: { d: AdminCoins }) {
  return (
    <Panel title="Largest balances">
      {!d.top.length ? (
        <Empty title="No wallets yet." />
      ) : (
        <ol className={LIST}>
          {d.top.map((x, i) => (
            <li key={x.id} className={ROW}>
              <span className="w-6 font-mono text-[12px] text-ink-500">{i + 1}</span>
              <PersonLink id={x.id} handle={x.handle} />
              <span className="ml-auto font-mono tabular-nums">{num(x.balance)}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function Daily({ d }: { d: AdminCoins }) {
  return (
    <Panel title="Daily bonus watch" term="coins.daily">
      {!d.daily.length ? (
        <Empty title="Nothing stands out." />
      ) : (
        <ul className={LIST}>
          {d.daily.map((x) => (
            <li key={x.id} className={ROW}>
              <PersonLink id={x.id} handle={x.handle} />
              {x.fullStreak && <Pill tone="signal">full streak</Pill>}
              {x.shared > 0 && <Pill tone="amber">address shared with {x.shared}</Pill>}
              <span className="ml-auto font-mono tabular-nums" title={`Last claim ${x.lastDay}`}>
                {num(x.balance)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ---------------- the Token tab (admin only) ---------------- */

const ACCOUNT: Array<[keyof AdminCoinToken['supply'], string, string]> = [
  ['treasury', 'Treasury', 'bg-signal'],
  ['rewards', 'Rewards', 'bg-long'],
  ['play', 'Play', 'bg-amber'],
  ['circulating', 'In wallets', 'bg-ink-300'],
  ['games', 'Held by games', 'bg-ink-500'],
  ['burned', 'Burned', 'bg-short'],
];
const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
const usd = (coins: number, per: number) =>
  '$' + (coins / per).toLocaleString('en-US', { maximumFractionDigits: coins / per < 100 ? 2 : 0 });

function Token({ t }: { t: AdminCoinToken }) {
  if (!t.opened)
    return (
      <Empty title="The books open with the first coin move.">
        <p className="text-[14px] text-ink-300">Then the 10,000,000,000 coins are split into the four accounts.</p>
      </Empty>
    );
  const s = t.supply;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Coin index"
          value={t.index.now.toFixed(3)}
          sub={t.index.day ? `as of ${t.index.day}` : 'starts at 1.000'}
          {...(t.index.now < 1 ? { tone: 'short' as const } : t.index.now > 1 ? { tone: 'long' as const } : {})}
        />
        <Stat
          label="In wallets"
          value={num(s.circulating)}
          sub={`book value ${usd(s.circulating, t.coinsPerDollar)}`}
        />
        <Stat label="Burned" value={num(s.burned)} sub={pct(s.burned / s.expected, 3) + ' of all coins'} />
        <Stat label="Holders" value={num(t.holders.count)} sub={`top 10 hold ${pct(t.holders.top10)}`} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Supply t={t} />
        <Pools t={t} />
        <PaidBurned t={t} />
        <Holders t={t} />
        {t.index.series.length > 1 && (
          <Chart
            className="lg:col-span-2"
            title="Coin index, daily"
            unit=""
            points={t.index.series.map((p) => ({ t: Date.parse(p.day), v: Math.round(p.index * 1000) / 1000 }))}
          />
        )}
      </div>
    </div>
  );
}

function Supply({ t }: { t: AdminCoinToken }) {
  const s = t.supply;
  return (
    <Panel
      title="Where the coins are"
      actions={
        s.total === s.expected ? (
          <Pill tone="long">10B in all</Pill>
        ) : (
          <Pill tone="short">off by {signed(s.total - s.expected)}</Pill>
        )
      }
    >
      <div className="flex h-3 overflow-hidden rounded-full bg-ink-700" role="img" aria-label="The supply by account">
        {ACCOUNT.map(([k, label, color]) => (
          <span
            key={k}
            title={label}
            className={cn('h-full', color)}
            style={{ width: `${(s[k] / s.expected) * 100}%` }}
          />
        ))}
      </div>
      <table className="w-full text-right text-[13px]">
        <tbody className="divide-y divide-ink-700">
          {ACCOUNT.map(([k, label, color]) => (
            <tr key={k}>
              <th scope="row" className="py-1.5 text-left font-normal text-ink-300">
                <span className={cn('mr-2 inline-block size-2 rounded-full', color)} aria-hidden="true" />
                {label}
              </th>
              <td className="py-1.5 font-mono tabular-nums">{num(s[k])}</td>
              <td className="hidden py-1.5 pl-2 font-mono text-ink-500 tabular-nums sm:table-cell">
                {pct(s[k] / s.expected, 2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Pools({ t }: { t: AdminCoinToken }) {
  const w = t.week;
  return (
    <Panel
      title="Pools and this week’s top-ups"
      actions={w.done ? <Pill tone="long">topped up</Pill> : <Pill tone="amber">not run yet</Pill>}
    >
      <Facts
        rows={[
          ['Week of (UTC)', w.monday],
          [
            'Rewards now · weekly need · top-up',
            `${num(w.rewards.balance)} · ${w.rewards.need == null ? '—' : num(w.rewards.need)} · ${num(w.rewards.top)}`,
          ],
          ['Play now · weekly budget · top-up', `${num(w.play.balance)} · ${num(w.play.budget)} · ${num(w.play.top)}`],
          ['Treasury on Monday', w.treasury == null ? '—' : num(w.treasury)],
        ]}
      />
      <p className="text-[13px] text-ink-500">
        Every Monday 00:00 UTC the Treasury tops Rewards up to its need (at most 0.2% of the Treasury) and Play up to
        its budget (at most 0.1%).
      </p>
    </Panel>
  );
}

function PaidBurned({ t }: { t: AdminCoinToken }) {
  const rows: Array<[string, AdminCoinToken['moved']['week']]> = [
    ['This week', t.moved.week],
    ['All time', t.moved.all],
  ];
  return (
    <Panel title="Paid out against fees and burned">
      <table className="w-full text-right text-[13px]">
        <thead className="ed-label-mono text-ink-500">
          <tr>
            <th className="py-1 text-left font-normal">UTC</th>
            <th className="py-1 pl-2 font-normal">Paid out</th>
            <th className="py-1 pl-2 font-normal">Fees kept</th>
            <th className="py-1 pl-2 font-normal">Burned</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-700">
          {rows.map(([label, m]) => (
            <tr key={label}>
              <th scope="row" className="py-1.5 text-left font-normal text-ink-300">
                {label}
              </th>
              <td className="py-1.5 pl-2 font-mono tabular-nums">{signed(m.paid)}</td>
              <td className="py-1.5 pl-2 font-mono tabular-nums">{num(m.fees)}</td>
              <td className="py-1.5 pl-2 font-mono tabular-nums">{num(m.burned)}</td>
            </tr>
          ))}
          {t.moved.by.map((m) => (
            <tr key={m.what} className="text-ink-500">
              <th scope="row" className="py-1 pl-3 text-left font-normal capitalize">
                {m.what}
              </th>
              <td className="py-1 pl-2 font-mono tabular-nums">{signed(m.paid)}</td>
              <td className="py-1 pl-2 font-mono tabular-nums">{num(m.fees)}</td>
              <td className="py-1 pl-2 font-mono tabular-nums">{num(m.burned)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[13px] text-ink-500">
        Paid out is what Rewards and Play gave, less what came back to Play. More paid out than kept and burned makes
        the index fall.
      </p>
    </Panel>
  );
}

function Holders({ t }: { t: AdminCoinToken }) {
  const h = t.holders;
  return (
    <Panel title="How the coins are spread">
      <Facts
        rows={[
          ['Wallets holding coins', num(h.count)],
          ['Share held by the top 10 · top 100', `${pct(h.top10)} · ${pct(h.top100)}`],
          ['Spread (0 even, 1 one holder)', h.gini.toFixed(2)],
          ['Moved yesterday (velocity)', t.index.velocity == null ? '—' : pct(t.index.velocity)],
          ['Not moved in 30 days', t.index.dormant == null ? '—' : num(t.index.dormant)],
        ]}
      />
    </Panel>
  );
}

/* ---------------- one person's coins (the People sheet) ---------------- */
export function PersonCoins({ id }: { id: string }) {
  const first = useAdminPersonCoinsQuery({ id });
  const [cursors, setCursors] = useState<number[]>([]);
  const w = first.data;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-ink-700 p-4">
      <h3 className="font-semibold">Coins</h3>
      {waiting(first) ? (
        <Loading rows={1} />
      ) : !w ? (
        <ErrorLine q={first} />
      ) : (
        <>
          <Facts
            rows={[
              ['Balance', num(w.balance)],
              ['Daily streak', String(w.streak)],
              ['Last daily bonus (UTC)', w.lastDay ?? 'never'],
            ]}
          />
          {!w.entries.length ? (
            <p className="text-[14px] text-ink-300">No coins have moved.</p>
          ) : (
            <ul className="divide-y divide-ink-700">
              {[undefined, ...cursors].map((c, i) => (
                <Ledger
                  key={c ?? 'first'}
                  id={id}
                  {...(c ? { before: c } : {})}
                  more={i === cursors.length ? (n) => setCursors([...cursors, n]) : null}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Ledger({ id, before, more }: { id: string; before?: number; more: null | ((n: number) => void) }) {
  const q = useAdminPersonCoinsQuery({ id, ...(before ? { before } : {}) });
  if (waiting(q))
    return (
      <li className="py-2">
        <Loading rows={1} />
      </li>
    );
  if (!q.data)
    return (
      <li className="py-2">
        <ErrorLine q={q} />
      </li>
    );
  const { entries, next } = q.data;
  return (
    <>
      {entries.map((e) => (
        <Entry key={e.id} e={e} />
      ))}
      {more && next && (
        <li className="pt-3">
          <Button size="sm" onClick={() => more(next)}>
            Load more
          </Button>
        </li>
      )}
    </>
  );
}

function Entry({ e }: { e: AdminCoinEntry }) {
  return (
    <li className="flex items-start gap-3 py-2 text-[14px]">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span>{e.label}</span>
        <span className="text-[12px] text-ink-500">
          {e.kind} · {when(e.at)}
          {e.bout && (
            <>
              {' · '}
              <button type="button" className="text-signal hover:underline" onClick={() => go('rooms', e.bout!.room)}>
                {e.bout.title}
              </button>
            </>
          )}
        </span>
      </span>
      <span className={cn('font-mono tabular-nums', e.amt > 0 ? 'text-long' : 'text-ink-300')}>{signed(e.amt)}</span>
    </li>
  );
}
