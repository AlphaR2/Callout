'use client';
// Coins: the books (what moved, what is in circulation, the largest balances), the check that every wallet equals its
// ledger, the daily-bonus claimers worth a look, and the ledger as CSV. Read only: no admin gives or takes coins.
import { useState } from 'react';
import type { AdminCoinEntry, AdminCoins, CoinFlow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Facts, Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { useAdminCoinsQuery, useAdminPersonCoinsQuery } from '@/store/api';
import { Await, Empty, ErrorLine, Loading, PageHead, Panel, PersonLink, num, waiting, when } from './admin-ui';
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

export function CoinsPage() {
  const q = useAdminCoinsQuery(undefined, { pollingInterval: 60_000 });
  return (
    <>
      <PageHead page="coins" />
      <Await q={q}>
        {(d) => (
          <div className="grid gap-3 lg:grid-cols-2">
            <Moved d={d} />
            <Reconcile d={d} />
            <Top d={d} />
            <Daily d={d} />
          </div>
        )}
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
  return (
    <Panel
      title="Wallets against the ledger"
      term="coins.reconcile"
      actions={
        r.mismatched ? <Pill tone="short">{num(r.mismatched)} do not match</Pill> : <Pill tone="long">match</Pill>
      }
    >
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
