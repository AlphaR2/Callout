'use client';
// Shared addresses (on Moderation): accounts that made bouts from one address, the groups that stake together first. A flag
// to look at, not proof; only a short tag of the address is ever shown.
import { useAdminDuplicatesQuery } from '@/store/api';
import { Await, Empty, Panel, PersonLink, num } from './admin-ui';
import { InfoTip } from './info';

export function Duplicates() {
  const q = useAdminDuplicatesQuery();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-1 font-semibold">
        Shared addresses
        <InfoTip term="duplicates" />
      </h2>
      <Await q={q} rows={2}>
        {(d) =>
          !d.groups.length ? (
            <Empty title="No two accounts share an address." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {d.groups.map((g) => (
                <Panel
                  key={g.address}
                  title={<span className="font-mono">{g.address}</span>}
                  actions={
                    <span className="text-[12px] text-ink-500">
                      {g.together} bouts together · {num(g.staked)} staked
                    </span>
                  }
                >
                  <ul className="divide-y divide-ink-700">
                    {g.people.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-2 text-[14px]">
                        <PersonLink id={p.id} handle={p.handle} />
                        <span className="ml-auto hidden text-[12px] text-ink-500 sm:inline">
                          {p.bouts} bouts, {p.together} together
                        </span>
                        <span className="ml-auto font-mono tabular-nums sm:ml-0">{num(p.staked)}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ))}
            </div>
          )
        }
      </Await>
      {q.data && q.data.total > q.data.groups.length && (
        <p className="text-[12px] text-ink-500">
          The first {q.data.groups.length} of {num(q.data.total)}.
        </p>
      )}
    </section>
  );
}
