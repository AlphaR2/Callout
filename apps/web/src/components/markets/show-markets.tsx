'use client';
// The prediction markets on one duel: shown on its page for anyone (read-only for guests and for the people in the duel), with
// a button to make a market and to bet for signed-in people who are not in it. The wallet is a step inside those, never a
// wall. Nothing renders where markets are off or not allowed.
import type { MarketView } from '@earnduel/contract';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { WalletScope } from '@/components/wallet/wallet-scope';
import { whenText } from '@/lib/when';
import { useMeQuery, useShowMarketsQuery } from '@/store/api';
import { BetSheet } from './bet-sheet';
import { CreateMarket } from './create-market';
import { cents, dollars } from './format';
import { PantaBand, useRealMoneyAck } from './real-money';
import { useWalletGate } from './use-wallet-gate';

export function ShowMarkets({ roomId }: { roomId: string }) {
  return (
    <WalletScope fallback={<Skeleton className="h-24 rounded-card" />}>
      <Inner roomId={roomId} />
    </WalletScope>
  );
}

function Inner({ roomId }: { roomId: string }) {
  const me = useMeQuery();
  const signedIn = !!me.data;
  const q = useShowMarketsQuery(roomId, { pollingInterval: 20_000, skipPollingIfUnfocused: true });
  const m = q.data;
  const gate = useWalletGate(
    m?.wallet ?? null,
    'To make a market or bet you need a wallet registered to your account.',
  );
  const ack = useRealMoneyAck();
  const [making, setMaking] = useState(false);
  /* when buying through EarnDuel closes is compared with the time now, kept fresh */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const [bet, setBet] = useState<{ market: MarketView; side: 'yes' | 'no' } | null>(null);
  if (q.isLoading) return <Skeleton className="h-24 rounded-card" />;
  if (!m || (!m.enabled && !m.markets.length)) return null;

  return (
    <section id="markets" aria-labelledby="markets-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="markets-title" className="font-display text-[20px] font-bold tracking-tight">
          Markets on this duel
        </h2>
        <PantaBand />
      </div>

      {m.canCreate ? (
        <div className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5">
          <p className="font-semibold">Think you know how it ends?</p>
          <p className="text-[14px] text-ink-300">
            Make a market on this duel and earn a share of the fees on every bet placed on it.
          </p>
          <div className="flex flex-row-reverse">
            <Button variant="primary" onClick={() => setMaking(true)}>
              <Plus className="size-4" aria-hidden /> Make a market · earn fees
            </Button>
          </div>
        </div>
      ) : m.enabled && !signedIn ? (
        <div className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5">
          <p className="font-semibold">Make a market on this duel and earn the fees</p>
          <p className="text-[14px] text-ink-300">
            Sign in, add a Solana wallet and ask your own question about how it ends.
          </p>
          <div className="flex flex-row-reverse">
            <Button asChild variant="secondary">
              <Link href={`/signin?next=${encodeURIComponent(`/s/${roomId}`)}`}>Sign in</Link>
            </Button>
          </div>
        </div>
      ) : m.enabled && m.why ? (
        <Notice tone="info">{m.why}</Notice>
      ) : null}

      {m.markets.length === 0 ? (
        <p className="text-[14px] text-ink-300">No markets on this duel yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {m.markets.map((x) => (
            <li key={x.id}>
              <MarketCard
                market={x}
                canBet={m.canBet}
                betWhy={m.betWhy}
                signedIn={signedIn}
                now={now}
                onBet={(side) => setBet({ market: x, side })}
              />
            </li>
          ))}
        </ul>
      )}

      {making && (
        <CreateMarket
          roomId={roomId}
          markets={m}
          onClose={() => setMaking(false)}
          ensureWallet={gate.ensure}
          askAck={ack.ask}
        />
      )}
      {bet && (
        <BetSheet
          market={bet.market}
          side={bet.side}
          onClose={() => setBet(null)}
          ensureWallet={async () => (await ack.ask()) && (await gate.ensure())}
        />
      )}
      {gate.modal}
      {ack.modal}
    </section>
  );
}

/** One market: its cover, the question, the prices, and YES / NO when this viewer may buy. `show` links the duel it is
 *  about (the Predictions tab lists markets from every duel). */
export function MarketCard({
  market: x,
  canBet,
  betWhy,
  signedIn,
  now,
  onBet,
  show,
}: {
  market: MarketView;
  canBet: boolean;
  betWhy: string | null;
  signedIn: boolean;
  now: number;
  onBet: (side: 'yes' | 'no') => void;
  show?: { name: string; href: string } | undefined;
}) {
  const buying = x.state === 'open' && x.phase === 'primary' && x.buyUntil !== null && now < x.buyUntil;
  return (
    <article className="flex gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5">
      {x.image && (
        // eslint-disable-next-line @next/next/no-img-element -- the cover lives on Panta's image host
        <img
          src={x.image}
          alt=""
          width={72}
          height={72}
          className="hidden size-[72px] shrink-0 rounded-xl border border-ink-700 object-cover sm:block"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={x.state === 'open' ? 'signal' : x.state === 'pending' ? 'amber' : 'neutral'}>
            {x.state === 'open'
              ? x.phase === 'secondary'
                ? 'Trading on Panta'
                : 'Open'
              : x.state === 'resolved'
                ? `Resolved ${x.outcome?.toUpperCase()}`
                : x.state === 'cancelled'
                  ? 'Cancelled'
                  : 'Finishing'}
          </Pill>
          {x.mine && <Pill tone="neutral">Yours</Pill>}
          {x.creator && <span className="text-[13px] text-ink-500">by @{x.creator.handle}</span>}
        </div>
        <b className="text-[16px] leading-snug">{x.question}</b>
        {show && (
          <Link href={show.href} className="-mt-2 text-[13px] text-ink-300 underline-offset-2 hover:underline">
            On {show.name}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px]">
          <span>
            <span className="text-ink-500">YES </span>
            <b className="text-long tabular-nums">{cents(x.yesPrice)}</b>
          </span>
          <span>
            <span className="text-ink-500">NO </span>
            <b className="text-short tabular-nums">{cents(x.noPrice)}</b>
          </span>
          {x.volumeUsd && (
            <span className="text-ink-300">
              Volume <span className="tabular-nums">{dollars(x.volumeUsd)}</span>
            </span>
          )}
          <span className="text-ink-500">Contest starts {whenText(x.startsAt)}</span>
        </div>
        {x.state === 'open' &&
          (buying && canBet ? (
            <div className="flex flex-row-reverse flex-wrap gap-3">
              <Button variant="short" onClick={() => onBet('no')}>
                Bet NO · {cents(x.noPrice)}
              </Button>
              <Button variant="long" onClick={() => onBet('yes')}>
                Bet YES · {cents(x.yesPrice)}
              </Button>
            </div>
          ) : buying ? (
            <p className="text-[13px] text-ink-500">{signedIn ? betWhy : 'Sign in to bet.'}</p>
          ) : (
            <p className="text-[13px] text-ink-300">
              Buying through EarnDuel has closed for this market. It continues on{' '}
              <a className="underline" href="https://panta.market" target="_blank" rel="noreferrer noopener">
                panta.market
              </a>
              .
            </p>
          ))}
        {x.state === 'resolved' || x.state === 'cancelled' ? (
          <p className="text-[13px] text-ink-300">
            {signedIn ? (
              <>
                Holders claim from{' '}
                <Link className="underline" href="/predict">
                  Predictions
                </Link>
                .
              </>
            ) : (
              'Holders can claim now.'
            )}
          </p>
        ) : null}
      </div>
    </article>
  );
}
