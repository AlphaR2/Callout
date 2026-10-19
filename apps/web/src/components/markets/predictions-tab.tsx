'use client';
// The Play page's Predictions tab: every market open to bets across the upcoming duels (bet right on the card), the duels
// coming up to make a market on, and the latest on the markets. Who bet is shown, never how much or which side. The person's
// own bets, claims and creator fees are on /predict.
import type { MarketActivity, MarketView, OpenMarket } from '@earnduel/contract';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DuelCarousel } from '@/components/duels/upcoming-duels';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Skeleton } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { WalletScope } from '@/components/wallet/wallet-scope';
import { relative } from '@/lib/when';
import { useMarketActivityQuery, useMeQuery, useOpenMarketsQuery } from '@/store/api';
import { BetSheet } from './bet-sheet';
import { PantaBand, useRealMoneyAck } from './real-money';
import { MarketCard } from './show-markets';
import { useWalletGate } from './use-wallet-gate';

export function PredictionsTab() {
  return (
    <WalletScope fallback={<Skeleton className="h-64 rounded-card" />}>
      <Inner />
    </WalletScope>
  );
}

function Inner() {
  const me = useMeQuery();
  const q = useOpenMarketsQuery(undefined, { pollingInterval: 20_000, skipPollingIfUnfocused: true });
  const m = q.data;
  const gate = useWalletGate(m?.wallet ?? null, 'To bet you need a wallet registered to your account.');
  const ack = useRealMoneyAck();
  const [bet, setBet] = useState<{ market: MarketView; side: 'yes' | 'no' } | null>(null);
  /* when buying closes is compared with the time now, kept fresh */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PantaBand />
        <Button asChild size="sm" variant="secondary">
          <Link href="/predict">My predictions</Link>
        </Button>
      </div>

      <section aria-label="Open markets" className="flex flex-col gap-3">
        <Eyebrow as="h2">Open markets</Eyebrow>
        {q.isLoading ? (
          <Skeleton className="h-32 rounded-card" />
        ) : !m?.enabled ? (
          <p className="text-[14px] text-ink-300">Prediction markets are not available here.</p>
        ) : m.markets.length === 0 ? (
          <p className="text-[14px] text-ink-300">
            No market is open right now. Make the first one on a duel below and earn a share of the fees.
          </p>
        ) : (
          <OpenMarkets
            markets={m.markets}
            signedIn={!!me.data}
            now={now}
            onBet={(market, side) => setBet({ market, side })}
          />
        )}
      </section>

      <section aria-label="Duels to make a market on" className="flex flex-col gap-3">
        <DuelCarousel audience="member" id="predict-duels-title" />
      </section>

      <Activity />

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
    </div>
  );
}

function OpenMarkets({
  markets,
  signedIn,
  now,
  onBet,
}: {
  markets: OpenMarket[];
  signedIn: boolean;
  now: number;
  onBet: (market: MarketView, side: 'yes' | 'no') => void;
}) {
  const page = usePage(markets);
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {page.items.map((x) => (
          <li key={x.market.id}>
            <MarketCard
              market={x.market}
              canBet={x.canBet}
              betWhy={x.betWhy}
              signedIn={signedIn}
              now={now}
              show={{ name: x.show.name, href: x.show.href }}
              onBet={(side) => onBet(x.market, side)}
            />
          </li>
        ))}
      </ul>
      <Pager {...page.pager} label="Open markets" />
    </div>
  );
}

/** the latest on the markets, newest first */
function Activity() {
  const q = useMarketActivityQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const [now, setNow] = useState(() => Date.now());
  const items = q.data ?? [];
  const page = usePage(items);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <section aria-label="Activity" className="flex flex-col gap-3">
      <Eyebrow as="h2">Activity</Eyebrow>
      {q.isLoading ? (
        <Skeleton className="h-24 rounded-card" />
      ) : items.length === 0 ? (
        <p className="text-[14px] text-ink-300">Nothing yet. New markets and bets show up here.</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-ink-800 rounded-card border border-ink-700 bg-ink-900/70">
            {page.items.map((x) => (
              <li key={`${x.kind}:${x.market.id}:${x.at}:${x.handle ?? ''}`}>
                <Link
                  href={x.market.href}
                  className="flex flex-col gap-0.5 px-4 py-3 transition-colors hover:bg-ink-800/60 sm:px-5"
                >
                  <span className="text-[14px]">
                    <Said x={x} /> <span className="text-ink-500">· {relative(x.at, now)}</span>
                  </span>
                  <span className="truncate text-[13px] text-ink-300">{x.market.question}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager {...page.pager} label="Market activity" />
        </>
      )}
    </section>
  );
}

function Said({ x }: { x: MarketActivity }) {
  if (x.kind === 'resolved')
    return (
      <b className={x.outcome === 'yes' ? 'text-long' : x.outcome === 'no' ? 'text-short' : 'text-ink-300'}>
        {x.outcome === 'cancelled' ? 'Cancelled' : `Resolved ${x.outcome?.toUpperCase() ?? ''}`}
      </b>
    );
  return (
    <>
      <b>{x.handle ? `@${x.handle}` : 'Someone'}</b> {x.kind === 'bet' ? 'made a bet' : 'made a market'}
    </>
  );
}
