'use client';
// Rooms: every room, newest activity first, with filters; open one for its passes, its broadcast and, for a super admin, the
// emergency controls. Rooms run themselves: ending one or restarting its engine are emergency controls with a typed reason.
import { useState } from 'react';
import type { AdminRoomRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/ui/field';
import { Card, Facts, Pill } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import {
  useAdminPassResendMutation,
  useAdminRoomDetailQuery,
  useAdminRoomEndMutation,
  useAdminRoomEvictMutation,
  useAdminRoomsQuery,
} from '@/store/api';
import {
  Empty,
  ErrorLine,
  Loading,
  PageHead,
  PersonLink,
  ReasonDialog,
  StatePill,
  ago,
  failed,
  useCan,
  useDebounced,
  waiting,
  when,
} from './admin-ui';
import { go } from './admin-route';
import { HideShow } from './hide-show';
import { InfoTip } from './info';

const STATES = ['draft', 'doors', 'live', 'break', 'ended', 'closed'] as const;

export function RoomsPage({ openId }: { openId: string | null }) {
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [bc, setBc] = useState<'' | 'on' | 'off'>('');
  const [hid, setHid] = useState<'' | 'yes' | 'no'>('');
  const term = useDebounced(q.trim());
  const list = useAdminRoomsQuery(
    {
      ...(term ? { q: term } : {}),
      ...(state ? { state } : {}),
      ...(bc ? { broadcast: bc } : {}),
      ...(hid ? { hidden: hid } : {}),
    },
    { pollingInterval: 15_000 },
  );
  const rows = list.data ?? [];
  const page = usePage(rows, 10, `${term}|${state}|${bc}|${hid}`);
  return (
    <>
      <PageHead page="rooms" />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input
          className={inputClass}
          placeholder="Search a room name, its id, or the host’s @handle"
          aria-label="Search rooms"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={inputClass + ' sm:w-44'}
          aria-label="State"
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">Any state</option>
          {STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          className={inputClass + ' sm:w-44'}
          aria-label="Broadcast"
          value={bc}
          onChange={(e) => setBc(e.target.value as '' | 'on' | 'off')}
        >
          <option value="">Broadcast: any</option>
          <option value="on">Broadcast on</option>
          <option value="off">Broadcast off</option>
        </select>
        <select
          className={inputClass + ' sm:w-44'}
          aria-label="Live list"
          value={hid}
          onChange={(e) => setHid(e.target.value as '' | 'yes' | 'no')}
        >
          <option value="">Live list: any</option>
          <option value="yes">Hidden from Live</option>
          <option value="no">Not hidden</option>
        </select>
      </div>
      {waiting(list) ? (
        <Loading />
      ) : list.isError || !list.data ? (
        <ErrorLine q={list} />
      ) : !rows.length ? (
        <Empty title="No rooms match.">
          {term || state || bc || hid
            ? 'Try a different search or clear the filters. This list shows the 200 rooms with the latest activity.'
            : 'No rooms have been made yet. They appear here as hosts create them.'}
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-left text-[14px]">
              <thead className="ed-label-mono text-ink-500">
                <tr>
                  <th className="p-3 font-normal">Room</th>
                  <th className="p-3 font-normal">Host</th>
                  <th className="p-3 font-normal">State</th>
                  <th className="p-3 font-normal">Format</th>
                  <th className="p-3 font-normal">
                    <span className="inline-flex items-center gap-1">
                      Seated
                      <InfoTip term="seated" />
                    </span>
                  </th>
                  <th className="p-3 font-normal">
                    <span className="inline-flex items-center gap-1">
                      Engine
                      <InfoTip term="engine" />
                    </span>
                  </th>
                  <th className="p-3 font-normal">Broadcast</th>
                  <th className="p-3 font-normal">
                    <span className="inline-flex items-center gap-1">
                      Live list
                      <InfoTip term="hidden" />
                    </span>
                  </th>
                  <th className="p-3 font-normal">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {page.items.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer transition-colors hover:bg-ink-800/50"
                    onClick={() => go('rooms', r.id)}
                  >
                    <td className="p-3">
                      <button type="button" className="text-left" onClick={() => go('rooms', r.id)}>
                        <span className="font-semibold">{r.name}</span>
                        <span className="block font-mono text-[12px] text-ink-500">{r.id}</span>
                      </button>
                    </td>
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <PersonLink id={r.hostId.startsWith('ed_') ? r.hostId : null} handle={r.host} name="guest host" />
                    </td>
                    <td className="p-3">
                      <StatePill state={r.state} />
                    </td>
                    <td className="p-3 text-ink-300">
                      {r.bout ? 'bout' : r.play} · {r.size}
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      {r.seated}/{r.size}
                    </td>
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
                    <td className="p-3">
                      <HideShow
                        room={r.id}
                        name={r.name}
                        hidden={!!r.hidden}
                        over={r.state === 'ended' || r.state === 'closed'}
                      />
                    </td>
                    <td className="p-3 text-ink-300">{ago(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pager {...page.pager} label="Rooms" />
        </div>
      )}
      <RoomSheet id={openId} rooms={rows} />
    </>
  );
}

function RoomSheet({ id, rooms }: { id: string | null; rooms: AdminRoomRow[] }) {
  const room = id ? rooms.find((r) => r.id === id) : undefined;
  const can = useCan();
  const detail = useAdminRoomDetailQuery(id ?? '', { skip: !id });
  const [resend, resending] = useAdminPassResendMutation();
  const [end, ending] = useAdminRoomEndMutation();
  const [evict, evicting] = useAdminRoomEvictMutation();
  const [ask, setAsk] = useState<'end' | 'evict' | null>(null);
  const over = room?.state === 'ended' || room?.state === 'closed';
  return (
    <Sheet
      open={!!id}
      onOpenChange={(o) => !o && go('rooms')}
      wide
      kicker="Room"
      title={room?.name ?? id ?? ''}
      description={id ?? undefined}
    >
      {!id ? null : (
        <div className="flex flex-col gap-6">
          {room ? (
            <Facts
              rows={[
                ['State', <StatePill key="s" state={room.state} />],
                [
                  'Host',
                  <PersonLink
                    key="h"
                    id={room.hostId.startsWith('ed_') ? room.hostId : null}
                    handle={room.host}
                    name="guest host"
                  />,
                ],
                ['Format', `${room.bout ? 'bout · ' : ''}${room.play} · ${room.size} seats`],
                ['Seated', `${room.seated} of ${room.size} · ${room.passes} passes`],
                ['Engine', room.running ? 'running' : 'idle'],
                ['Created', when(room.createdAt)],
                ['Last activity', ago(room.updatedAt)],
              ]}
            />
          ) : (
            <p className="text-[14px] text-ink-300">
              This room is not in the latest 200, so only its passes and broadcast are shown.
            </p>
          )}
          {room?.watch && (
            <a
              className="text-[14px] text-signal underline-offset-2 hover:underline"
              href={room.watch}
              target="_blank"
              rel="noreferrer"
            >
              Open the watch page
            </a>
          )}

          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-1 font-semibold">
              Broadcast
              <InfoTip term="access" />
            </h3>
            {!detail.data ? (
              <p className="text-[13px] text-ink-500">{detail.error ? failed(detail) : 'Loading…'}</p>
            ) : detail.data.broadcast ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatePill state={detail.data.broadcast.state} kind="broadcast" />
                {detail.data.broadcast.error && (
                  <span className="text-[13px] text-short">{detail.data.broadcast.error}</span>
                )}
              </div>
            ) : (
              <p className="text-[14px] text-ink-300">
                {room?.broadcast ? 'Switched on; it has not started.' : 'Not broadcast: the host did not switch it on.'}
              </p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-1 font-semibold">
              Passes
              <InfoTip term="pass" />
            </h3>
            {!detail.data ? null : !detail.data.passes.length ? (
              <Empty title="No passes yet.">The host has not invited anyone to this room.</Empty>
            ) : (
              <ul className="divide-y divide-ink-700 rounded-xl border border-ink-700">
                {detail.data.passes.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[13px]">
                    <span className="font-semibold">{p.name}</span>
                    <Pill>{p.status}</Pill>
                    {p.seat && <span className="font-mono text-ink-300">{p.seat}</span>}
                    <span className="font-mono text-ink-500">{p.contact ?? 'no email'}</span>
                    {p.mail && (
                      <Pill
                        tone={
                          p.mail === 'sent' || p.mail === 'outbox' ? 'long' : p.mail === 'failed' ? 'short' : 'neutral'
                        }
                      >
                        {p.mail}
                      </Pill>
                    )}
                    {p.mailWhy && <span className="text-ink-500">{p.mailWhy}</span>}
                    {p.contact && can.act && (
                      <Button
                        size="sm"
                        className="ml-auto"
                        loading={resending.isLoading}
                        onClick={() =>
                          void resend({ roomId: id, passId: p.id })
                            .unwrap()
                            .then(() => toast.ok('Pass email queued'))
                            .catch((e) => toast.error('Could not queue it', messageOf(e)))
                        }
                      >
                        Resend email
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {can.emergency && room && !over && (
            <section className="flex flex-col gap-3 rounded-xl border border-short/40 bg-short/[0.05] p-4">
              <h3 className="flex items-center gap-1 font-semibold text-short">
                Emergency controls
                <InfoTip term="emergency" />
              </h3>
              <p className="text-[13px] text-ink-300">
                Rooms run themselves. Use these only when you must: each asks for a reason and is recorded with your
                name.
              </p>
              <div className="flex flex-wrap gap-2">
                {room.running && (
                  <Button size="sm" variant="danger" onClick={() => setAsk('evict')}>
                    Evict engine
                  </Button>
                )}
                <Button size="sm" variant="danger" onClick={() => setAsk('end')}>
                  End room
                </Button>
              </div>
            </section>
          )}
        </div>
      )}
      <ReasonDialog
        open={ask === 'end'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="End this room?"
        description="This ends the show and sends everyone out. It cannot be undone."
        confirmLabel="End the room"
        busy={ending.isLoading}
        onConfirm={(why) =>
          void end({ roomId: id!, why })
            .unwrap()
            .then(() => {
              setAsk(null);
              toast.ok('Room ended');
            })
            .catch((e) => toast.error('Could not end it', messageOf(e)))
        }
      />
      <ReasonDialog
        open={ask === 'evict'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Restart this room’s engine?"
        description="The engine stops and restarts from its saved state when someone connects. Connections drop and come back."
        confirmLabel="Restart the engine"
        busy={evicting.isLoading}
        onConfirm={(why) =>
          void evict({ roomId: id!, why })
            .unwrap()
            .then((o) => {
              setAsk(null);
              toast.ok(o.evicted ? 'Engine stopped; it restarts when someone connects' : 'No engine was running');
            })
            .catch((e) => toast.error('Could not evict', messageOf(e)))
        }
      />
    </Sheet>
  );
}
