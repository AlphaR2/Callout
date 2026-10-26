'use client';
// Broadcasts: what is on air, what failed, who used how many recorder minutes this month against their limit, and who may
// broadcast at all. Broadcasting costs money for every minute, so it is off by default and by invitation. Stopping a live
// broadcast is an emergency control (super admins, a typed reason): the battle itself carries on.
import { useState } from 'react';
import type { AdminBroadcastRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminBroadcastStopMutation, useAdminBroadcastsQuery, useAdminGrantsQuery } from '@/store/api';
import {
  Await,
  Empty,
  Meter,
  PageHead,
  Panel,
  PersonLink,
  ReasonDialog,
  StatePill,
  Stat,
  useCan,
  when,
  num,
} from './admin-ui';
import { go } from './admin-route';
import { InfoTip } from './info';

export function BroadcastsPage() {
  const can = useCan();
  const q = useAdminBroadcastsQuery(undefined, { pollingInterval: 15_000 });
  const [stop, stopping] = useAdminBroadcastStopMutation();
  const [target, setTarget] = useState<AdminBroadcastRow | null>(null);
  return (
    <>
      <PageHead page="broadcasts" />
      <Await q={q}>
        {(b) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="On air now"
                value={num(b.live.length)}
                {...(b.live.length ? { tone: 'long' as const } : {})}
              />
              <Stat
                label={`Minutes in ${b.month.label}`}
                term="usage"
                value={num(b.month.minutes)}
                sub={`${num(b.month.broadcasts)} show${b.month.broadcasts === 1 ? '' : 's'}`}
              />
              <Stat
                label="Failed"
                value={num(b.failed.length)}
                {...(b.failed.length ? { tone: 'short' as const } : {})}
                sub={b.failed.length ? 'see below' : 'none'}
              />
              <Stat
                label="Default monthly limit"
                term="limit"
                value={b.limitDefault ? `${num(b.limitDefault)} min` : 'none'}
                sub="set per person on their sheet"
              />
            </div>

            <Panel title="On air now" term="bc.live">
              {!b.live.length ? (
                <Empty title="Nothing is on air.">
                  A broadcast starts when a host with access goes live with “Broadcast this battle” switched on.
                </Empty>
              ) : (
                <ul className="divide-y divide-ink-700">
                  {b.live.map((l) => (
                    <li key={l.room} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
                      <StatePill state={l.state} kind="broadcast" />
                      <button
                        type="button"
                        className="font-semibold hover:text-signal"
                        onClick={() => go('rooms', l.room)}
                      >
                        {l.name}
                      </button>
                      <span className="text-ink-300">{l.host ? '@' + l.host : ''}</span>
                      <span className="font-mono text-[13px] text-ink-500">{l.minutes} min</span>
                      {can.emergency && (
                        <Button size="sm" variant="danger" className="ml-auto" onClick={() => setTarget(l)}>
                          Stop broadcast
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {b.failed.length > 0 && (
              <Panel title="Failed" term="bc.failed">
                <ul className="divide-y divide-ink-700">
                  {b.failed.map((f) => (
                    <li key={f.room} className="flex flex-col gap-1 py-2.5 text-[14px]">
                      <div className="flex flex-wrap items-center gap-3">
                        <StatePill state="failed" kind="broadcast" />
                        <button
                          type="button"
                          className="font-semibold hover:text-signal"
                          onClick={() => go('rooms', f.room)}
                        >
                          {f.name}
                        </button>
                        <span className="text-ink-300">{f.host ? '@' + f.host : ''}</span>
                      </div>
                      {f.error && <span className="text-[13px] text-short">{f.error}</span>}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel title={`This month by host (${b.month.label})`} term="limit">
              {!b.byHost.length ? (
                <Empty title="No broadcast minutes yet this month.">
                  Each host who broadcasts appears here with their minutes against their limit.
                </Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-[14px]">
                    <thead className="ed-label-mono text-ink-500">
                      <tr>
                        <th className="p-2 font-normal">Host</th>
                        <th className="p-2 font-normal">Minutes</th>
                        <th className="p-2 font-normal">Shows</th>
                        <th className="p-2 font-normal">Against their limit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-700">
                      {b.byHost.map((h) => (
                        <tr key={h.userId}>
                          <td className="p-2">
                            <PersonLink id={h.userId} handle={h.handle} name={h.displayName} />
                          </td>
                          <td className="p-2 font-mono tabular-nums">{num(h.minutes)}</td>
                          <td className="p-2 font-mono tabular-nums">{h.shows}</td>
                          <td className="p-2">
                            <Meter value={h.minutes} max={h.limit} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </>
        )}
      </Await>

      <WhoCanBroadcast />

      <ReasonDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="Stop this broadcast?"
        description={
          <>
            {target?.name}: the broadcast stops and cannot be started again for this battle. The battle itself carries
            on.
          </>
        }
        confirmLabel="Stop the broadcast"
        busy={stopping.isLoading}
        onConfirm={(why) =>
          void stop({ roomId: target!.room, why })
            .unwrap()
            .then(() => {
              setTarget(null);
              toast.ok('The broadcast is stopping');
            })
            .catch((e) => toast.error('Could not stop it', messageOf(e)))
        }
      />
    </>
  );
}

/** everyone who may broadcast: who allowed it, when and why */
function WhoCanBroadcast() {
  const q = useAdminGrantsQuery('broadcast');
  return (
    <Panel title="Who can broadcast" term="access">
      <Await q={q} rows={1}>
        {(rows) =>
          !rows.length ? (
            <Empty title="No one yet.">
              Open a person in People and give them broadcast access. Everyone else’s battles are not broadcast (they
              can still record on their own computer).
            </Empty>
          ) : (
            <Card className="divide-y divide-ink-700 border-0">
              {rows.map((g) => (
                <div key={g.person.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
                  <PersonLink id={g.person.id} handle={g.person.handle} name={g.person.displayName} />
                  <span className="text-ink-500">
                    allowed by {g.by}, {when(g.at)}
                    {g.note ? `: ${g.note}` : ''}
                  </span>
                </div>
              ))}
            </Card>
          )
        }
      </Await>
      <p className="flex items-center gap-1 text-[13px] text-ink-500">
        A host also switches broadcasting on per battle. <InfoTip term="limit" />
      </p>
    </Panel>
  );
}
