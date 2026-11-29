'use client';
// What a Callout bout adds to EarnDuel's screens (28 Nov 2026): the coin stake before the bell, and the places, Edge and
// coins once it is over. A room that is not a bout shows nothing. Every number is the server's (GET /v1/bouts/:id).
import type { Room } from '@earnduel/contract';
import { Card } from '@/components/ui/misc';
import { Eyebrow } from '@/components/ui/eyebrow';
import { cn } from '@/lib/cn';
import { useBoutQuery, useMeQuery, useMyCoinsQuery } from '@/store/api';

/** a bout needs at least this many coins to be staked at all (BOUT.minCoins on the server) */
const MIN_COINS = 100;

const edgeOf = (e: number | null) => (e == null ? '—' : (e > 0 ? '+' : '') + e);
const coinsOf = (c: number | null) =>
  c == null ? '—' : (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c).toLocaleString('en-US');

const boutId = (room: Room | null) => (room?.origin?.kind === 'bout' ? (room.origin.id ?? null) : null);

/** true while a signed-in person has fewer coins than a bout's stake needs (and at least the minimum): they cannot take a
 *  seat (the server refuses it, 29 Nov 2026), so the pass says so up front and holds its button back */
export function useShortOfStake(bout: string | null | undefined, stake?: number | null): boolean {
  /* the invite carries the stake (29 Nov 2026); a bout made before that is read from the bout */
  const known = stake != null;
  const { data: b } = useBoutQuery(bout ?? '', { skip: !bout || known });
  const me = useMeQuery();
  const coins = useMyCoinsQuery(undefined, { skip: !bout || !me.data });
  const s = known ? stake : b && !b.solo ? b.stake : 0;
  if (!s || coins.data?.balance == null) return false;
  return coins.data.balance < Math.max(MIN_COINS, s);
}

/** one line: "500 coins each, held when the host rings the bell" (a solo session has no stake) */
export function StakeNote({
  room,
  bout,
  stake,
  className,
}: {
  room?: Room | null;
  /** the bout's id, when only the invite's summary of the room is at hand */
  bout?: string | null;
  /** the stake the invite or the room already carries (29 Nov 2026): no fetch needed */
  stake?: number | null;
  className?: string;
}) {
  const id = bout ?? boutId(room ?? null);
  const given = stake ?? room?.origin?.stake ?? null;
  const known = given != null;
  const { data: fetched } = useBoutQuery(id ?? '', { skip: !id || known });
  const me = useMeQuery();
  const coins = useMyCoinsQuery(undefined, { skip: !id || !me.data });
  const amount = known ? given : fetched && !fetched.solo ? fetched.stake : 0;
  if (!amount) return null;
  const b = { stake: amount };
  /* the balance is checked when the bell rings: warn now, so nobody is surprised */
  const have = coins.data?.balance;
  const short = have != null && have < Math.max(MIN_COINS, b.stake);
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <p className="text-[13px] text-ink-300">
        <b className="font-mono text-paper">{b.stake.toLocaleString('en-US')} coins</b> each, held when the host rings
        the bell. Placed on Edge; the pool pays the top three.
      </p>
      {short && (
        <p role="status" className="rounded-card border border-amber/50 bg-ink-900 p-3 text-[13px] text-amber">
          You have {have.toLocaleString('en-US')} coins and this bout needs{' '}
          {Math.max(MIN_COINS, b.stake).toLocaleString('en-US')}. You cannot take a seat until you do. Take your daily
          bonus in You, then come back to this pass.
        </p>
      )}
    </div>
  );
}

/** the places the server gave: stage reached, then Edge; each player's Edge and coins won or lost */
export function BoutPlaces({ room }: { room: Room }) {
  const id = boutId(room);
  const { data: b } = useBoutQuery(id ?? '', { skip: !id });
  if (!b || b.state !== 'done') return null;
  const rows = b.players.filter((x) => x.place != null).sort((x, y) => x.place! - y.place!);
  if (!rows.length) return null;
  return (
    <Card className="p-5" label="Bout places">
      <Eyebrow tone="muted" className="mb-3">
        Final places · stage reached, then Edge
      </Eyebrow>
      <ol className="divide-y divide-ink-700">
        {rows.map((x) => (
          <li key={x.handle} className="flex items-center gap-3 py-2.5">
            <span className="w-6 font-mono text-[14px] text-ink-500">{x.place}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">@{x.handle}</span>
            <span className="w-14 text-right font-mono tabular-nums" title="Edge">
              {edgeOf(x.edge)}
            </span>
            <span className="w-16 text-right font-mono text-ink-300 tabular-nums" title="Season points">
              {x.sp == null ? '—' : x.scored === false ? 'practice' : '+' + x.sp + ' pts'}
            </span>
            {!b.solo && (
              <span
                className={cn(
                  'w-20 text-right font-mono tabular-nums',
                  (x.coins ?? 0) > 0 ? 'text-long' : (x.coins ?? 0) < 0 ? 'text-short' : 'text-ink-300',
                )}
                title="Coins won or lost"
              >
                {coinsOf(x.coins)}
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[13px] text-ink-500">
        {b.solo
          ? 'A solo session has no stake: it scores your Edge and season points.'
          : 'Coins are the net of your stake after the burn, your Edge and the pool.'}{' '}
        Season points go to your season; a bout past your first three of the UTC day is practice and pays none.
      </p>
    </Card>
  );
}
