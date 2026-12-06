'use client';
// /predict: real-money questions on pm-AMM (December batch; modules/pmarkets/usdc.ts). Each is a yes-or-no question on a
// call or a market, held on Solana in USDC; you buy and sell from your own wallet until it closes, then claim if you won.
// The server builds every transaction unsigned; here it is checked against fixed rules (only pm-AMM and the token
// programs, your wallet the only signer and payer, no more USDC out than the order) before the wallet sees it, the wallet
// only signs, the signed bytes must match what was checked, and the server sends them and waits for the chain. Shown only
// while the server has USDC questions on.
import { PM_FEE_PCT, type PmChainInfo, type PmChainMine, type PmChainTx, type PmMarket } from '@earnduel/contract';
import { checkTx, parseTx } from '@earnduel/solana';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { Blocked } from '@/lib/solana/check';
import { useWallet, walletMessage } from '@/lib/solana/wallet';
import { dollars } from './format';

type Stage = 'idle' | 'building' | 'checking' | 'signing' | 'sending';
const STAGE: Record<Stage, string> = {
  idle: '',
  building: 'Preparing the transaction…',
  checking: 'Checking the transaction…',
  signing: 'Approve it in your wallet…',
  sending: 'Sending it and waiting for the network…',
};
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
/** the amount field: dollars with up to 6 decimals, as the server takes them */
const AMOUNT = /^\d{1,9}(\.\d{1,6})?$/;

/** One order, start to finish: built by the server, checked here, signed in the wallet, sent by the server. */
function useChainOrder(info: PmChainInfo) {
  const w = useWallet();
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (build: () => Promise<PmChainTx>): Promise<boolean> => {
      setError(null);
      try {
        if (!w.signer) throw new Blocked('Connect your wallet first.');
        setStage('building');
        const tx = await build();
        if (w.signer.address !== tx.wallet)
          throw new Blocked(
            `Your wallet is set to a different account. Switch it to ${tx.wallet.slice(0, 4)}…${tx.wallet.slice(-4)} and try again.`,
          );
        setStage('checking');
        const bytes = Uint8Array.from(atob(tx.transaction), (c) => c.charCodeAt(0));
        const { problems } = checkTx(bytes, {
          wallet: tx.wallet,
          programs: tx.programs,
          ...(info.mint ? { usdcMint: info.mint } : {}),
          maxTokenOut: BigInt(tx.maxTokenOut),
        });
        if (problems.length) throw new Blocked(`This transaction was not shown to your wallet: ${problems[0]}`);
        if (Date.now() > tx.expiresAt - 8_000) throw new Blocked('That took too long and expired. Start it again.');
        setStage('signing');
        const signedBytes = await w.signer.signTransaction(bytes);
        if (!same(parseTx(signedBytes).message, parseTx(bytes).message))
          throw new Blocked('Your wallet signed something different from what was checked, so it was not sent.');
        setStage('sending');
        await data(api.pmChainSubmit({ params: { order: tx.order }, body: { signed: b64(signedBytes) } }), 200);
        return true;
      } catch (e) {
        setError(e instanceof ApiFailure || e instanceof Blocked ? e.message : walletMessage(e));
        return false;
      } finally {
        setStage('idle');
      }
    },
    [w.signer, info.mint],
  );
  return { run, stage, error, busy: stage !== 'idle' };
}

const OFF: PmChainInfo = { on: false, cluster: null, program: null, mint: null, betCap: null, marketCap: null };
type Loaded = { info: PmChainInfo | null; rows: PmMarket[]; held: Map<string, PmChainMine | null> | null };

/** Read the USDC questions: open ones, then those you hold that are over (to claim). On a failure: off, nothing listed. */
async function fetchUsdc(): Promise<Loaded> {
  try {
    const info = await data(api.pmChainInfo(), 200);
    if (!info.on) return { info, rows: [], held: null };
    const [L, H] = await Promise.all([
      data(api.pmList({ query: {} }), 200),
      data(api.pmChainHeld(), 200).catch(() => ({ items: [] })),
    ]);
    const held = new Map(H.items.map((x) => [x.market.id, x.mine] as const));
    const open = [...L.calls, ...L.markets].filter((m) => m.currency === 'usdc');
    const over = H.items.map((x) => x.market).filter((m) => !open.some((o) => o.id === m.id));
    return { info, rows: [...open, ...over], held };
  } catch {
    return { info: null, rows: [], held: null };
  }
}

