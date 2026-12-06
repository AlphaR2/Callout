'use client';
// /predict: this person's bets on prediction markets (read from Panta for their registered wallet), the markets they made,
// and what they can claim: winnings, and the creator fees on their own markets. Claiming builds an unsigned transaction that is
// checked and signed in the wallet like any other; it takes nothing out of the wallet.
import type { MarketView } from '@earnduel/contract';
import Link from 'next/link';
import { useState } from 'react';
import { AppHeader, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { toast } from '@/components/ui/toast';
import { WalletScope } from '@/components/wallet/wallet-scope';
import { shortAddress } from '@/components/wallet/wallet-modal';
import { ApiFailure, api, data } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { rest, useMyPredictionsQuery, useMyWalletQuery, usePredictionsStatusQuery } from '@/store/api';
import { cents, dollars } from './format';
import { PantaBand } from './real-money';
import { UsdcQuestions } from './usdc-questions';
import { useTx, STAGE_TEXT } from './use-tx';
import { useWalletGate } from './use-wallet-gate';

export function Predictions() {
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader />
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-8 pb-16 sm:px-8">
        <div className="flex flex-col gap-2">
          <Eyebrow>Prediction markets</Eyebrow>
          <h1 className="font-display text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.025em]">
            Predictions
          </h1>
          <PantaBand />
        </div>
        <SignedIn next="/predict" ready>
          {() => (
            <WalletScope fallback={<Skeleton className="h-32 rounded-card" />}>
              <Body />
            </WalletScope>
          )}
        </SignedIn>
      </main>
    </div>
  );
}

function Body() {
  const status = usePredictionsStatusQuery();
  /* the USDC questions on pm-AMM (usdc-questions.tsx) stand on their own: shown whenever the server has them on */
  const wallet = useMyWalletQuery();
  const usdcGate = useWalletGate(
    wallet.data?.address ?? null,
    'Connect the wallet registered to your account to trade.',
  );
  if (status.isLoading) return <Skeleton className="h-32 rounded-card" />;
  const panta = !!status.data?.enabled;
  const usdc = (
    <>
      <UsdcQuestions
        ensure={usdcGate.ensure}
        off={panta ? null : <Notice tone="info">Prediction markets are not on yet.</Notice>}
      />
      {usdcGate.modal}
    </>
  );
  if (!panta || !status.data) return usdc;
  return (
    <>
      {usdc}
      <PantaBody allowed={status.data.allowedHere} />
    </>
  );
}

/** the markets on Panta (upcoming duels): your bets, the markets you made, and claims */
function PantaBody({ allowed }: { allowed: boolean }) {
  const q = useMyPredictionsQuery(undefined, { skip: !allowed });
  const gate = useWalletGate(q.data?.wallet ?? null, 'Connect the wallet you bet from to claim.');
  if (!allowed) return <Notice tone="info">Prediction markets are not available where you are.</Notice>;
  if (q.isLoading) return <Skeleton className="h-32 rounded-card" />;
  if (q.isError || !q.data) return <Notice tone="error">Your predictions did not load. Try again in a moment.</Notice>;
  const { wallet, positions, created } = q.data;
  return (
    <>
      {!wallet && (
        <Notice tone="info" title="No wallet registered">
          Add one in Settings, or when you make or bet on a market.{' '}
          <Link className="underline" href="/me/settings#account">
            Settings
          </Link>
        </Notice>
      )}
      <Bets positions={positions} ensure={gate.ensure} wallet={wallet} />
      <Made created={created} ensure={gate.ensure} />
      {gate.modal}
    </>
  );
}

