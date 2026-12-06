'use client';
// The trader's desk (Paper): the market and chart, the order ticket, this seat's own account, where they stand, their
// camera, and what happened: the terminal is the main screen and a tab bar (every size) opens Show · Activity · Seat · Rules.
// Connected with the seat's own token: the server sends this seat its own account and nobody else's.
import { Activity, BookOpen, CandlestickChart, Trophy, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { HostDeskCamera } from '@/components/host/desk-camera';
import { RulesSheet } from '@/components/show/rules-sheet';
import { StandingsBoard } from '@/components/show/standings-board';
import { Button } from '@/components/ui/button';
import { Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { DeskBodySkeleton } from '@/components/ui/page-skeletons';
import { SeatCamera } from '@/components/video/seat-camera';
import { cn } from '@/lib/cn';
import { toast } from '@/components/ui/toast';
import { playSound } from '@/lib/sound';
import { useLive } from '@/lib/live';
import { useMarketCandlesQuery } from '@/store/api';
import { invitePosition, showPosition } from '@/lib/show-clock';
import type { InviteView } from '../guest-pass';
import { LeaveButton } from '../guest-pass';
import { VenueFrame } from '../venue/venue-frame';
import { withHistory } from './candles';
import { DeskTabs } from './desk-panels';
import { ChartToolbar, foldCandles, MarketBar, TIMEFRAMES, type TimeframeId } from './market-bar';
import { ChartHandle, PriceChart, useChartHeight } from './price-chart';
import { ClosingCountdown, ResultModal } from './round-timer';
import { AccountBlock, BoutBlock, TicketBlock } from './trade-panel';

type DeskTab = 'terminal' | 'show' | 'activity' | 'seat';

/** `host`: a host who plays (C-01) trades from their console: no Leave (they run the show). Their camera is the console's
 *  own, shown on the desk because the terminal covers the dock. `onBack` returns to the console. */
/* md and up (768px): which desk layout to mount; null before hydration, when both render and CSS picks one */
const WIDE = '(min-width: 768px)';
function useWide(): boolean | null {
  return useSyncExternalStore(
    (on) => {
      const q = window.matchMedia(WIDE);
      q.addEventListener('change', on);
      return () => q.removeEventListener('change', on);
    },
    () => window.matchMedia(WIDE).matches,
    () => null,
  );
}

export function TraderDesk({ v, token, host }: { v: InviteView; token: string; host?: { onBack: () => void } }) {
  const { live, send, focus } = useLive(v.room.id, v.seatToken ?? null);
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<DeskTab>('terminal');
  const [rules, setRules] = useState(false);
  const wide = useWide();
  const [sym, setSym] = useState<string | null>(null);
  /* 1 minute first: it has the recorded history behind it (5 s and 15 s are this session's own) */
  const [tf, setTf] = useState<TimeframeId>('1m');
  const chartH = useChartHeight();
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
  /* the server sends the market on screen at full speed, with its hour of candles; the other markets' prices only while
     the market list is open */
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => {
    if (market?.sym) focus(market.sym, listOpen);
  }, [market?.sym, listOpen, focus]);
  const trades = useMemo(
    () => (live.account?.trades ?? []).filter((t) => t.sym === market?.sym),
    [live.account, market?.sym],
  );
  /* the chart: this session's candles, and for 1 m and 5 m the history the server recorded before them. Until the
     history is in, the chart shows a skeleton (it never draws the session and then jumps when the history comes). */
  const longTf = tf === '1m' || tf === '5m';
  /* rehearsal prices are not the live book, so the recorded book is not this chart */
  const rehearsal = market?.status === 'rehearsal';
  const past = useMarketCandlesQuery(
    { sym: market?.sym ?? '', tf: tf === '5m' ? '5m' : '1m' },
    /* read again every minute: the session keeps only its latest hour, so a history read once would leave a hole between
       the two on a desk left open longer, and the chart (which draws no gaps in time) would join them as a false jump */
    { skip: !market?.sym || !longTf || rehearsal, pollingInterval: 60_000 },
  );
  const session = useMemo(
    () => foldCandles(market?.candles ?? [], TIMEFRAMES.find((t) => t.id === tf)!.ms),
    [market?.candles, tf],
  );
  const candles = useMemo(() => {
    if (!longTf || rehearsal) return session;
    if (past.isLoading) return [];
    /* the recorded minutes as they are; from the latest one on, the session's own bars (its first minute may have
       started part-way, so it never replaces a whole recorded one before that) */
    return withHistory(session, past.data ?? [], false);
  }, [longTf, rehearsal, past.isLoading, past.data, session]);
  /* where the chart's candles start, said over it when only this session is drawn */
  const since =
    !longTf || rehearsal || !past.data?.length
      ? market?.candles[0]
        ? `This session · since ${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(market.candles[0].t)}`
        : null
      : null;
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
      <div className="flex items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Mark size={26} />
          <span className="hidden font-display text-[15px] font-bold sm:inline">CALLOUT</span>
          {/* a phone has no room for the name beside the status, the seat and Leave: it is on the Show tab */}
          <span className="ed-label-mono hidden truncate text-ink-300 sm:inline">{v.room.name}</span>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:flex-wrap sm:gap-2">
          <ConnectionPill status={live.status} />
          {seat && <Pill tone="signal">Seat {seat}</Pill>}
          <Button size="sm" className="max-sm:hidden" onClick={() => setRules(true)}>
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
  /* the market, its toolbar and the chart; the tabs under them (positions, fills, standings) are their own block, so a phone
     can put the order ticket between the chart and the tabs */
  const marketBlock = isPaper ? (
    <>
      <MarketBar
        markets={markets}
        market={market}
        onPick={setSym}
        onListOpen={setListOpen}
        paper={isPaper}
        account={live.account}
      />
      <ChartToolbar tf={tf} onTf={setTf} last={candles.at(-1) ?? null} />
      <div>
        <div
          className="overflow-hidden rounded-t-card border border-ink-700 bg-ink-950"
          style={{ height: chartH.height }}
        >
          {market ? (
            <PriceChart
              key={`${market.sym}-${tf}`}
              candles={candles}
              trades={trades}
              tf={tf}
              label={`${market.sym} price chart`}
              note={since}
            />
          ) : (
            <Skeleton className="size-full rounded-none" />
          )}
        </div>
        <ChartHandle h={chartH} />
      </div>
    </>
  ) : null;
  const tabsBlock = isPaper ? (
    <DeskTabs account={live.account} market={market} standings={live.standings} seat={seat} send={send} />
  ) : null;
  const terminal = isPaper ? (
    <div className="dk min-w-0 gap-4">
      {marketBlock}
      {tabsBlock}
    </div>
  ) : v.room.play === 'canvas' ? (
    <VenueFrame v={v} token={token} live={live} />
  ) : (
    <Notice title="Open Floor">
      Trade on your own exchange account and share your screen with the host from the Seat panel. Only verified fills
      count.
    </Notice>
  );

  const bout = (
    <BoutBlock
      pos={pos}
      clock={live.clock}
      offset={live.offset}
      account={live.account}
      standings={live.standings}
      seat={seat}
    />
  );
  const controls = isPaper && (
    <>
      <TicketBlock market={market} account={live.account} tradingOpen={tradingOpen} closedWhy={closedWhy} send={send} />
      <AccountBlock account={live.account} />
    </>
  );
  const showCol = (
    <div className="dk">
      {bout}
      {controls}
    </div>
  );

  /* their camera, with the on-air mark on the picture itself. On a desktop it sits under the ticket and the account
     (trading comes first; the user, 18 Oct); on a phone it is on the Seat tab (the standing is already in the bout card, so it is not repeated here) */
  const media = (
    <div className="flex flex-col gap-4">
      {host ? (
        <HostDeskCamera name={v.pass.name} seat={seat} onAir={onAir} />
      ) : (
        !v.duel && <SeatCamera name={v.pass.name} seat={seat} onAir={onAir} />
      )}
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
          to see other functionalities as screens"). On a desktop the terminal screen also holds the timer, then the
          ticket and the account, then the camera. */}
      <main id="main" className="flex flex-1 flex-col gap-4 p-3 pb-28 md:p-4 md:pb-28">
        {tab === 'terminal' && isPaper && !live.account && <DeskBodySkeleton />}
        {tab === 'terminal' && !(isPaper && !live.account) && (
          <>
            {isPaper ? (
              <>
                {wide !== false && (
                  <div className="hidden gap-4 md:grid md:grid-cols-[minmax(0,1fr)_400px]">
                    {terminal}
                    <div className="flex flex-col gap-4">
                      <div className="dk">{bout}</div>
                      <div className="dk">{controls}</div>
                      {media}
                    </div>
                  </div>
                )}
                {/* a phone, top to bottom: the timer and the realised and unrealised card, the market's price, the chart, then the
                    order ticket and the account, then the positions, fills and standings */}
                {wide !== true && (
                  <div className="md:hidden">
                    <div className="dk min-w-0 gap-4">
                      {bout}
                      {marketBlock}
                      {controls}
                      {tabsBlock}
                    </div>
                  </div>
                )}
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
            {media}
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
        facts={{
          room: v.room,
          venue: v.venue ? { name: v.venue.name, startBalance: v.venue.start } : null,
          bout: !!v.room.bout,
        }}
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
