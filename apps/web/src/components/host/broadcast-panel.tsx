'use client';
// The broadcast: the server composes the program (LiveKit Egress renders the stage page) and sends it to the watch page
// (HLS), to an MP4 recording and to up to three streaming services (RTMP). It is a choice per battle, off unless the host
// switched it on (here before Go live, or in the room's settings), and only someone an admin let broadcast may. When on,
// it starts by itself when the host goes live (the doors open): this panel shows how it is doing, offers a retry after a
// failure, and a stop (final for the battle). Stream keys go to the server and never come back whole. Then the
// recordings, each with a download link that works for an hour. The host's own recording (Record, in the dock) is
// separate and always there.
import { Plus, Radio, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { inputClass } from '@/components/ui/field';
import { Card, Notice, Pill } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf, statusOf } from '@/lib/api';
import { SwitchRow } from '@/components/ui/switch';
import { rest, useBroadcastQuery, useMeQuery, useRecordingsQuery } from '@/store/api';
import { useAppDispatch } from '@/store';
import { cn } from '@/lib/cn';

const SERVICES = [
  { label: 'YouTube', url: 'rtmp://a.rtmp.youtube.com/live2' },
  { label: 'Twitch', url: 'rtmp://live.twitch.tv/app' },
  { label: 'Other', url: '' },
];
const STATE = {
  off: { label: 'Off air', tone: 'neutral' },
  starting: { label: 'Starting', tone: 'amber' },
  live: { label: 'Broadcasting', tone: 'short' },
  stopping: { label: 'Stopping', tone: 'amber' },
  failed: { label: 'Failed', tone: 'short' },
} as const;