export function UsdcQuestions({ ensure, off = null }: { ensure: () => Promise<boolean>; off?: ReactNode }) {
  const [info, setInfo] = useState<PmChainInfo | null>(null);
  const [rows, setRows] = useState<PmMarket[] | null>(null);
  const [held, setHeld] = useState<Map<string, PmChainMine | null>>(new Map());
  /* the server's USDC questions and your holdings; applied in a callback, never set straight inside an effect */
  const apply = useCallback((r: Loaded) => {
    setInfo((i) => r.info ?? i ?? OFF);
    setRows(r.rows);
    if (r.held) setHeld(r.held);
  }, []);
  const load = useCallback(async () => apply(await fetchUsdc()), [apply]);
  useEffect(() => {
    let live = true;
    void fetchUsdc().then((r) => {
      if (live) apply(r);
    });
    return () => {
      live = false;
    };
  }, [apply]);
  /* a link from his Predictions tab lands on its question */
  useEffect(() => {
    if (!rows?.length || typeof window === 'undefined') return;
    const id = window.location.hash.slice(1);
    if (id.startsWith('pm_')) document.getElementById(id)?.scrollIntoView({ block: 'center' });
  }, [rows]);

  if (!info) return <Skeleton className="h-24 rounded-card" />;
  if (!info.on) return <>{off}</>;
  return (
    <section aria-label="Real-money questions" className="flex flex-col gap-3">
      <h2 className="ed-label-mono text-ink-300">
        USDC questions{info.cluster === 'devnet' ? ' · test network (devnet)' : ''}
      </h2>
      <p className="text-[13px] text-ink-300">
        Buy YES or NO with USDC from your wallet and sell any time before it closes; a winning share pays $1. A{' '}
        {PM_FEE_PCT}% fee is taken on each trade.
        {info.betCap ? ` Up to ${dollars(info.betCap)} a bet` : ''}
        {info.marketCap ? `, ${dollars(info.marketCap)} a question.` : info.betCap ? '.' : ''}
      </p>
      {rows == null ? (
        <Skeleton className="h-24 rounded-card" />
      ) : rows.length === 0 ? (
        <p className="text-[14px] text-ink-300">No USDC questions open right now.</p>
      ) : (
        rows.map((m) => (
          <Question key={m.id} m={m} info={info} mine={held.get(m.id) ?? null} ensure={ensure} reload={load} />
        ))
      )}
    </section>
  );
}

function Question({
  m,
  info,
  mine,
  ensure,
  reload,
}: {
  m: PmMarket;
  info: PmChainInfo;
  mine: PmChainMine | null;
  ensure: () => Promise<boolean>;
  reload: () => Promise<void>;
}) {
  const order = useChainOrder(info);
  const [amount, setAmount] = useState('5');
  const open = m.state === 'open';
  const ok = AMOUNT.test(amount) && Number(amount) > 0;

  async function act(body: { action: 'buy' | 'sell' | 'claim'; side?: 'yes' | 'no'; amount?: string }, done: string) {
    if (!(await ensure())) return;
    const went = await order.run(() =>
      data(api.pmChainTx({ params: { id: m.id }, body: { ...body, slippagePct: 3 } }), 200),
    );
    if (went) {
      toast.ok(done);
      await reload();
    }
  }

  return (
    <article id={m.id} className="flex flex-col gap-2 rounded-card border border-ink-700 bg-ink-900/70 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={open ? 'signal' : 'neutral'}>
          {open
            ? 'Open'
            : m.state === 'held'
              ? 'On hold'
              : m.state === 'closed'
                ? 'Closed'
                : m.state === 'void'
                  ? 'Void'
                  : `Settled ${m.state.toUpperCase()}`}
        </Pill>
        <span className="text-[13px] text-ink-500">
          YES {Math.round(m.yes)}¢ · {dollars(m.volume)} traded
          {open
            ? ` · closes ${new Date(m.closesAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ''}
        </span>
      </div>
      <b className="text-[15px] leading-snug">{m.question}</b>
      <p className="text-[13px] text-ink-500">{m.rule}</p>
      {mine && (Number(mine.yes) > 0 || Number(mine.no) > 0) && (
        <p className="text-[14px]">
          You hold{' '}
          {Number(mine.yes) > 0 && (
            <>
              <b className="text-long">{mine.yes} YES</b>
              {mine.yesValue ? ` (sells for ${dollars(mine.yesValue)})` : ''}
            </>
          )}
          {Number(mine.yes) > 0 && Number(mine.no) > 0 ? ' and ' : ''}
          {Number(mine.no) > 0 && (
            <>
              <b className="text-short">{mine.no} NO</b>
              {mine.noValue ? ` (sells for ${dollars(mine.noValue)})` : ''}
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {open && (
          <>
            <label className="flex items-center gap-1 text-[14px]">
              <span className="text-ink-300">$</span>
              <input
                className="h-11 w-24 rounded-lg border border-ink-700 bg-ink-950 px-2 font-mono text-[15px]"
                inputMode="decimal"
                aria-label="USDC to buy with"
                value={amount}
                onChange={(e) => setAmount(e.target.value.trim())}
              />
            </label>
            <Button
              size="sm"
              variant="secondary"
              disabled={!ok || order.busy}
              onClick={() => void act({ action: 'buy', side: 'yes', amount }, 'Bought YES')}
            >
              Buy YES {Math.round(m.yes)}¢
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!ok || order.busy}
              onClick={() => void act({ action: 'buy', side: 'no', amount }, 'Bought NO')}
            >
              Buy NO {100 - Math.round(m.yes)}¢
            </Button>
            {mine &&
              (['yes', 'no'] as const)
                .filter((s) => Number(mine[s]) > 0)
                .map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant="ghost"
                    disabled={order.busy}
                    onClick={() => void act({ action: 'sell', side: s, amount: mine[s] }, `Sold ${s.toUpperCase()}`)}
                  >
                    Sell {s.toUpperCase()}
                  </Button>
                ))}
          </>
        )}
        {mine?.claimable && (
          <Button
            size="sm"
            variant="primary"
            disabled={order.busy}
            onClick={() => void act({ action: 'claim' }, 'Claimed: it is in your wallet')}
          >
            Claim {dollars(mine.claimable)}
          </Button>
        )}
      </div>
      {order.busy && <span className="text-[12px] text-ink-300">{STAGE[order.stage]}</span>}
      {order.error && <Notice tone="error">{order.error}</Notice>}
    </article>
  );
}
