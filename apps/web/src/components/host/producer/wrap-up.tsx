'use client';
// The end of the show, for the host: what happened (the champion and every round), and the video. The server's recording
// (LiveKit Egress, the program as it aired) is ready about a minute after the show ends and downloads from here; the
// host's own copy (the take, one file from Go live to the end) saves from here too, only when the host asks: nothing
// downloads by itself. The host leaves with Finish, which asks first when the copy was never saved.
import { Download } from 'lucide-react';
import { useState } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/sheet';
import { useBroadcastQuery, useRecapQuery, useRecordingsQuery } from '@/store/api';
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
  /* Finish with a copy never saved: the first press says so, the second leaves without it */
  const [sure, setSure] = useState(false);
  const unsaved = take.ready && !take.saved;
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
          variant={unsaved ? (sure ? 'danger' : 'secondary') : 'primary'}
          onClick={() => (unsaved && !sure ? setSure(true) : onDone())}
          disabled={take.recording}
        >
          {unsaved && sure ? 'Leave without saving' : 'Finish'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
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
          {unsaved && sure ? (
            <p className="text-[13px] text-amber" role="alert">
              Your copy is not saved. It is gone once you leave: save it first, or leave without it.
            </p>
          ) : (
            <p className="text-[13px] text-ink-500">
              Nothing downloads by itself. Save to this device puts the video in your Downloads folder; keep this window
              open until it has downloaded. Finish takes you to the result.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
