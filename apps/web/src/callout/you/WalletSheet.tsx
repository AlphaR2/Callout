'use client';
import { useState } from 'react';
import { SHOP, WAL, buy, cSgn, cf, claimDaily, dailyAmt, dailyDone, roomPool, setBoutStake } from '../core/coins';
import { agoTxt } from '../core/format';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import { Sheet, SheetHead } from '../ui/Sheet';
import { SEAMS } from '../seams';

/** The stakes a bout can take. */
const STAKES = [100, 250, 500, 1000];

/** The inside of the wallet sheet. Only mounted while the sheet is open. */
function WalletBody() {
  useBus('coins', 'bout');
  /* our server (29 Nov 2026): three tabs, a line of words each, instead of one long scroll (docs/CALLOUT.md) */
  const [tab, setTab] = useState<'wallet' | 'spend' | 'activity'>('wallet');
  if (SEAMS.points) return <WalletTabs tab={tab} setTab={setTab} />;
  const H = WAL.held, d = dailyDone(), above = ST.pts >= WAL.ceil, log = WAL.log.filter((x) => !x.silent);
  return (
    <>
      <SheetHead title="Coins" sub="Your wallet · never ranks anyone" />
      {SEAMS.points && (
        <div className="w-what">
          <p><b>Coins</b> are what you win, stake and spend: bouts, the daily bonus and the shop. They are the only balance that is yours.</p>
          <p><b>Practice account</b> is a $10,000 you trade with. It is not money and costs you nothing; reset it any time. In a bout every round starts with a fresh $10,000, and your Edge on it moves your coins.</p>
        </div>
      )}
      <div className="w-top"><div className="w-big">{cf(ST.pts)}<small>coins</small></div>{H ? <span className="w-held">{cf(H.net)} held in {H.sh.cfg.title}</span> : null}</div>
      <div className={'w-daily ' + (d || above ? 'done' : '')}>
        <span className="m">
          <b>Daily bonus{d ? ' taken' : ''}</b>
          <small>{above ? `Free coins stop above ${cf(WAL.ceil)}. Spend or stake to get them back.` : d ? `Day ${WAL.streak - 1} streak. Back tomorrow for ${Math.min(300, 100 + 25 * (WAL.streak - 1))}.` : `Day ${WAL.streak} · grows to 300 by day 9`}</small>
        </span>
        {d || above ? null : <button className="btn sm" id="wDaily" onClick={() => claimDaily()}>+{dailyAmt()}</button>}
      </div>
      <div className="h-sec">Bout stake</div>
      <div className="seg w-stk">{STAKES.map((v) => <button key={v} className={v === WAL.stake ? 'on' : ''} data-ws={v} onClick={() => setBoutStake(v)}>{cf(v)}</button>)}</div>
      <p className="w-txt">Each bout takes this stake, burns 2%, and pays it back moved by your Edge: +50 Edge on 500 is +250. The room's prize of <b>{cf(roomPool())}</b> pays the seats that counted 60 / 30 / 10. It is sized by coins removed last week. Solo sessions take no stake.</p>
      <div className="h-sec">Spend</div>
      {SHOP.map((x) => (
        <div className="crow w-item" key={x.k}>
          <span className="m"><b>{x.n}</b><small>{x.later || `${cf(x.p)} coins${WAL.owned[x.k] ? ` · you have ${WAL.owned[x.k]}` : ''}`}</small></span>
          {x.later ? null : <button className="btn sm ghost" data-buy={x.k} onClick={() => buy(x.k)}>Buy</button>}
        </div>
      ))}
      <div className="h-sec">Activity</div>
      {log.length ? log.slice(0, 14).map((x, i) => (
        <div className="crow" key={i}>
          <span className="m"><b>{x.label}</b><small>{agoTxt(Date.now() - x.t)}</small></span>
          <span className={'r w-v ' + (x.amt > 0 ? 'up' : 'dn')}>{cSgn(x.amt)}</span>
        </div>
      )) : <div className="empty">Nothing yet.</div>}
      <div className="w-sum"><span>Burned so far <b>{cf(WAL.removed)}</b></span><span>Ceiling for free coins <b>{cf(WAL.ceil)}</b></span></div>
    </>
  );
}

