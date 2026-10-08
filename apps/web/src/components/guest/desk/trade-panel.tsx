'use client';
// The founder's trade panel v2 as the desk's right column: the bout (my place, my P&L, the clock), the ticket (value,
// leverage, stop and take in dollars), the account, and the open trades with their own close. Every figure is the
// server's: the account it sends this seat, the standings everyone may see, and the round's clock. The panel only draws
// them and sends intents (an order, a close); what the server refuses it says in a toast.
import { useState } from 'react';
import type { AccountState, ClockState, MarketState, StandingsState, Trade } from '@earnduel/contract';
import { PAPER_HOUSE } from '@earnduel/contract';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { clock as mmss, money, pct as pctText, price, signedMoney } from '@/lib/format';
import type { LiveHandle } from '@/lib/live';
import type { ShowPosition } from '@/lib/show-clock';
import { MoneyField, Ruler, SevenSeg, Thin, useServerNow } from './panel-bits';
import './desk.css';

const MM = PAPER_HOUSE.maintMargin;
const usd0 = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const qtyText = (q: number) => (Math.abs(q) >= 100 ? q.toFixed(1) : Math.abs(q) >= 1 ? q.toFixed(3) : q.toFixed(4));
const tone = (n: number) => (n > 0.004 ? 'up' : n < -0.004 ? 'dn' : '');
const first = (name: string) => name.split(/\s+/)[0]!.toUpperCase();

/* ---------------- the bout ---------------- */
export function BoutBlock({
  pos,
  clock,
  offset,
  account,
  standings,
  seat,
}: {
  pos: ShowPosition;
  clock: ClockState | null;
  offset: number;
  account: AccountState | null;
  standings: StandingsState | null;
  seat: string | null;
}) {
  const now = useServerNow(offset);
  const rows = standings?.rows ?? [];
  const me = rows.find((r) => r.seat === seat);
  const above = me && me.rank > 1 ? rows[me.rank - 2] : null;
  const below = me ? rows[me.rank] : null;
  const leader = rows[0];
  const name = (r: { seat: string; name: string }) => (r.seat === seat ? 'YOU' : first(r.name));
  /* what the clock shows: the round's time left; before the bell and on a break, the time to the next bell */
  const live = pos.kind === 'round';
  const left = pos.paused
    ? (pos.leftMs ?? 0)
    : pos.endsAt != null
      ? Math.max(0, pos.endsAt - now)
      : clock?.endsAt != null
        ? Math.max(0, clock.endsAt - now)
        : null;
  const ledTone = !live || pos.paused ? 'idle' : left != null && left < 10_000 ? 'red' : left != null && left < 60_000 ? 'amber' : '';
  const label = live
    ? pos.paused
      ? 'PAUSED'
      : 'ENDS IN'
    : pos.kind === 'result'
      ? 'THE BOUT IS OVER'
      : pos.kind === 'break'
        ? 'NEXT ROUND IN'
        : 'BELL IN';
  const pnl = account ? account.net + account.open : null;
  const ret = account && account.start ? ((account.net + account.open) / account.start) * 100 : 0;
  return (
    <section className="dk-card dk-contest" aria-label="My place in the bout">
      <div className="dk-ct">
        <div>
          <i className="dk-lbl">
            {me ? `#${me.rank} of ${rows.length}` : ''} · {live ? 'The bout' : pos.kind === 'result' ? 'Final' : pos.label}
          </i>
          <b className={cn('dk-pnl', pnl != null && tone(pnl))}>
            {pnl == null ? '—' : signedMoney(pnl)}
            {pnl != null && <small className={tone(ret)}>{pctText(ret)}</small>}
          </b>
          {account && (
            <span className="dk-split dk-num">
              Rank counts realised <b className={tone(account.net)}>{signedMoney(account.net)}</b> after fees · Open{' '}
              <b className={tone(account.open)}>{signedMoney(account.open)}</b> does not rank
            </span>
          )}
        </div>
        <div className="dk-clock">
          <i className="dk-lbl">{label}</i>
          <SevenSeg text={left == null ? '--:--' : mmss(left)} tone={ledTone} />
        </div>
      </div>
      <div className="dk-chase">
        <span className="lead">Leader {leader ? `${name(leader)} ${signedMoney(leader.net)}` : '—'}</span>
        <span>
          {above
            ? `Chasing ${name(above)} ${signedMoney(above.net)}`
            : below
              ? `Chased by ${name(below)} ${signedMoney(below.net)}`
              : ''}
        </span>
      </div>
    </section>
  );
}

