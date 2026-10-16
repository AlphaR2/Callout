'use client';
// The trader's desk (Paper): the market and chart, the order ticket, this seat's own account, where they stand, their
// camera, and what happened: the terminal is the main screen and a tab bar (every size) opens Show · Activity · Seat · Rules.
// Connected with the seat's own token: the server sends this seat its own account and nobody else's.
import { Activity, BookOpen, CandlestickChart, Trophy, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RulesSheet } from '@/components/show/rules-sheet';
import { StandingsBoard } from '@/components/show/standings-board';
import { Button } from '@/components/ui/button';
import { Facts, Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { SeatCamera } from '@/components/video/seat-camera';
import { cn } from '@/lib/cn';
import { signedMoney } from '@/lib/format';
import { toast } from '@/components/ui/toast';
import { playSound } from '@/lib/sound';
import { useLive } from '@/lib/live';
import { invitePosition, showPosition } from '@/lib/show-clock';
import type { InviteView } from '../guest-pass';
import { LeaveButton } from '../guest-pass';
import { VenueFrame } from '../venue/venue-frame';
import { DeskTabs } from './desk-panels';
import { ChartToolbar, foldCandles, MarketBar, TIMEFRAMES, type TimeframeId } from './market-bar';
import { PriceChart } from './price-chart';
import { ClosingCountdown, ResultModal } from './round-timer';
import { AccountBlock, BoutBlock, TicketBlock } from './trade-panel';

type DeskTab = 'terminal' | 'show' | 'activity' | 'seat';

/** `host`: a host who plays (C-01) trades from their console: no Leave (they run the show) and no seat camera (the console
 *  already publishes theirs); `onBack` returns to the console. */
export function TraderDesk({ v, token, host }: { v: InviteView; token: string; host?: { onBack: () => void } }) {
  const { live, send } = useLive(v.room.id, v.seatToken ?? null);
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<DeskTab>('terminal');
  const [rules, setRules] = useState(false);
  const [sym, setSym] = useState<string | null>(null);
  const [tf, setTf] = useState<TimeframeId>('5s');
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const room = live.room ?? null;
  const pos = useMemo(
    () =>
      room ? showPosition(room, live.clock, now + live.offset) : invitePosition(v.room, live.clock, now + live.offset),
    [room, live.clock, live.offset, now, v.room],
  );
  const markets = Object.values(live.markets);
  const market = markets.find((m) => m.sym === sym) ?? markets[0] ?? null;
  const trades = useMemo(
    () => (live.account?.trades ?? []).filter((t) => t.sym === market?.sym),
    [live.account, market?.sym],
  );
  const candles = useMemo(
    () => foldCandles(market?.candles ?? [], TIMEFRAMES.find((t) => t.id === tf)!.ms),
    [market?.candles, tf],
  );
  /* whether this seat may trade is the server's word (its account's trading state, with the reason) */
  const trading = live.account?.trading ?? null;
  const tradingOpen = trading
    ? trading.state === 'open' && !!market && (market.status === 'live' || market.status === 'rehearsal')
    : false;
  const closedWhy = trading
    ? trading.state !== 'open'
      ? trading.why
      : market && !['live', 'rehearsal'].includes(market.status)
        ? (market.why ?? 'The market feed paused trading.')
        : null
    : 'Waiting for your account from the show…';
  const seat = live.seat ?? v.pass.seat;
  const isPaper = v.room.play === 'paper';
  const me = live.standings?.rows.find((r) => r.seat === seat) ?? null;
  /* on air: the director has this seat on program (its row on the board says so) */
  const onAir = !!me?.onAir;

  /* what the engine did on its own to this seat's trades (a stop, a take, a liquidation) is said once, as it happens */
  /* the sounds a trader hears (V7's palette): the closing bell when the round ends, the tapped-out tone when the 25% limit
     closes their seat */
  const roundKind = useRef(live.clock?.segment.kind ?? null);
  useEffect(() => {
    const k = live.clock?.segment.kind ?? null;
    if (roundKind.current === 'round' && (k === 'break' || k === 'result')) playSound('player', 'S3');
    roundKind.current = k;
  }, [live.clock]);
  const wasLocked = useRef(!!live.account?.locked);
  useEffect(() => {
    const l = !!live.account?.locked;
    if (l && !wasLocked.current) playSound('player', 'S7');
    wasLocked.current = l;
  }, [live.account?.locked]);
  const seenNotices = useRef(live.notices.length);
  useEffect(() => {
    for (const n of live.notices.slice(seenNotices.current)) {
      if (n.kind === 'stop') {
        toast.error('Stop hit', n.text);
        playSound('player', 'S6', { inRound: true });
      } else if (n.kind === 'take') {
        toast.ok('Take profit hit', n.text);
        playSound('player', 'S5', { inRound: true });
      } else if (n.kind === 'liq') {
        toast.error('Liquidated', n.text);
        playSound('player', 'S6', { inRound: true });
      }
    }
    seenNotices.current = live.notices.length;
  }, [live.notices]);

  const header = (
    <header className="sticky top-0 z-[var(--ed-z-chrome)] border-b border-ink-700 bg-ink-950/95 backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Mark size={28} />
          <span className="hidden font-display text-[15px] font-bold sm:inline">EARNDUEL</span>
          <span className="ed-label-mono truncate text-ink-300">{v.room.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <ConnectionPill status={live.status} />
          {seat && <Pill tone="signal">Seat {seat}</Pill>}
          <Button size="sm" className="hidden sm:inline-flex" onClick={() => setRules(true)}>
            Rules
          </Button>
          {host ? (
            <Button size="sm" onClick={host.onBack}>
              ← Console
            </Button>
          ) : (
            <LeaveButton v={v} token={token} />
          )}
        </div>
      </div>
    </header>
  );

  const connecting = live.status === 'closed' || (live.status !== 'open' && !live.account);
  const terminal = isPaper ? (
    <div className="dk min-w-0 gap-4">
      <MarketBar markets={markets} market={market} onPick={setSym} paper={isPaper} account={live.account} />
      <ChartToolbar tf={tf} onTf={setTf} last={candles.at(-1) ?? null} />
      <div className="h-[340px] overflow-hidden rounded-card border border-ink-700 bg-ink-950 lg:h-[420px]">
        {market ? (
          <PriceChart
            key={`${market.sym}-${tf}`}
            candles={candles}
            trades={trades}
            tf={tf}
            label={`${market.sym} price chart`}
          />
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}
      </div>
      <DeskTabs account={live.account} market={market} standings={live.standings} seat={seat} send={send} />
    </div>
  ) : v.room.play === 'canvas' ? (
    <VenueFrame v={v} token={token} live={live} />
  ) : (
    <Notice title="Open Floor">
      Trade on your own exchange account and share your screen with the host from the Seat panel. Only verified fills
      count.
    </Notice>
  );

  const showCol = (
    <div className="dk">
      <BoutBlock
        pos={pos}
        clock={live.clock}
        offset={live.offset}
        account={live.account}
        standings={live.standings}
        seat={seat}
      />
      {isPaper && (
        <>
          <TicketBlock
            market={market}
            account={live.account}
            tradingOpen={tradingOpen}
            closedWhy={closedWhy}
            send={send}
          />
          <AccountBlock account={live.account} />
        </>
      )}
    </div>
  );

  const rail = (
    <div className="flex flex-col gap-4">
      {onAir && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-card border border-short/60 bg-short/10 px-4 py-3"
        >
          <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-short" />
          <span className="flex flex-col">
            <b>You’re on air</b>
            <span className="text-[13px] text-ink-300">The director has cut to you.</span>
          </span>
        </div>
      )}
      <section
        aria-label="Your standing"
        className="flex flex-col gap-2 rounded-card border border-ink-700 bg-ink-900 p-4"
      >
        <span className="ed-label-mono text-ink-500">Your standing</span>
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-[30px] font-bold">
            {me ? `#${me.rank}` : '—'}{' '}
            <span className="text-[14px] font-normal text-ink-500">of {live.standings?.rows.length ?? '—'}</span>
          </span>
          <span
            className={cn(
              'font-mono text-[22px] font-bold tabular-nums',
              (me?.net ?? 0) >= 0 ? 'text-long' : 'text-short',
            )}
          >
            {signedMoney(me?.net ?? 0)}
          </span>
        </div>
        <Facts
          rows={[
            ['Open P&L', signedMoney(me?.open ?? 0)],
            ['Fills', String(me?.fills ?? 0)],
            [
              'Behind the leader',
              me && live.standings?.rows[0] ? signedMoney(Math.max(0, live.standings.rows[0].net - me.net)) : '—',
            ],
          ]}
        />
      </section>
      {!host && <SeatCamera name={v.pass.name} seat={seat} onAir={onAir} />}
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      {header}
      {connecting && (
        <div
          role="status"
          className="border-b border-ink-700 bg-ink-900 px-4 py-2 text-center text-[14px] text-ink-300"
        >
          {live.closeReason ??
            (live.status === 'unavailable'
              ? 'Connecting to the show… your desk fills in as soon as it answers. Keep this page open.'
              : 'Connecting to the show…')}
        </div>
      )}
      {/* every size has one main screen (the terminal) and a tab bar for the rest (the user, 7 Oct: "a main screen, and a tab
          to see other functionalities as screens"). On a desktop the terminal screen also holds the ticket, the account,
          and a slim column with only the standing and the camera. */}
      <main id="main" className="flex flex-1 flex-col gap-4 p-3 pb-28 md:p-4 md:pb-28">
        {tab === 'terminal' && (
          <>
            {isPaper ? (
              <>
                <div className="hidden gap-4 md:grid md:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_400px_300px]">
                  {terminal}
                  <div className="flex flex-col gap-4">
                    {showCol}
                    <div className="xl:hidden">{rail}</div>
                  </div>
                  <div className="hidden xl:block">{rail}</div>
                </div>
                <div className="flex flex-col gap-4 md:hidden">
                  {showCol}
                  {terminal}
                </div>
              </>
            ) : (
              /* a venue's own screen gets the whole width: the timer, the standing and the camera sit on the Seat tab */
              terminal
            )}
          </>
        )}
        {tab === 'show' && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            <div className="dk">
              <BoutBlock
                pos={pos}
                clock={live.clock}
                offset={live.offset}
                account={live.account}
                standings={live.standings}
                seat={seat}
              />
            </div>
            <section className="rounded-card border border-ink-700 bg-ink-900 p-4">
              <StandingsBoard rows={live.standings?.rows ?? []} me={seat} score={live.standings?.score} compact />
            </section>
          </div>
        )}
        {tab === 'activity' && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            <ActivityPanel v={v} live={live} />
          </div>
        )}
        {tab === 'seat' && (
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
            {!isPaper && showCol}
            {rail}
          </div>
        )}
      </main>
      <nav
        aria-label="Desk"
        className={cn(
          'fixed inset-x-0 bottom-0 z-[var(--ed-z-chrome)] grid grid-cols-5 border-t border-ink-700 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur',
          'md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[520px] md:-translate-x-1/2 md:rounded-2xl md:border md:pb-0 md:shadow-2xl',
        )}
      >
        {(
          [
            ['terminal', 'Terminal', CandlestickChart],
            ['show', 'Show', Trophy],
            ['activity', 'Activity', Activity],
            ['seat', 'Seat', UserRound],
          ] as const
        ).map(([k, label, Icon]) => (
          <TabButton key={k} active={tab === k} onClick={() => setTab(k)} label={label}>
            <Icon className="size-5" aria-hidden />
          </TabButton>
        ))}
        <TabButton active={false} onClick={() => setRules(true)} label="Rules">
          <BookOpen className="size-5" aria-hidden />
        </TabButton>
      </nav>
      <RulesSheet
        open={rules}
        onOpenChange={setRules}
        facts={{ room: v.room, venue: v.venue ? { name: v.venue.name, startBalance: v.venue.start } : null }}
      />
      {isPaper && <ClosingCountdown clock={live.clock} offset={live.offset} account={live.account} />}
      <ResultModal room={live.room} seat={seat} account={live.account} />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick(): void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
        active ? 'text-paper' : 'text-ink-500',
      )}
    >
      {children}
      {label}
    </button>
  );
}

