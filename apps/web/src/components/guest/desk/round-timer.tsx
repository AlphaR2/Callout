'use client';
// What happens at the two ends of a round for the player: a big count over the desk for the last ten seconds that says
// plainly what the bell does to open trades (the clock itself is the panel's seven-segment one, which turns amber in the
// last minute and red in the last ten), and, when the round is over, a card with where the player finished and whether
// they go on. Every number is the server's: the round's times and the result come from the room.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AccountState, ClockState, Room } from '@earnduel/contract';
import { Confetti, cheer } from '@/components/show/celebration';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/sheet';
import { cn } from '@/lib/cn';
import { signedMoney } from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useServerNow } from './panel-bits';

/** The last ten seconds: a count over the desk that does not block it (the trader may still close). It says what the
 *  bell does, and that it does it for everyone. */
export function ClosingCountdown({
  clock,
  offset,
  account,
}: {
  clock: ClockState | null;
  offset: number;
  account: AccountState | null;
}) {
  const now = useServerNow(offset, 200);
  if (clock?.segment.kind !== 'round' || clock.paused || clock.endsAt == null) return null;
  const left = clock.endsAt - now;
  if (left <= 0 || left > 10_000) return null;
  const n = Math.ceil(left / 1000);
  const open = account?.trades.length ?? 0;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-24 z-[var(--ed-z-modal)] grid place-items-center px-4"
    >
      <div className="ed-pop flex flex-col items-center gap-1 rounded-card border border-short/60 bg-ink-950/90 px-8 py-5 shadow-2xl backdrop-blur">
        <span key={n} className="ed-pop font-mono text-[72px] leading-none font-bold text-short tabular-nums">
          {n}
        </span>
        <span className="ed-label-mono text-ink-300">
          {open
            ? `The bell closes your ${open} open trade${open === 1 ? '' : 's'} at the market`
            : 'The bell is about to ring'}
        </span>
      </div>
    </div>
  );
}

/** Where this seat finished in the heat it played, from the room's own result (never worked out here). */
export function useSeatResult(room: Room | null, seat: string | null) {
  return useMemo(() => {
    if (!room || !seat) return null;
    const heat = room.heats.findLast((h) => h.seats.includes(seat) && h.state === 'done');
    const round = heat?.rounds.find((r) => r.state === 'done' && r.result);
    const row = round?.result?.find((r) => r.seat === seat);
    if (!heat || !round || !row) return null;
    const final = heat.stage === 'final';
    const champion = final && row.rank === 1 && !row.out && room.state === 'ended';
    return {
      key: heat.id,
      heat: heat.name,
      rank: row.rank,
      of: round.result!.length,
      net: row.net ?? 0,
      edge: row.edgeOk !== undefined ? (row.edgeOk ? (row.edge ?? null) : null) : undefined,
      through: !row.out,
      final,
      champion,
      ended: ['ended', 'closed'].includes(room.state),
    };
  }, [room, seat]);
}

/** The card at the end of a round: finished where, how much, and what happens next. Shown once per heat. */
export function ResultModal({
  room,
  seat,
  account,
}: {
  room: Room | null;
  seat: string | null;
  account: AccountState | null;
}) {
  const r = useSeatResult(room, seat);
  const [seen, setSeen] = useState<string | null>(null);
  /* the reveal: after the final the crowd (the fanfare and a cheer for the champion, a boo for the rest of the field);
     after an earlier round a bright tick for going through and a dark one for going out (V7 S12, S11) */
  const sounded = useRef<string | null>(null);
  useEffect(() => {
    /* the final's crowd waits for the room to end, which is when the server names the champion */
    if (!r || sounded.current === r.key || (r.final && !r.ended)) return;
    sounded.current = r.key;
    if (r.final && r.ended) cheer('player', { champion: r.champion, field: r.of, booed: !r.champion });
    else playSound('player', r.through ? 'S11t' : 'S11o');
  }, [r]);
  if (!r) return null;
  const why = account?.locked ? account.lockWhy : null;
  const title = r.champion
    ? 'You won the show'
    : r.final
      ? r.through
        ? 'You finished first'
        : 'You did not win'
      : r.through
        ? 'You’re through'
        : 'You’re out';
  const body = r.champion
    ? 'Champion. You finished first in the final' + (room?.play === 'paper' ? ' on Edge.' : ', on realised profit.')
    : r.final
      ? r.through
        ? 'The final is over.'
        : `You finished ${ordinal(r.rank)} of ${r.of} in the final.`
      : r.through
        ? `You finished ${ordinal(r.rank)} of ${r.of} in ${r.heat} and go on to the next round.`
        : `You finished ${ordinal(r.rank)} of ${r.of} in ${r.heat}. Only the top places go on.`;
  return (
    <>
      <Confetti play={r.champion && seen !== r.key ? r.key : null} />
      <Modal
        open={seen !== r.key}
        onOpenChange={(o) => !o && setSeen(r.key)}
        title={title}
        description={body}
        actions={
          <Button variant="primary" onClick={() => setSeen(r.key)}>
            Close
          </Button>
        }
      >
        <dl className="grid grid-cols-3 gap-3 rounded-xl bg-ink-950 p-3 text-center">
          <div>
            <dt className="ed-label-mono text-ink-500">Place</dt>
            <dd className="font-mono text-[24px] font-bold">
              #{r.rank}
              <span className="text-[13px] font-normal text-ink-500"> / {r.of}</span>
            </dd>
          </div>
          {r.edge !== undefined && (
            <div>
              <dt className="ed-label-mono text-ink-500">Edge</dt>
              <dd className="font-mono text-[24px] font-bold tabular-nums">
                {r.edge == null ? '—' : (r.edge > 0 ? '+' : '') + r.edge}
              </dd>
            </div>
          )}
          <div>
            <dt className="ed-label-mono text-ink-500">Realised profit</dt>
            <dd
              className={cn(
                'font-mono text-[24px] font-bold tabular-nums',
                r.net > 0.004 ? 'text-long' : r.net < -0.004 ? 'text-short' : 'text-paper',
              )}
            >
              {signedMoney(r.net)}
            </dd>
          </div>
          <div>
            <dt className="ed-label-mono text-ink-500">Result</dt>
            <dd className={cn('font-mono text-[20px] font-bold', r.through ? 'text-long' : 'text-short')}>
              {r.champion ? 'Champion' : r.through ? (r.final ? '1st' : 'Through') : 'Out'}
            </dd>
          </div>
        </dl>
        {why && <p className="text-[14px] text-amber">{why}</p>}
        {account && account.stats.closed > 0 && (
          <p className="text-[13px] text-ink-300">
            {account.stats.closed} trade{account.stats.closed === 1 ? '' : 's'} closed · {account.stats.wins} won ·{' '}
            {account.stats.losses} lost
          </p>
        )}
      </Modal>
    </>
  );
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'],
    v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]!);
};
