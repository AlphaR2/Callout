'use client';
// The order ticket: an intent the server decides on. Long or Short, the order's value, the leverage, and optional stop
// and take; it shows what the order costs (margin, fee, size) and the line that locks the seat, and says plainly why
// an order cannot go in (the bell, a stale feed, the 15% lock).
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { PAPER_HOUSE, type AccountState, type MarketState } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { LiveHandle } from '@/lib/live';

const STOPS = [null, 0.5, 1, 2] as const;
const TAKES = [null, 1, 2, 4] as const;

export function OrderTicket({
  market,
  account,
  tradingOpen,
  closedWhy,
  send,
}: {
  market: MarketState | null;
  account: AccountState | null;
  tradingOpen: boolean;
  closedWhy: string | null;
  send: LiveHandle['send'];
}) {
  const [side, setSide] = useState<'long' | 'short'>('long');
  const [usdText, setUsdText] = useState('1000');
  const [lev, setLev] = useState(Math.min(5, PAPER_HOUSE.leverage));
  const [stop, setStop] = useState<number | null>(null);
  const [take, setTake] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const maxLev = Math.max(1, Math.min(PAPER_HOUSE.leverage, market?.maxLeverage ?? PAPER_HOUSE.leverage));
  const levs = [1, 2, 3, 5, 10, 25].filter((l) => l <= maxLev);
  const usd = Math.max(0, Number(usdText.replace(/[^0-9.]/g, '')) || 0);
  const px = side === 'long' ? (market?.ask ?? market?.mid) : (market?.bid ?? market?.mid);
  const qty = px ? usd / px : 0;
  const margin = usd / lev;
  const fee = (usd * (market?.takerBps ?? PAPER_HOUSE.takerBps)) / 1e4;
  const buyingPower = account
    ? Math.max(
        0,
        account.equity * lev - account.positions.reduce((a, p) => a + Math.abs(p.qty * (p.mark ?? p.entry)), 0),
      )
    : 0;
  const tooBig = !!account && margin > Math.max(0, account.equity);
  const why = !market
    ? 'Waiting for the market…'
    : account?.locked
      ? (account.lockWhy ?? 'Your seat is locked by the 15% loss limit.')
      : !tradingOpen
        ? (closedWhy ?? 'Trading is closed right now.')
        : usd <= 0
          ? 'Type an order value.'
          : tooBig
            ? 'That needs more margin than your account has.'
            : null;

  async function place() {
    if (!market || why) return;
    setBusy(true);
    try {
      await send('order', {
        sym: market.sym,
        side: side === 'long' ? 'buy' : 'sell',
        kind: 'market',
        usd,
        leverage: lev,
        stopPct: stop,
        takePct: take,
      });
      toast.ok(
        `${side === 'long' ? 'Long' : 'Short'} ${market.sym} · ${money(usd)} at ${lev}×`,
        'Sent. It fills against the live book in a moment.',
      );
    } catch (e) {
      toast.error('The order was refused', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Order ticket"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900 p-4"
    >
      <div role="radiogroup" aria-label="Side" className="grid grid-cols-2 gap-1 rounded-xl bg-ink-950 p-1">
        {(['long', 'short'] as const).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={side === s}
            onClick={() => setSide(s)}
            className={cn(
              'h-11 rounded-lg text-[15px] font-semibold transition-colors',
              side === s
                ? s === 'long'
                  ? 'bg-long text-ink-950'
                  : 'bg-short text-paper'
                : 'text-ink-300 hover:text-paper',
            )}
          >
            {s === 'long' ? 'Long' : 'Short'}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="flex items-baseline justify-between">
          <span className="ed-label-mono text-ink-500">Order value · market</span>
          {account && <span className="font-mono text-[12px] text-ink-500">up to {money(buyingPower)}</span>}
        </span>
        <span className="flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-950 px-3 focus-within:border-signal">
          <span className="font-mono text-ink-500">$</span>
          <input
            inputMode="decimal"
            value={usdText}
            onChange={(e) => setUsdText(e.target.value)}
            className="h-12 min-w-0 flex-1 bg-transparent text-right font-mono text-[22px] font-bold text-paper tabular-nums focus:outline-none"
            aria-label="Order value in dollars"
          />
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] text-ink-500">
            ≈ {qty ? qty.toFixed(qty < 1 ? 4 : 2) : '—'} {market?.sym.split(/[-/]/)[0] ?? ''}
          </span>
          <span className="flex gap-1">
            {[0.25, 0.5, 1].map((f) => (
              <button
                key={f}
                type="button"
                disabled={!account}
                onClick={() => setUsdText(String(Math.floor(buyingPower * f)))}
                className="rounded-md border border-ink-700 px-2 py-0.5 font-mono text-[12px] text-ink-300 hover:border-ink-500 hover:text-paper disabled:opacity-40"
              >
                {f === 1 ? 'Max' : `${f * 100}%`}
              </button>
            ))}
          </span>
        </span>
      </label>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="ed-label-mono mb-1.5 text-ink-500">Leverage · up to {maxLev}×</legend>
        <div className="flex gap-1">
          {levs.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lev === l}
              onClick={() => setLev(l)}
              className={cn(
                'h-9 flex-1 rounded-lg border font-mono text-[14px]',
                lev === l ? 'border-volt bg-volt/10 text-volt' : 'border-ink-700 text-ink-300 hover:border-ink-500',
              )}
            >
              {l}×
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Presets label="Stop" values={STOPS} value={stop} onChange={setStop} tone="short" />
        <Presets label="Take" values={TAKES} value={take} onChange={setTake} tone="long" />
      </div>

      <Button
        variant={side === 'long' ? 'long' : 'short'}
        size="lg"
        block
        loading={busy}
        aria-disabled={!!why || undefined}
        onClick={place}
      >
        {side === 'long' ? (
          <ArrowUpRight className="size-5" aria-hidden />
        ) : (
          <ArrowDownRight className="size-5" aria-hidden />
        )}
        {side === 'long' ? 'Long' : 'Short'} {money(usd)} · {lev}×
      </Button>
      {why ? (
        <p role="status" className="text-center text-[13px] text-amber">
          {why}
        </p>
      ) : (
        <p className="text-center font-mono text-[11px] tracking-[0.06em] text-ink-500 uppercase">
          Fills against the live book · {PAPER_HOUSE.latencyMs} ms · {market?.takerBps ?? PAPER_HOUSE.takerBps} bps
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-ink-700 pt-3 font-mono text-[13px]">
        <dt className="text-ink-500">Margin</dt>
        <dd className="text-right text-paper tabular-nums">{money(margin)}</dd>
        <dt className="text-ink-500">Fee</dt>
        <dd className="text-right text-paper tabular-nums">{money(fee)}</dd>
        {account && (
          <>
            <dt className="text-ink-500">Locks at</dt>
            <dd className="text-right text-amber tabular-nums">
              {money(account.lockAt)} · {Math.round(PAPER_HOUSE.ddLock * 100)}%
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}

function Presets({
  label,
  values,
  value,
  onChange,
  tone,
}: {
  label: string;
  values: readonly (number | null)[];
  value: number | null;
  onChange(v: number | null): void;
  tone: 'long' | 'short';
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="ed-label-mono mb-1.5 text-ink-500">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {values.map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn(
              'h-8 rounded-md border px-2 font-mono text-[12px]',
              value === v
                ? v == null
                  ? 'border-volt bg-volt/10 text-volt'
                  : tone === 'long'
                    ? 'border-long bg-long/10 text-long'
                    : 'border-short bg-short/10 text-short'
                : 'border-ink-700 text-ink-300 hover:border-ink-500',
            )}
          >
            {v == null ? 'Off' : `${v}%`}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
