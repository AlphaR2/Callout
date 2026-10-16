import { cn } from '@/lib/cn';

/**
 * The opening title as it goes on air: a 16:9 monitor with the round's name, the room's name and the facts of the first
 * round. Only the room's facts: with no name typed it says "Your contest", never an invented one.
 */
export function TitleCard({
  room,
  round,
  meta,
  sponsor,
  logo,
  tag = 'PVW',
  ended = false,
  className,
}: {
  room: string;
  round: string;
  meta: string;
  sponsor?: string | null;
  /** the sponsor's logo (its address), beside "Presented by" */
  logo?: string | null;
  tag?: string;
  /** the show is over: the corner says so instead of LIVE */
  ended?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-xl border border-ink-700 bg-ink-950 [container-type:inline-size]',
        className,
      )}
      role="img"
      aria-label={`On air: ${round}, ${room}. ${meta}${sponsor ? '. Presented by ' + sponsor : ''}`}
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_70%,var(--ed-ink-800),transparent)]"
      />
      {/* corner bug */}
      <div aria-hidden className="absolute top-[4cqw] right-[4cqw] flex items-center gap-[1cqw]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mark.svg" alt="" className="size-[3.6cqw]" />
        <span className="flex flex-col leading-none">
          <span className="font-display text-[2cqw] font-bold text-paper">EARNDUEL</span>
          <span
            className={cn(
              'mt-[0.4cqw] font-mono text-[1.3cqw] tracking-[0.08em]',
              ended ? 'text-ink-300' : 'text-short',
            )}
          >
            {ended ? '● ENDED' : '● LIVE'}
          </span>
        </span>
      </div>
      {/* the title plate */}
      <div
        aria-hidden
        className="absolute inset-x-[7cqw] top-[30%] flex items-center justify-between gap-[3cqw] rounded-[1.6cqw] border border-ink-700 bg-ink-900/90 px-[4cqw] py-[3.4cqw]"
      >
        <div className="flex min-w-0 flex-col gap-[1.2cqw]">
          <span className="truncate font-mono text-[1.7cqw] tracking-[0.1em] text-ink-300 uppercase">
            EarnDuel · {room}
          </span>
          <span className="truncate font-display text-[7.4cqw] leading-[0.95] font-bold tracking-[-0.03em] text-paper">
            {round}
          </span>
          <span className="truncate font-mono text-[1.6cqw] tracking-[0.08em] text-ink-300 uppercase">{meta}</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mark.svg" alt="" className="size-[13cqw] shrink-0" />
      </div>
      <div aria-hidden className="absolute inset-x-[7cqw] top-[calc(30%+20cqw)] h-[0.4cqw] rounded-full bg-volt/70" />
      {sponsor && (
        <span
          aria-hidden
          className="absolute bottom-[3.2cqw] left-1/2 flex -translate-x-1/2 items-center gap-[1.4cqw] font-mono text-[1.6cqw] tracking-[0.1em] whitespace-nowrap text-ink-300 uppercase"
        >
          Presented by {sponsor}
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-[4.4cqw] max-w-[16cqw] object-contain" />
          )}
        </span>
      )}
      <span
        aria-hidden
        className={cn(
          'absolute bottom-[3cqw] left-[3cqw] rounded-[0.6cqw] px-[1.2cqw] py-[0.4cqw] font-mono text-[1.6cqw] font-bold text-ink-950',
          ended ? 'bg-ink-500' : 'bg-ink-300',
        )}
      >
        {tag}
      </span>
    </div>
  );
}