function ConnectionPill({ status }: { status: string }) {
  if (status === 'closed') return <Pill tone="amber">Disconnected</Pill>;
  if (status === 'open')
    return (
      <Pill tone="long" dot>
        Live
      </Pill>
    );
  if (status === 'reconnecting')
    return (
      <Pill tone="amber" dot>
        Reconnecting
      </Pill>
    );
  return <Pill dot>Connecting</Pill>;
}

function ActivityPanel({ v, live }: { v: InviteView; live: ReturnType<typeof useLive>['live'] }) {
  const items = [...live.notices].reverse();
  return (
    <section aria-label="Activity" className="flex flex-col gap-2 rounded-card border border-ink-700 bg-ink-900 p-4">
      <span className="ed-label-mono text-ink-500">Activity</span>
      {items.length === 0 ? (
        <p className="text-[14px] text-ink-500">
          {v.pass.admit?.state === 'admitted'
            ? 'The host let you in. What happens to you in the show appears here.'
            : 'Nothing yet.'}
        </p>
      ) : (
        <ol className="max-h-[280px] overflow-y-auto" aria-live="polite">
          {items.map((n, i) => (
            <li key={i} className="flex gap-3 border-t border-ink-700 py-2 first:border-t-0">
              <time className="w-14 shrink-0 font-mono text-[12px] text-ink-500">
                {new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
                  n.at,
                )}
              </time>
              <span className="text-[14px] text-paper">{n.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