/** The wallet with our server: Wallet (balance, daily bonus, stake), Spend, Activity. */
function WalletTabs({ tab, setTab }: { tab: 'wallet' | 'spend' | 'activity'; setTab: (t: 'wallet' | 'spend' | 'activity') => void }) {
  const H = WAL.held, d = dailyDone(), above = ST.pts >= WAL.ceil, log = WAL.log.filter((x) => !x.silent);
  return (
    <>
      <SheetHead title="Coins" sub="Yours to win, stake and spend" />
      <div className="seg w-tabs">
        {([['wallet', 'Wallet'], ['spend', 'Spend'], ['activity', 'Activity']] as const).map(([k, l]) => <button key={k} className={k === tab ? 'on' : ''} data-wt={k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'wallet' ? (
        <>
          <div className="w-top"><div className="w-big">{cf(ST.pts)}<small>coins</small></div>{H ? <span className="w-held">{cf(H.net)} held in {H.sh.cfg.title}</span> : null}</div>
          <div className={'w-daily ' + (d || above ? 'done' : '')}>
            <span className="m">
              <b>Daily bonus{d ? ' taken' : ''}</b>
              <small>{above ? `Paused above ${cf(WAL.ceil)} coins` : d ? `Day ${WAL.streak - 1} streak · back tomorrow` : `Day ${WAL.streak} · up to 300`}</small>
            </span>
            {d || above ? null : <button className="btn sm" id="wDaily" onClick={() => claimDaily()}>+{dailyAmt()}</button>}
          </div>
          <div className="h-sec">Bout stake</div>
          <div className="seg w-stk">{STAKES.map((v) => <button key={v} className={v === WAL.stake ? 'on' : ''} data-ws={v} onClick={() => setBoutStake(v)}>{cf(v)}</button>)}</div>
          <p className="w-txt">Paid back moved by your Edge. Solo takes none.</p>
          <p className="w-txt">Practice money is a free $10,000 to trade. It is not coins.</p>
        </>
      ) : tab === 'spend' ? (
        SHOP.map((x) => (
          <div className="crow w-item" key={x.k}>
            <span className="m"><b>{x.n}</b><small>{x.later || `${cf(x.p)} coins${WAL.owned[x.k] ? ` · you have ${WAL.owned[x.k]}` : ''}`}</small></span>
            {x.later ? null : <button className="btn sm ghost" data-buy={x.k} onClick={() => buy(x.k)}>Buy</button>}
          </div>
        ))
      ) : (
        <>
          {log.length ? log.slice(0, 14).map((x, i) => (
            <div className="crow" key={i}>
              <span className="m"><b>{x.label}</b><small>{agoTxt(Date.now() - x.t)}</small></span>
              <span className={'r w-v ' + (x.amt > 0 ? 'up' : 'dn')}>{cSgn(x.amt)}</span>
            </div>
          )) : <div className="empty">Nothing yet.</div>}
          <div className="w-sum"><span>Burned so far <b>{cf(WAL.removed)}</b></span></div>
        </>
      )}
    </>
  );
}

/**
 * The wallet sheet (`#shWallet`): your coin balance and any stake held in a bout, the daily bonus, the stake each
 * bout takes (100 / 250 / 500 / 1,000) with how it pays, things to spend coins on, the last fourteen movements,
 * and how much has been burned. Open it with `openWallet()` from core/coins.
 * Prototype: `walHTML()`, `openWallet()`, `walBind()`, `walPaint()` in coins.js. Events: coins, bout.
 */
export function WalletSheet() {
  return <Sheet id="shWallet"><WalletBody /></Sheet>;
}
