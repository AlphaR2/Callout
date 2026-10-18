'use client';
// The end of the show, for the host: what happened (the champion and every round), and the video. The server's recording
// (LiveKit Egress, the program as it aired) is ready about a minute after the show ends and downloads from here; the
// host's own copy (the take, from Go live; Record stops and restarts it) saves from here too. The host leaves with Finish.
import { useIsSpeaking, useLocalParticipant, useRemoteParticipants } from '@livekit/components-react';
import { Download, Mic, MicOff } from 'lucide-react';
import type { RemoteParticipant } from 'livekit-client';
import { useState } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { timeIn } from '@/lib/format';
import { useAppDispatch } from '@/store';
import { rest, useBroadcastQuery, useRecapQuery, useRecordingsQuery } from '@/store/api';
import { cn } from '@/lib/cn';
import { signedMoney } from '@/lib/format';
import type { Take } from './take';

const clockOf = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.max(1, m)} min`;
};

const tone = (n: number) => (n > 0 ? 'text-long' : n < 0 ? 'text-short' : 'text-ink-300');

export function WrapUp({
  open,
  room,
  token,
  take,
  onDone,
}: {
  open: boolean;
  room: Room;
  token: string;
  take: Take;
  onDone(): void;
}) {
  const arg = { roomId: room.id, token };
  const recap = useRecapQuery(arg, { skip: !open });
  const bc = useBroadcastQuery(arg, { skip: !open, pollingInterval: 3_000 });
  const recs = useRecordingsQuery(arg, { skip: !open, pollingInterval: 4_000 });
  const r = recap.data;
  const file = (recs.data ?? []).find((x) => x.url && x.endedAt != null) ?? null;
  const b = bc.data;
  /* R2 is the server's store. Without it the copy on this computer is the recording. */
  const onThisComputer = b?.state === 'failed' && /storage \(R2\)/i.test(b.error ?? '');
  /* what the server's recording is doing, in words */
  const serverVideo = file
    ? null
    : onThisComputer
      ? 'No server copy. Save the video to this computer.'
      : !b || b.state === 'off'
        ? (recs.data?.length ?? 0) > 0
          ? 'Preparing the file…'
          : b?.outputs.mp4 === false
            ? 'This show was not recorded on the server.'
            : 'No server recording was made for this show.'
        : b.state === 'failed'
          ? 'The broadcast failed, so there is no server recording.'
          : 'The program is finishing: the recording is ready about a minute after the show ends.';
  return (
    <Modal
      open={open}
      onOpenChange={() => undefined}
      title="The show is over"
      description={
        r
          ? `${r.name} · ${r.traders} trader${r.traders === 1 ? '' : 's'}${r.durationMs ? ` · ${clockOf(r.durationMs)}` : ''}`
          : 'Gathering the result…'
      }
      actions={
        <Button
          variant={take.ready && !take.saved ? 'secondary' : 'primary'}
          onClick={onDone}
          disabled={take.recording}
        >
          Finish
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {room.lobbyUntil && <LobbyBlock room={room} token={token} />}
        {r?.champion ? (
          <div className="rounded-card border border-ink-500 p-3">
            <span className="ed-label-mono text-ink-300">Champion</span>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[20px] font-semibold text-paper">{r.champion.name}</span>
              <span className={cn('font-mono text-[18px] font-bold', tone(r.champion.net))}>
                {signedMoney(r.champion.net)}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-ink-500">
              {room.play === 'canvas'
                ? 'Ranked by P&L, account value minus the start. The highest wins.'
                : 'Ranked by realised profit on closed trades. The highest wins.'}
            </p>
          </div>
        ) : (
          r && <p className="text-[14px] text-ink-300">No champion: the show ended before a final.</p>
        )}
        {r?.rounds.map((rd) => (
          <div key={rd.heat} className="flex flex-col gap-1">
            <span className="ed-label-mono text-ink-300">{rd.name}</span>
            <ol className="flex flex-col divide-y divide-ink-700 rounded-xl border border-ink-700 text-[14px]">
              {rd.rows.map((x) => (
                <li key={x.seat} className="flex items-center gap-3 px-3 py-1.5">
                  <span className="w-5 font-mono text-ink-500">{x.rank}</span>
                  <span className={cn('min-w-0 flex-1 truncate', x.through ? 'text-paper' : 'text-ink-300')}>
                    {x.name}
                    {x.openPct != null && (
                      <span className={cn('ml-2 font-mono text-[11px]', x.dq ? 'text-amber' : 'text-ink-500')}>
                        open {Math.round(x.openPct)}%
                      </span>
                    )}
                  </span>
                  <span className={cn('font-mono tabular-nums', tone(x.net))}>{signedMoney(x.net)}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}

        <div className="flex flex-col gap-2 border-t border-ink-700 pt-3">
          <span className="ed-label-mono text-ink-300">The video</span>
          <div className="flex items-center justify-between gap-3 text-[14px]">
            <span className="text-ink-300">
              The show as it aired
              {file ? ` · ${clockOf(file.durationMs || 60_000)}` : ''}
            </span>
            {file ? (
              <a
                href={file.url!}
                download
                className="inline-flex items-center gap-1.5 font-semibold text-paper underline-offset-2 hover:underline"
              >
                <Download className="size-4" aria-hidden /> Save the video
              </a>
            ) : (
              <span className="text-right text-ink-500">{serverVideo}</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 text-[14px]">
            <span className="text-ink-300">On this computer</span>
            {take.recording ? (
              <span className="text-ink-500">Finishing the copy…</span>
            ) : take.ready ? (
              <Button size="sm" variant={take.saved ? 'ghost' : 'primary'} onClick={() => take.save(room.name)}>
                <Download className="size-4" aria-hidden /> {take.saved ? 'Save again' : 'Save to this device'}
              </Button>
            ) : (
              <span className="text-ink-500">
                {take.supported ? 'No copy was recorded.' : 'This browser cannot record.'}
              </span>
            )}
          </div>
          <p className="text-[13px] text-ink-500">
            Save to this device downloads the video into your Downloads folder. Keep this window open until it has
            downloaded. Finish takes you to the result.
          </p>
        </div>
      </div>
    </Modal>
  );
}

/** The lobby after the show: everyone who played is still on the call and can talk until the host ends the show. The host sees who
 *  is there and who is speaking, can talk, and ends the show for everyone (the call closes). It closes by itself at its time. */
function LobbyBlock({ room, token }: { room: Room; token: string }) {
  const dispatch = useAppDispatch();
  const here = useRemoteParticipants();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const [busy, setBusy] = useState(false);
  async function end() {
    setBusy(true);
    try {
      await data(api.close({ params: { id: room.id }, body: { why: 'host' }, extraHeaders: bearer(token) }), 200);
      dispatch(rest.util.invalidateTags([{ type: 'HostRoom', id: room.id }]));
      toast.ok('The show is ended', 'The lobby is closed for everyone.');
    } catch (e) {
      toast.error('Could not end the show', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="The lobby"
      className="flex flex-col gap-3 rounded-card border border-long/40 bg-long/[0.05] p-4"
    >
      <div className="flex flex-col gap-1">
        <b>The lobby is open</b>
        <p className="text-[13px] text-ink-300">
          Everyone who played can stay and talk. It closes by itself at {timeIn(room.lobbyUntil!, room.tz)}, or when you
          end the show.
        </p>
      </div>
      {here.length === 0 ? (
        <p className="text-[13px] text-ink-500">Nobody is on the call right now.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {here.map((p) => (
            <Here key={p.identity} p={p} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          variant={isMicrophoneEnabled ? 'secondary' : 'ghost'}
          aria-pressed={isMicrophoneEnabled}
          onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => undefined)}
        >
          {isMicrophoneEnabled ? <Mic className="size-4" aria-hidden /> : <MicOff className="size-4" aria-hidden />}
          {isMicrophoneEnabled ? 'Mic on' : 'Talk to the lobby'}
        </Button>
        <Button size="sm" variant="danger" loading={busy} onClick={() => void end()}>
          End the show for everyone
        </Button>
      </div>
    </section>
  );
}

function Here({ p }: { p: RemoteParticipant }) {
  const speaking = useIsSpeaking(p);
  return (
    <li
      className={cn(
        'flex items-center gap-2 rounded-pill border px-3 py-1 text-[13px]',
        speaking ? 'border-long text-paper' : 'border-ink-700 text-ink-300',
      )}
    >
      <span aria-hidden className={cn('size-2 rounded-full', speaking ? 'bg-long' : 'bg-ink-500')} />
      {p.name || p.identity}
    </li>
  );
}