export function BroadcastPanel({ room, token }: { room: Room; token: string }) {
  const dispatch = useAppDispatch();
  const arg = { roomId: room.id, token };
  /* asked every 8 s, every 2 s while it is starting or stopping */
  const cached = rest.endpoints.broadcast.useQueryState(arg);
  const q = useBroadcastQuery(arg, {
    pollingInterval: ['starting', 'stopping'].includes(cached.data?.state ?? '') ? 2_000 : 8_000,
  });
  const [setup, setSetup] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [busy, setBusy] = useState(false);
  const b = q.data;
  const st = STATE[b?.state ?? 'off'];
  const on = b && ['starting', 'live'].includes(b.state);
  const chosen = !!room.broadcast;
  /* once the doors are open a chosen broadcast should be on air: when it is not (it failed), the host may try again */
  const canStart =
    chosen && !!b && ['off', 'failed'].includes(b.state) && ['doors', 'live', 'break'].includes(room.state);

  /** before Go live the host may change their mind */
  async function switchOff() {
    setBusy(true);
    try {
      await data(
        api.updateRoom({ params: { id: room.id }, body: { broadcast: false }, extraHeaders: bearer(token) }),
        200,
      );
      dispatch(rest.util.invalidateTags([{ type: 'HostRoom', id: room.id }]));
      toast.info('Broadcast off', 'This battle will not be streamed.');
    } catch (e) {
      toast.error('Could not switch it off', messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const out = await data(
        api.broadcastStop({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }),
        202,
      );
      void dispatch(rest.util.upsertQueryData('broadcast', arg, out.broadcast));
      setStopping(false);
      toast.info('The broadcast is stopping', 'The recording is saved when it stops.');
    } catch (e) {
      toast.error('Could not stop the broadcast', messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5" label="The broadcast">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow tone="muted">The broadcast</Eyebrow>
        <Pill tone={st.tone} dot>
          {st.label}
        </Pill>
      </div>
      {q.isError && statusOf(q.error) === 501 ? (
        <p className="text-[14px] text-ink-300">Broadcasting is not set up on this server.</p>
      ) : !chosen && !on ? (
        <BroadcastOff room={room} token={token} />
      ) : (
        <>
          {b && b.state === 'off' && !canStart && room.state === 'draft' && (
            <p className="text-[14px] text-ink-300">
              {b.armed ? 'Your streaming services are saved.' : 'Nothing to set up.'} The broadcast, the watch page and
              the recording start by themselves when you go live.
            </p>
          )}
          {b && (b.state !== 'off' || b.outputs.hls || b.outputs.mp4) && (
            <ul className="flex flex-col gap-1 text-[14px] text-ink-300">
              <li>Watch page: {b.outputs.hls ? (b.hls ? 'streaming' : 'on, starting') : 'off'}</li>
              <li>Recording: {b.outputs.mp4 ? 'on' : 'off'}</li>
              {b.state === 'starting' && (
                <li className="text-[13px] text-ink-500">
                  LiveKit: {b.egress?.status ?? 'asked'} · stage page:{' '}
                  {b.stage ? `${b.stage.phase}${b.stage.note ? ` (${b.stage.note})` : ''}` : 'not heard from yet'}
                </li>
              )}
              {b.outputs.rtmp.map((r) => (
                <li key={r} className="truncate font-mono text-[13px]">
                  {r}
                </li>
              ))}
            </ul>
          )}
          {b?.state === 'failed' && b.error && (
            <Notice tone="error" title="The broadcast failed">
              {b.error}
            </Notice>
          )}
          {on ? (
            <div className="flex justify-end">
              <Button variant="danger" onClick={() => setStopping(true)}>
                <Square className="size-4" aria-hidden /> Stop the broadcast
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              {canStart && (
                <Button variant="primary" onClick={() => setSetup(true)} disabled={b?.state === 'stopping'}>
                  <Radio className="size-4" aria-hidden /> {b?.state === 'failed' ? 'Try again' : 'Start the broadcast'}
                </Button>
              )}
              {!canStart && b?.state !== 'stopping' && room.state === 'draft' && (
                <>
                  <Button variant="ghost" loading={busy} onClick={() => void switchOff()}>
                    Turn broadcast off
                  </Button>
                  <Button variant="ghost" onClick={() => setSetup(true)}>
                    <Plus className="size-4" aria-hidden /> Add a streaming service
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}
      <Recordings room={room} token={token} />
      <StartBroadcast open={setup} onOpenChange={setSetup} room={room} token={token} now={canStart} />
      <Modal
        open={stopping}
        onOpenChange={setStopping}
        title="Stop the broadcast?"
        description="The watch page and every streaming service stop showing the program, and it cannot be started again for this battle. The show itself goes on."
        actions={
          <>
            <Button variant="ghost" onClick={() => setStopping(false)}>
              Keep broadcasting
            </Button>
            <Button variant="danger" loading={busy} onClick={stop}>
              Stop
            </Button>
          </>
        }
      />
    </Card>
  );
}

/** Broadcast is off for this battle: before Go live the host may switch it on (if they may broadcast); after, it is fixed */
function BroadcastOff({ room, token }: { room: Room; token: string }) {
  const dispatch = useAppDispatch();
  const can = !!useMeQuery().data?.can.broadcast;
  const [busy, setBusy] = useState(false);
  const before = room.state === 'draft';
  async function turnOn() {
    setBusy(true);
    try {
      await data(
        api.updateRoom({ params: { id: room.id }, body: { broadcast: true }, extraHeaders: bearer(token) }),
        200,
      );
      dispatch(rest.util.invalidateTags([{ type: 'HostRoom', id: room.id }]));
      toast.ok('Broadcast on', 'It starts by itself when you go live.');
    } catch (e) {
      toast.error('Could not switch it on', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-ink-300">
        Broadcast is off for this battle, so there is no video. The watch link still works: viewers follow the standings
        and the results live. You can still record the show on this computer with Record.
      </p>
      {before &&
        (can ? (
          <SwitchRow
            checked={false}
            disabled={busy}
            onChange={(v) => v && void turnOn()}
            label="Broadcast this battle"
            hint="A live public stream and a recording kept on the server. Your players see it before they join."
          />
        ) : (
          <p className="text-[13px] text-ink-500">Broadcasting is by invitation for now.</p>
        ))}
    </div>
  );
}

function StartBroadcast({
  open,
  onOpenChange,
  room,
  token,
  now,
}: {
  open: boolean;
  onOpenChange(o: boolean): void;
  room: Room;
  token: string;
  /** start at once (the doors are open); otherwise remember the outputs for when the host goes live */
  now: boolean;
}) {
  const dispatch = useAppDispatch();
  const [hls, setHls] = useState(true);
  const [record, setRecord] = useState(true);
  const [dests, setDests] = useState<Array<{ url: string; key: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setErr(null);
    const rtmp = dests
      .filter((d) => d.url.trim() && d.key.trim())
      .map((d) => ({ url: d.url.trim(), key: d.key.trim() }));
    setBusy(true);
    try {
      const out = await data(
        api.broadcastStart({
          params: { id: room.id },
          body: { rtmp, hls, record, ...(now ? {} : { arm: true }) },
          extraHeaders: bearer(token),
        }),
        202,
      );
      void dispatch(rest.util.upsertQueryData('broadcast', { roomId: room.id, token }, out.broadcast));
      if (now) toast.ok('Going on air', 'The broadcast starts in a few seconds.');
      else toast.ok('Saved', 'They start by themselves when you go live.');
      onOpenChange(false);
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={now ? 'Start the broadcast' : 'Streaming services'}
      description={
        now
          ? 'The server broadcasts the program exactly as your preview shows it. Your own connection does not carry it.'
          : 'Where else the broadcast goes. The watch page and the recording start by themselves when you go live.'
      }
      actions={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={go}>
            {now ? 'Start the broadcast' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Check checked={hls} onChange={setHls} label="The watch page" hint="Anyone with the watch link can watch." />
        <Check checked={record} onChange={setRecord} label="A recording" hint="An MP4 you can download afterwards." />
        <div className="flex flex-col gap-2">
          <span className="ed-label-mono text-ink-300">Streaming services · up to three</span>
          {dests.map((d, i) => (
            <div key={i} className="flex flex-col gap-1.5 rounded-xl border border-ink-700 p-2">
              <div className="flex gap-1.5">
                {SERVICES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setDests((x) => x.map((y, j) => (j === i ? { ...y, url: s.url } : y)))}
                    className={cn(
                      'rounded-md border px-2 py-1 text-[12px]',
                      d.url === s.url && s.url ? 'border-paper text-paper' : 'border-ink-700 text-ink-300',
                    )}
                  >
                    {s.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Remove"
                  className="ml-auto text-ink-500 hover:text-short"
                  onClick={() => setDests((x) => x.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
              <input
                className={cn(inputClass, 'h-10 font-mono text-[13px]')}
                placeholder="rtmp://…"
                aria-label="Server address"
                value={d.url}
                onChange={(e) => setDests((x) => x.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))}
              />
              <input
                className={cn(inputClass, 'h-10 font-mono text-[13px]')}
                type="password"
                autoComplete="off"
                placeholder="Stream key"
                aria-label="Stream key"
                value={d.key}
                onChange={(e) => setDests((x) => x.map((y, j) => (j === i ? { ...y, key: e.target.value } : y)))}
              />
            </div>
          ))}
          {dests.length < 3 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDests((x) => [...x, { url: SERVICES[0]!.url, key: '' }])}
            >
              <Plus className="size-4" aria-hidden /> Add a streaming service
            </Button>
          )}
          <p className="text-[13px] text-ink-500">
            Stream keys go to the server only; they are never shown again in full.
          </p>
        </div>
        {err && (
          <p role="alert" className="text-[14px] text-short">
            {err}
          </p>
        )}
      </div>
    </Modal>
  );
}

function Check({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange(v: boolean): void;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-700 p-3 hover:border-ink-500">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 accent-[var(--ed-brand-volt)]"
      />
      <span className="flex flex-col">
        <span className="font-semibold text-paper">{label}</span>
        <span className="text-[13px] text-ink-300">{hint}</span>
      </span>
    </label>
  );
}

export function Recordings({ room, token }: { room: Room; token: string }) {
  const q = useRecordingsQuery({ roomId: room.id, token }, { pollingInterval: 30_000 });
  const list = q.data ?? [];
  if (!list.length) return null;
  const mins = (ms: number) => `${Math.max(1, Math.round(ms / 60000))} min`;
  const mb = (b: number) => `${(b / 1_048_576).toFixed(b > 10_485_760 ? 0 : 1)} MB`;
  return (
    <div className="flex flex-col gap-2 border-t border-ink-700 pt-3">
      <span className="ed-label-mono text-ink-300">Recordings</span>
      <ul className="flex flex-col gap-1.5">
        {list.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 text-[14px]">
            <span className="text-ink-300">
              {new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
                r.startedAt,
              )}{' '}
              · {mins(r.durationMs)}
              {r.size ? ` · ${mb(r.size)}` : ''}
              {r.endedAt == null ? ' · recording' : ''}
            </span>
            {r.url ? (
              <a href={r.url} className="font-semibold text-paper underline-offset-2 hover:underline" download>
                Download
              </a>
            ) : (
              <span className="text-ink-500">{r.endedAt == null ? 'In progress' : 'Not stored'}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