/* ---------------- the ticket ---------------- */
export function TicketBlock({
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
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [valueIn, setValueIn] = useState(1000);
  const [levIn, setLevIn] = useState<number | null>(null);
  const [stopUsd, setStopUsd] = useState(0);
  const [tpUsd, setTpUsd] = useState(0);
  const [busy, setBusy] = useState(false);

  const cap = Math.max(1, Math.floor(Math.min(PAPER_HOUSE.leverage, market?.maxLeverage ?? PAPER_HOUSE.leverage)));
  const lev = Math.min(levIn ?? cap, cap);
  const bps = market?.takerBps ?? PAPER_HOUSE.takerBps;
  const fee = bps / 1e4;
  const mid = market?.mid ?? null;
  const dec = mid != null && mid < 1 ? 5 : 2;
  const dir = side === 'buy' ? 1 : -1;
  const avail = account ? Math.max(0, account.available) : 0;
  const maxV = avail / (1 / lev + fee);
  const value = account ? Math.max(0, Math.min(valueIn, Math.floor(maxV))) : valueIn;
  /* a stop must sit before the liquidation price, and the server takes at most a 50% stop and a 200% take */
  const stopMax = Math.max(0, Math.min(Math.floor(value * (1 / lev - MM) * 0.98), Math.floor(value * 0.5)));
  const tpMax = Math.max(0, Math.min(Math.floor((value / lev) * 2), Math.floor(value * 2)));
  const stop = Math.min(stopUsd, stopMax);
  const tp = Math.min(tpUsd, tpMax);
  const margin = value / lev;
  const liq = mid && value ? (dir > 0 ? mid * (1 - 1 / lev + MM) : mid * (1 + 1 / lev - MM)) : null;
  const vp = maxV >= 1 ? value / maxV : 0;
  /* every order opens its own trade: Short while holding a Long here opens a second, opposite trade (it needs its own
     margin and does not close the Long). Closing is each trade's Close. Said before the order, not after. */
  const against = (account?.trades ?? []).filter((t) => t.sym === market?.sym && t.side !== (side === 'buy' ? 'long' : 'short'));

  const state = account?.locked
    ? 'locked'
    : tradingOpen
      ? 'open'
      : account?.trading.state === 'paused'
        ? 'paused'
        : account?.trading.state === 'closed'
          ? 'closed'
          : 'waiting';
  const note =
    state === 'open'
      ? `Fills against the live book · ${PAPER_HOUSE.latencyMs} ms · ${bps} bps`
      : state === 'locked'
        ? (account?.lockWhy ?? 'Your seat is locked by the 15% loss limit.')
        : (closedWhy ?? 'Trading is closed right now.');
  const disabled = state !== 'open' || busy || !mid || value < 1;

  async function place() {
    if (!market || disabled) return;
    setBusy(true);
    try {
      await send('order', {
        sym: market.sym,
        side,
        kind: 'market',
        usd: value,
        leverage: lev,
        stopPct: stop ? Math.round((stop / value) * 1e4) / 1e2 : null,
        takePct: tp ? Math.round((tp / value) * 1e4) / 1e2 : null,
      });
      toast.ok(
        `${side === 'buy' ? 'Long' : 'Short'} ${market.sym} · ${money(value)} at ${lev}×`,
        'Sent. It fills against the live book in a moment.',
      );
    } catch (e) {
      toast.error('The order was refused', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  const riskCol = (k: 'stop' | 'tp') => {
    const v = k === 'stop' ? stop : tp,
      mx = k === 'stop' ? stopMax : tpMax,
      set = k === 'stop' ? setStopUsd : setTpUsd,
      sg = k === 'stop' ? -1 : 1;
    const at = mid && value ? mid * (1 + (sg * dir * v) / value) : null;
    return (
      <div className="dk-rk">
        <div className="dk-row">
          <i className="dk-lbl">{k === 'stop' ? 'Stop loss' : 'Take profit'}</i>
          <button type="button" className="dk-off" onClick={() => set(0)}>
            Off
          </button>
        </div>
        <MoneyField
          className="dk-amt"
          label={`${k === 'stop' ? 'Stop loss' : 'Take profit'} in dollars`}
          value={v}
          show={v ? (sg < 0 ? '−' : '+') + usd0(v) : 'Off'}
          on={!!v}
          onCommit={(n) => set(Math.min(Math.round(n), mx))}
        />
        <Thin
          value={mx ? v / mx : 0}
          onChange={(p) => set(Math.round(mx * p))}
          tone={k === 'stop' ? 'short' : 'long'}
          label={`${k === 'stop' ? 'Stop loss' : 'Take profit'} slider`}
        />
        <span className="dk-rpx dk-num">
          {v && at
            ? `At ${price(at)} · ${Math.round((v / margin) * 100)}% of margin`
            : k === 'stop'
              ? `No stop · max ${usd0(mx)}`
              : 'No take profit'}
        </span>
      </div>
    );
  };

  return (
    <section className="dk-card dk-ticket" aria-label="Order ticket">
      <div className="dk-mark">
        <i className="dk-lbl">{market?.sym ?? '—'} mark price</i>
        <b className="dk-num">{price(mid)}</b>
      </div>
      <div className="dk-seg" role="radiogroup" aria-label="Side">
        {(['buy', 'sell'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            data-side={s}
            aria-checked={side === s}
            onClick={() => setSide(s)}
          >
            {s === 'buy' ? 'Long' : 'Short'}
          </button>
        ))}
      </div>
      <div className="dk-ov">
        <div className="dk-row">
          <i className="dk-lbl">Order value · market</i>
          <i className="dk-lbl dk-num">Max {usd0(Math.floor(maxV))}</i>
        </div>
        <div className="dk-row dk-ovv">
          <span className="dk-num">{mid ? `≈ ${qtyText(value / mid)} ${market?.sym ?? ''}` : ''}</span>
          <MoneyField
            className="dk-val dk-num"
            label="Order value in dollars"
            value={value}
            show={usd0(value)}
            onCommit={(n) => setValueIn(Math.round(n))}
          />
        </div>
        <Ruler
          value={Math.round(vp * 1000)}
          min={0}
          max={1000}
          onChange={(n) => setValueIn(Math.round((maxV * n) / 1000))}
          text={`${Math.round(vp * 100)}% of max`}
          label="Order value"
        />
        <div className="dk-pre">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <button
              key={f}
              type="button"
              className="dk-chip"
              disabled={maxV < 1}
              aria-pressed={maxV >= 1 && Math.abs(f - vp) < 0.002}
              onClick={() => setValueIn(Math.floor(maxV * f))}
            >
              {f === 1 ? 'Max' : `${f * 100}%`}
            </button>
          ))}
        </div>
      </div>
      <div className="dk-row">
        <i className="dk-lbl">Leverage</i>
        <i className="dk-lbl">
          1–{cap}× · market max {market?.maxLeverage ?? cap}×
        </i>
      </div>
      <Ruler value={lev} min={1} max={cap} onChange={setLevIn} text={`${lev}×`} tone="amber" label="Leverage" />
      <div className="dk-risk">
        {riskCol('stop')}
        {riskCol('tp')}
      </div>
      {against.length > 0 && (
        <p className="dk-warn" role="note">
          You hold {against.length === 1 ? 'a' : against.length} {against[0]!.side}
          {against.length === 1 ? '' : 's'} on {market?.sym}. This opens a separate {side === 'buy' ? 'long' : 'short'}; to
          exit, use Close on the trade below.
        </p>
      )}
      <button type="button" className="dk-go" data-dir={side} disabled={disabled} onClick={place}>
        {side === 'buy' ? 'Long' : 'Short'} {usd0(value)} · {lev}× <span aria-hidden>{side === 'buy' ? '↑' : '↓'}</span>
      </button>
      <div className="dk-sum3">
        <div>
          <i className="dk-lbl">Margin</i>
          <b className="dk-num">{usd0(margin)}</b>
        </div>
        <div>
          <i className="dk-lbl">Fee</i>
          <b className="dk-num">{money(value * fee)}</b>
        </div>
        <div>
          <i className="dk-lbl">Liq. price</i>
          <b className="dk-num">{liq ? price(liq) : '—'}</b>
        </div>
      </div>
      <div className="dk-tstate" data-state={state} role="status">
        {note}
      </div>
    </section>
  );
}

/* ---------------- the account ---------------- */
export function AccountBlock({ account }: { account: AccountState | null }) {
  if (!account) return null;
  const near = account.drawdownPct >= PAPER_HOUSE.ddLock * 100 * 0.6;
  return (
    <section className="dk-card dk-acct" aria-label="My account">
      <div className="dk-ag3">
        <div>
          <i className="dk-lbl">Equity</i>
          <b className="dk-num">{usd0(account.equity)}</b>
        </div>
        <div>
          <i className="dk-lbl">In trades</i>
          <b className="dk-num">{usd0(account.used)}</b>
        </div>
        <div>
          <i className="dk-lbl">Available</i>
          <b className="dk-num up">{usd0(account.available)}</b>
        </div>
      </div>
      <span className="dk-ubar" aria-hidden>
        <b style={{ width: `${Math.min(100, Math.max(0, (account.used / Math.max(1, account.equity)) * 100)).toFixed(1)}%` }} />
      </span>
      {near && !account.locked && (
        <p className="dk-warn">
          Near the {Math.round(PAPER_HOUSE.ddLock * 100)}% lock · below {usd0(account.lockAt)} the seat closes flat
        </p>
      )}
      {account.locked && (
        <p role="alert" className="dk-warn">
          {account.lockWhy ?? 'Your seat is locked by the 15% loss limit. Your realised profit stands.'}
        </p>
      )}
    </section>
  );
}

/* ---------------- the open trades ---------------- */
export function TradesBlock({
  account,
  markets,
  send,
}: {
  account: AccountState | null;
  markets: Record<string, MarketState>;
  send: LiveHandle['send'];
}) {
  const trades = account?.trades ?? [];
  const [closing, setClosing] = useState<string | null>(null);
  const [amt, setAmt] = useState(0);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(args: { trade?: string; frac?: number }, done: string) {
    setBusy(true);
    try {
      await send('close', args);
      toast.ok(done);
      if (args.trade && (args.frac == null || args.frac > 0.999)) setClosing(null);
    } catch (e) {
      toast.error('Could not close', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
      setConfirmAll(false);
    }
  }

  return (
    <section className="dk-card dk-trades" aria-label="Open trades">
      <div className="dk-row">
        <b style={{ font: '600 13px var(--ed-font-body)' }}>Open trades ({trades.length})</b>
        {trades.length > 1 &&
          (confirmAll ? (
            <span className="dk-confirm">
              Close {trades.length} trades?
              <button type="button" className="dk-yes" disabled={busy} onClick={() => run({}, 'Closing every trade')}>
                Yes
              </button>
              <button type="button" onClick={() => setConfirmAll(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="dk-link" onClick={() => setConfirmAll(true)}>
              Close all
            </button>
          ))}
      </div>
      <div className="dk-tl">
        {trades.length === 0 ? (
          <p className="dk-empty">
            <b>No open trades</b>
            <span>Place an order above.</span>
          </p>
        ) : (
          trades.map((x) => (
            <TradeRow
              key={x.id}
              x={x}
              bps={markets[x.sym]?.takerBps ?? PAPER_HOUSE.takerBps}
              open={closing === x.id}
              amt={Math.min(amt, x.value)}
              busy={busy}
              onToggle={() => {
                setClosing(closing === x.id ? null : x.id);
                setAmt(x.value);
              }}
              onAmt={setAmt}
              onClose={(fr, what) => run({ trade: x.id, ...(fr < 0.999 ? { frac: fr } : {}) }, what)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function TradeRow({
  x,
  bps,
  open,
  amt,
  busy,
  onToggle,
  onAmt,
  onClose,
}: {
  x: Trade;
  bps: number;
  open: boolean;
  amt: number;
  busy: boolean;
  onToggle(): void;
  onAmt(n: number): void;
  onClose(frac: number, done: string): void;
}) {
  const fr = x.value > 0 ? Math.min(1, amt / x.value) : 0;
  const all = fr > 0.999;
  /* what closing this much would realise: its share of the open P&L, less the closing fee */
  const net = x.pnl * fr - (x.mark ?? x.entry) * x.qty * fr * (bps / 1e4);
  const pct = x.margin ? x.pnl / x.margin : 0;
  return (
    <div className={cn('dk-trow', open && 'open')}>
      <div className="dk-trh">
        <span className="dk-tid">
          <b>{x.sym}</b>
          <span className="dk-tag" data-side={x.side}>
            {x.side.toUpperCase()} {x.lev}×
          </span>
          <span className="dk-num">{usd0(x.value)}</span>
        </span>
        <span className={cn('dk-num dk-tpl', tone(x.pnl))}>
          {signedMoney(x.pnl)}
          <small>{(pct >= 0 ? '+' : '−') + Math.abs(pct * 100).toFixed(1)}%</small>
        </span>
        <span className="dk-num dk-tmk">
          {price(x.entry)} → {price(x.mark)}
        </span>
        <button type="button" className="dk-cbtn" aria-expanded={open} onClick={onToggle}>
          {open ? 'Cancel' : 'Close'}
        </button>
        <span className="dk-num dk-tbits">
          {[x.stop != null ? `SL ${price(x.stop)}` : null, x.take != null ? `TP ${price(x.take)}` : null, `Liq ${price(x.liq)}`]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {open && (
        <div className="dk-closer">
          <div className="dk-row">
            <i className="dk-lbl">Amount to close</i>
            <MoneyField
              className="dk-amt"
              label="Amount to close in dollars"
              value={amt}
              show={usd0(amt)}
              onCommit={(n) => onAmt(Math.min(x.value, Math.max(0, n)))}
            />
          </div>
          <Thin value={fr} onChange={(p) => onAmt(x.value * p)} label="Amount to close slider" />
          <div className="dk-pre">
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <button
                key={f}
                type="button"
                className="dk-chip"
                aria-pressed={Math.abs(f - fr) < 0.002}
                onClick={() => onAmt(x.value * f)}
              >
                {f === 1 ? 'Max' : `${f * 100}%`}
              </button>
            ))}
          </div>
          <span className="dk-res dk-num">
            Realises <b className={tone(net)}>{signedMoney(net)}</b> ·{' '}
            {all ? 'the trade fully closes' : `keeps ${usd0(x.value - amt)} open`} · frees {usd0(x.margin * fr)} margin
          </span>
          <button
            type="button"
            className="dk-cgo"
            disabled={busy || amt < 1}
            onClick={() =>
              onClose(fr, all ? `Closing ${x.sym}` : `Closing ${usd0(amt)} of ${x.sym}`)
            }
          >
            {all ? `Close whole trade · ${signedMoney(net)}` : `Close ${usd0(amt)} · ${signedMoney(net)}`}
          </button>
        </div>
      )}
    </div>
  );
}