function Bets({
  positions,
  wallet,
  ensure,
}: {
  positions: Array<{
    market: MarketView;
    side: 'yes' | 'no';
    shares: string;
    claimable: boolean;
    claimed: boolean;
  }>;
  wallet: string | null;
  ensure: () => Promise<boolean>;
}) {
  const page = usePage(positions);
  return (
    <section aria-label="Your bets" className="flex flex-col gap-3">
      <h2 className="ed-label-mono text-ink-300">Your bets{wallet ? ` · ${shortAddress(wallet)}` : ''}</h2>
      {positions.length === 0 ? (
        <p className="text-[14px] text-ink-300">You have no bets yet. Open an upcoming duel to find markets.</p>
      ) : (
        <>
          {page.items.map((p) => (
            <Row key={p.market.id + p.side} market={p.market} ensureWallet={ensure}>
              <span className="text-[14px]">
                <b className={p.side === 'yes' ? 'text-long' : 'text-short'}>{p.side.toUpperCase()}</b> · {p.shares}{' '}
                shares
              </span>
              {p.claimed ? (
                <Pill tone="neutral">Claimed</Pill>
              ) : p.claimable ? (
                <ClaimButton market={p.market} kind="winnings" ensureWallet={ensure} />
              ) : (
                <span className="text-[13px] text-ink-500">
                  {p.market.state === 'open'
                    ? `Waiting for the result · YES ${cents(p.market.yesPrice)}`
                    : 'Nothing to claim'}
                </span>
              )}
            </Row>
          ))}
          <Pager {...page.pager} label="Your bets" />
        </>
      )}
    </section>
  );
}

function Made({ created, ensure }: { created: Array<{ market: MarketView }>; ensure: () => Promise<boolean> }) {
  const page = usePage(created);
  return (
    <section aria-label="Markets you made" className="flex flex-col gap-3">
      <h2 className="ed-label-mono text-ink-300">Markets you made</h2>
      {created.length === 0 ? (
        <p className="text-[14px] text-ink-300">
          You have not made a market. You earn a share of the fees on the ones you make.
        </p>
      ) : (
        <>
          {page.items.map(({ market }) => (
            <Row key={market.id} market={market} ensureWallet={ensure}>
              <span className="text-[13px] text-ink-300">Volume {dollars(market.volumeUsd)}</span>
              <ClaimButton market={market} kind="fees" ensureWallet={ensure} />
            </Row>
          ))}
          <Pager {...page.pager} label="Markets you made" />
        </>
      )}
    </section>
  );
}

function Row({
  market,
  children,
}: {
  market: MarketView;
  ensureWallet: () => Promise<boolean>;
  children: React.ReactNode;
}) {
  return (
    <article className="flex flex-col gap-2 rounded-card border border-ink-700 bg-ink-900/70 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={market.state === 'open' ? 'signal' : 'neutral'}>
          {market.state === 'resolved'
            ? `Resolved ${market.outcome?.toUpperCase()}`
            : market.state === 'cancelled'
              ? 'Cancelled'
              : 'Open'}
        </Pill>
        <Link className="text-[13px] text-ink-500 underline" href={`/s/${market.room}`}>
          The duel
        </Link>
      </div>
      <b className="text-[15px] leading-snug">{market.question}</b>
      <div className="flex flex-wrap items-center justify-between gap-3">{children}</div>
    </article>
  );
}

function ClaimButton({
  market,
  kind,
  ensureWallet,
}: {
  market: MarketView;
  kind: 'winnings' | 'fees';
  ensureWallet: () => Promise<boolean>;
}) {
  const dispatch = useAppDispatch();
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // creator fees are claimable after the market graduates; offered once it is past its first phase
  if (kind === 'fees' && market.state === 'open' && market.phase === 'primary')
    return <span className="text-[13px] text-ink-500">Fees are claimable later</span>;

  async function claim() {
    setProblem(null);
    setBusy(true);
    try {
      if (!(await ensureWallet())) return;
      const built =
        kind === 'winnings'
          ? await data(api.claimMarket({ params: { id: market.id }, body: {} }), 200)
          : await data(api.claimFees({ params: { id: market.id }, body: {} }), 200);
      const ok = await tx.run(built.tx, async (signature) => {
        await data(api.confirmClaim({ params: { id: market.id }, body: { signature } }), 200);
      });
      if (ok) {
        dispatch(rest.util.invalidateTags(['Markets']));
        toast.ok(kind === 'winnings' ? 'Claimed' : 'Fees claimed', 'It is on its way to your wallet.');
      }
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="primary" loading={busy || tx.busy} onClick={() => void claim()}>
        {kind === 'winnings' ? 'Claim winnings' : 'Claim fees'}
      </Button>
      {tx.busy && <span className="text-[12px] text-ink-300">{STAGE_TEXT[tx.stage]}</span>}
      {(problem || tx.error) && (
        <span className="max-w-xs text-right text-[12px] text-short">{problem ?? tx.error?.message}</span>
      )}
    </div>
  );
}
