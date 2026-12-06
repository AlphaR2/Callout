'use client';
// Buy YES or NO shares on a market. Panta's quote comes first (shares, fee, what leaves the wallet), then the transaction is
// checked, signed in the wallet, sent and confirmed. A buy is held until the market resolves: selling on Panta's secondary book (after graduation) is not built here.
import type { MarketView } from '@earnduel/contract';
import { PREDICT } from '@earnduel/contract';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { rest } from '@/store/api';
import { cents, dollars } from './format';
import { STAGE_TEXT, useTx } from './use-tx';

type Quote = Awaited<ReturnType<typeof quote>>;
const quote = (id: string, side: 'yes' | 'no', amountUsd: number) =>
  data(api.orderMarket({ params: { id }, body: { side, amountUsd } }), 201);

export function BetSheet({
  market,
  side: first,
  onClose,
  ensureWallet,
}: {
  market: MarketView;
  side: 'yes' | 'no';
  onClose: () => void;
  ensureWallet: () => Promise<boolean>;
}) {
  const dispatch = useAppDispatch();
  const tx = useTx();
  const [side, setSide] = useState(first);
  const [amount, setAmount] = useState(5);
  const [q, setQ] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const price = side === 'yes' ? market.yesPrice : market.noPrice;
  const valid = amount >= PREDICT.minBetUsd && amount <= PREDICT.maxBetUsd;

  async function getQuote() {
    setProblem(null);
    setBusy(true);
    try {
      if (!(await ensureWallet())) return;
      setQ(await quote(market.id, side, amount));
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function buy() {
    if (!q) return;
    const ok = await tx.run(q.tx, async (signature) => {
      await data(api.confirmOrder({ params: { id: q.order }, body: { signature } }), 200);
    });
    if (ok) {
      dispatch(rest.util.invalidateTags(['Markets']));
      toast.ok('Bought', `${q.shares} ${side.toUpperCase()} shares. You can claim after the market resolves.`);
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && !tx.busy && onClose()}
      title={`Bet on: ${market.title}`}
      kicker="Real USDC"
      description={market.question}
      footer={
        tx.stage === 'done' ? (
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        ) : q ? (
          <div className="flex flex-row-reverse flex-wrap gap-3">
            <Button variant="primary" loading={tx.busy} onClick={() => void buy()}>
              Sign and buy · {dollars(q.totalUsd)}
            </Button>
            <Button variant="secondary" disabled={tx.busy} onClick={() => (setQ(null), tx.reset())}>
              Change
            </Button>
          </div>
        ) : (
          <div className="flex flex-row-reverse flex-wrap gap-3">
            <Button variant="primary" loading={busy} disabled={!valid} onClick={() => void getQuote()}>
              Get the quote
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {tx.stage === 'done' ? (
          <Notice tone="ok" title="You’re in">
            Bought {q?.shares} {side.toUpperCase()} shares for {dollars(q?.totalUsd ?? null)}. When the market resolves
            you can claim from Predictions.
          </Notice>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Side">
              {(['yes', 'no'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!!q || tx.busy}
                  aria-pressed={side === s}
                  onClick={() => setSide(s)}
                  className={`rounded-xl border px-4 py-3 text-left font-semibold disabled:opacity-70 ${
                    side === s
                      ? s === 'yes'
                        ? 'border-long bg-long/10 text-long'
                        : 'border-short bg-short/10 text-short'
                      : 'border-ink-700 text-ink-300'
                  }`}
                >
                  {s.toUpperCase()}{' '}
                  <span className="font-normal">{cents(s === 'yes' ? market.yesPrice : market.noPrice)}</span>
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1 text-[14px]" htmlFor="bet-amount">
              <span className="ed-label-mono text-ink-300">
                Amount, USDC ({PREDICT.minBetUsd}–{PREDICT.maxBetUsd})
              </span>
              <input
                id="bet-amount"
                type="number"
                inputMode="decimal"
                min={PREDICT.minBetUsd}
                max={PREDICT.maxBetUsd}
                step="1"
                disabled={!!q || tx.busy}
                value={Number.isFinite(amount) ? amount : ''}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 text-[16px] tabular-nums outline-none focus:border-ink-500"
              />
            </label>
            <p className="text-[13px] text-ink-300">
              A {side.toUpperCase()} share costs about {cents(price)} and pays $1 if{' '}
              {side === 'yes' ? 'the answer is YES' : 'the answer is NO'}. Panta adds a small fee on top.
            </p>
            {q && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-card border border-ink-700 p-4 text-[14px]">
                <dt className="text-ink-500">You get about</dt>
                <dd className="tabular-nums">{q.shares} shares</dd>
                <dt className="text-ink-500">Panta’s fee</dt>
                <dd className="tabular-nums">{dollars(q.feeUsd)}</dd>
                <dt className="text-ink-500">Leaves your wallet</dt>
                <dd className="font-semibold tabular-nums">{dollars(q.totalUsd)}</dd>
              </dl>
            )}
            {problem && <Notice tone="error">{problem}</Notice>}
            {tx.busy && <Notice tone="info">{STAGE_TEXT[tx.stage]}</Notice>}
            {tx.error && (
              <Notice tone="error" title={tx.error.message}>
                {tx.error.reasons.length ? tx.error.reasons.join(' ') : null}
              </Notice>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
