'use client';
// The You screen with our server (Daniel, 29 Nov 2026): three tabs, everything that was behind chips and sheets on the
// page itself, grouped by what it is about, no tabs inside tabs, no modals:
//   Trading  your positions and your history
//   Skill    your Rating, your calls, and who and what you follow
//   Bouts    the season, your bouts and results
//   Coins    your coins, the daily bonus, the stake, what to spend them on, and where they went
// His lists are reused as they are; the Rating, Season and Coins sections are his sheets' contents, laid out inline.
import { SHOP, WAL, buy, cSgn, cf, claimDaily, dailyAmt, dailyDone, setBoutStake } from '../core/coins';
import { EDGE, edgeCls, edgeFmt, edgeSum } from '../core/edge';
import { agoTxt } from '../core/format';
import { RATE, rFmt, rateRank, rateWhy, ratingOf } from '../core/rating';
import { openBoards, seasonNow, seasonPtsYou, seasonRank } from '../core/season';
import { ST } from '../core/state';
import { YOU, setYouTab, type YouTab } from '../core/you';
import { useBus } from '../react/hooks';
import { SEAMS } from '../seams';
import { Icon } from '../ui/Icon';
import { BoutsTab } from './BoutsTab';
import { HistoryList } from './HistoryList';
import { LibraryList } from './LibraryList';
import { PositionRow } from './PositionRow';
import { YourCalls } from './YourCalls';

export type MeTab = 'trading' | 'skill' | 'bouts' | 'coins';
/** which tab his You state (and the address) points at */
export const meTabOf = (t: YouTab): MeTab => (t === 'bouts' ? 'bouts' : t === 'coins' ? 'coins' : t === 'calls' || t === 'lib' ? 'skill' : 'trading');
export const ME_TABS: [MeTab, string][] = [['trading', 'Trading'], ['skill', 'Skill'], ['bouts', 'Bouts'], ['coins', 'Coins']];
const TAB_STATE: Record<MeTab, YouTab> = { trading: 'pos', skill: 'calls', bouts: 'bouts', coins: 'coins' };
export const openMeTab = (t: MeTab): void => setYouTab(meTabOf(YOU.tab) === t ? YOU.tab : TAB_STATE[t]);

/** One box of information; `full` spans both columns */
const Sec = ({ title, full, children }: { title: string; full?: boolean; children: React.ReactNode }) => (
  <section className={'mesec' + (full ? ' full' : '')}><div className="h-sec">{title}</div>{children}</section>
);

