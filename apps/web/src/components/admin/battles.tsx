'use client';
// Battles: scored results, one per real person per finished room. An admin can void one (take it out of the scoring: ratings,
// points and badges are rebuilt without it) or put it back. Every change asks why and lands in the audit list.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Card, Pill } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminResultVoidMutation, useAdminResultsQuery } from '@/store/api';
import { Empty, ErrorLine, Loading, PageHead, PersonLink, useCan, waiting, when } from './admin-ui';
import { go } from './admin-route';
import { InfoTip } from './info';

export function BattlesPage() {
  const can = useCan();
  const [room, setRoom] = useState('');
  const [why, setWhy] = useState('');
  const q = useAdminResultsQuery(room.trim() ? { room: room.trim() } : {});
  const [change, { isLoading }] = useAdminResultVoidMutation();
  const rows = q.data ?? [];
  const page = usePage(rows, 10, room.trim());
  const act = (r: { room: string; user: string; voided: boolean }) => {
    if (why.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void change({ room: r.room, user: r.user, why: why.trim(), void: !r.voided })
      .unwrap()
      .then(() => toast.ok(r.voided ? 'Put back in the scoring' : 'Taken out of the scoring'))
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <>
      <PageHead page="battles" />
      <div className={can.act ? 'grid gap-3 sm:grid-cols-2' : ''}>
        <TextField
          label="Room id"
          aside="empty: the latest results"
          placeholder="rm_…"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        />
        {can.act && (
          <TextField
            label="Why (for the audit list)"
            hint="Needed to void or put back a result."
            value={why}
            maxLength={200}
            onChange={(e) => setWhy(e.target.value)}
          />
        )}
      </div>
      {waiting(q) ? (
        <Loading rows={2} />
      ) : q.isError || !q.data ? (
        <ErrorLine q={q} />
      ) : !rows.length ? (
        <Empty title={room.trim() ? 'No scored results in that room.' : 'No results scored yet.'}>
          A result is written when a room finishes and a real person with an account was in it.
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[14px]">
              <thead className="ed-label-mono text-ink-500">
                <tr>
                  <th className="p-3 font-normal">Room</th>
                  <th className="p-3 font-normal">Person</th>
                  <th className="p-3 font-normal">
                    <span className="inline-flex items-center gap-1">
                      Finish
                      <InfoTip term="finish" />
                    </span>
                  </th>
                  <th className="p-3 font-normal">
                    <span className="inline-flex items-center gap-1">
                      Counts?
                      <InfoTip term="void" />
                    </span>
                  </th>
                  {can.act && <th className="p-3 font-normal" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {page.items.map((r) => (
                  <tr key={r.room + r.user}>
                    <td className="p-3">
                      <button type="button" className="text-left" onClick={() => go('rooms', r.room)}>
                        <span className="font-semibold">{r.roomName}</span>
                        <span className="block font-mono text-[12px] text-ink-500">
                          {r.room} · {when(r.at)}
                        </span>
                      </button>
                    </td>
                    <td className="p-3">
                      <PersonLink id={r.user} handle={r.handle} name="no handle" />
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      {r.finish}/{r.players}
                    </td>
                    <td className="p-3">
                      {r.voided ? (
                        <Pill tone="short">voided{r.voidWhy ? `: ${r.voidWhy}` : ''}</Pill>
                      ) : (
                        <Pill tone="long">counts</Pill>
                      )}
                    </td>
                    {can.act && (
                      <td className="p-3">
                        <Button
                          size="sm"
                          variant={r.voided ? 'secondary' : 'danger'}
                          loading={isLoading}
                          onClick={() => act(r)}
                        >
                          {r.voided ? 'Put back' : 'Void'}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pager {...page.pager} label="Results" />
        </div>
      )}
    </>
  );
}