/** Your Rating, inline: the number, where you stand, today's Edge, and what settled */
function RatingSection() {
  useBus('closed', 'callClosed', 'bout');
  const s = edgeSum(), R = ratingOf('you'), rk = rateRank('you'), L = EDGE.log.slice(0, 5);
  const f = (Math.min(R.days, RATE.minDays) / RATE.minDays) * 100;
  return (
    <Sec title="Your Rating">
      <div className="eg-top">
        <div className={'eg-big ' + (R.ranked ? 'up' : 'off')}>{R.ranked ? rFmt(R.r) : 'Unranked'}</div>
        <div className="eg-side"><span>{R.ranked && rk ? <><b>#{rk}</b> on the Skill board</> : rateWhy(R)}</span></div>
      </div>
      {R.ranked ? null : (
        <>
          <div className="rt-prog"><i style={{ width: f + '%' }} /></div>
          <div className="rt-pl"><span>{R.days} of {RATE.minDays} active days</span><span>Rating {rFmt(R.r)}</span></div>
        </>
      )}
      <div className="eg-side rt-today"><span>Average day Edge <b className={R.avg == null ? '' : edgeCls(Math.round(R.avg))}>{rFmt(R.avg)}</b></span><span>Calls today <b>{s.calls} of {EDGE.cap}</b></span><span>Bouts today <b>{s.bouts} of {EDGE.cap}</b></span></div>
      {L.map((x, i) => (
        <div className="crow" key={i}>
          <span className={'g ' + (x.edge > 0 ? 'ok' : x.edge < 0 ? 'no' : '')}><Icon name={x.k === 'bout' ? 'trophy' : x.edge > 0 ? 'check' : 'x'} size={14} /></span>
          <span className="m"><b>{x.title}</b><small>{x.sub} · {agoTxt(Date.now() - x.t)}{x.scored ? '' : ' · practice'}</small></span>
          <span className={'r eg-v ' + edgeCls(x.edge)}>{edgeFmt(x.edge)}</span>
        </div>
      ))}
      <p className="w-txt rt-note">Each settled call, trade and bout is an Edge. Each day counts once; ranked after {RATE.minDays} active days.</p>
    </Sec>
  );
}

function Positions() {
  return ST.positions.length ? <>{ST.positions.map((p) => <PositionRow key={p.id} pos={p} />)}</> : <div className="empty">No live trades. Copy a call from the Feed, or open one on Trade.</div>;
}

export function TradingPanel() {
  useBus('pos', 'closed', 'you');
  return (
    <>
      <Sec title={`Positions · ${ST.positions.length} live`}><Positions /></Sec>
      <Sec title="History"><HistoryList /></Sec>
    </>
  );
}

export function SkillPanel() {
  useBus('callClosed', 'post', 'you');
  return (
    <>
      <RatingSection />
      <Sec title="Your calls"><YourCalls /></Sec>
      <section className="mesec full"><LibraryList /></section>
    </>
  );
}

/** The season, inline: where you stand, and the way to the boards */
function SeasonSection() {
  useBus('closed', 'callClosed', 'bout', 'you');
  const S = seasonNow(), rk = seasonRank();
  return (
    <Sec title="Season" full>
      <div className="crow">
        <span className="m"><b>{seasonPtsYou().toLocaleString('en-US')} points · {rk > 0 ? '#' + rk : 'unranked'}</b><small>{S.n > 0 ? `Season ${S.n} · week ${S.week} of 6 · ${S.left} day${S.left > 1 ? 's' : ''} left` : 'No season running'}</small></span>
        <button className="btn sm ghost" id="meBoards" onClick={() => openBoards('season')}>Boards</button>
      </div>
    </Sec>
  );
}

export function BoutsPanel() {
  return (
    <>
      <SeasonSection />
      <Sec title="Your bouts" full><BoutsTab /></Sec>
    </>
  );
}

const STAKES = [100, 250, 500, 1000];

export function CoinsPanel() {
  useBus('coins', 'bout');
  const H = WAL.held, d = dailyDone(), above = ST.pts >= WAL.ceil, log = WAL.log.filter((x) => !x.silent);
  return (
    <>
      <Sec title="Coins">
        {/* the balance is in the header above: it is not shown a second time here */}
        {H ? <div className="w-top"><span className="w-held">{cf(H.net)} held in {H.sh.cfg.title}</span></div> : null}
        <div className={'w-daily ' + (d || above ? 'done' : '')}>
          <span className="m">
            <b>Daily bonus{d ? ' taken' : ''}</b>
            <small>{above ? `Paused above ${cf(WAL.ceil)} coins` : d ? `${WAL.streak} day streak · back tomorrow` : `Day ${WAL.streak + 1} · up to 300`}</small>
          </span>
          {d || above ? null : <button className="btn sm" id="wDaily" onClick={() => claimDaily()}>+{dailyAmt()}</button>}
        </div>
        <p className="w-txt">Practice money is a free $10,000 to trade. It is not coins.</p>
      </Sec>
      <Sec title="Bout stake">
        <div className="seg w-stk">{STAKES.map((v) => <button key={v} className={v === WAL.stake ? 'on' : ''} data-ws={v} onClick={() => setBoutStake(v)}>{cf(v)}</button>)}</div>
        <p className="w-txt">Paid back moved by your Edge. Solo takes none.</p>
      </Sec>
      <Sec title="Spend">
        {SHOP.filter((x) => !x.later).map((x) => (
          <div className={'crow w-item' + (x.k === 'solo' ? ' desk-only' : '')} key={x.k}>
            <span className="m"><b>{x.n}</b><small>{cf(x.p)} coins{WAL.owned[x.k] ? ` · you have ${WAL.owned[x.k]}` : ''}</small></span>
            <button className="btn sm ghost" data-buy={x.k} onClick={() => buy(x.k)}>Buy</button>
          </div>
        ))}
      </Sec>
      <Sec title="Activity">
        {log.length ? log.slice(0, 14).map((x, i) => (
          <div className="crow" key={i}>
            <span className="m"><b>{x.label}</b><small>{agoTxt(Date.now() - x.t)}</small></span>
            <span className={'r w-v ' + (x.amt > 0 ? 'up' : 'dn')}>{cSgn(x.amt)}</span>
          </div>
        )) : <div className="empty">Nothing yet.</div>}
      </Sec>
    </>
  );
}

/** The three tabs and the one panel shown (our server only) */
export function MePanels() {
  useBus('you');
  void SEAMS;
  const cur = meTabOf(YOU.tab);
  return (
    <>
      <div className="seg yseg">{ME_TABS.map(([k, l]) => <button key={k} className={k === cur ? 'on' : ''} data-t={k} onClick={() => openMeTab(k)}>{l}</button>)}</div>
      <div className="ytab">{cur === 'trading' ? <TradingPanel /> : cur === 'skill' ? <SkillPanel /> : cur === 'bouts' ? <BoutsPanel /> : <CoinsPanel />}</div>
    </>
  );
}
