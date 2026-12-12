'use client';
import { Fragment, useEffect, useRef } from 'react';
import { fmt, sgnPct } from '../core/format';
import { chgOf } from '../core/market';
import { ST } from '../core/state';
import {
  ACATS, ASSETS_UI, acatLabel, assetMarkets, assetRows, assetSoon, pickAsset, pickMarket, setAssetCat, setAssetQuery, toggleCoin,
  type MarketTab,
} from '../core/ticket';
import { SEAMS } from '../seams';
import { readList } from '../core/trade';
import { useBus } from '../react/hooks';
import { CoinDot } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';

const ROW = { flex: 1, gap: 12 };

/** Whose prices a tab shows, said under its list. Nigerian prices are in naira and about 30 minutes behind NGX. */
const CREDIT: Record<'crypto' | MarketTab, string> = {
  crypto: 'Data by Phoenix',
  tok: 'Data by CoinGecko · practice: no Edge',
  eq: 'Data by CoinGecko · practice: no Edge',
  cmd: 'Data by CoinGecko · practice: no Edge',
  rwa: 'Data by CoinGecko · practice: no Edge',
  ai: 'Data by CoinGecko · practice: no Edge',
  meme: 'Data by CoinGecko · practice: no Edge',
  ng: 'Data by NGX · prices in naira (₦), about 30 minutes behind · practice: no Edge',
};

/**
 * A tab of tradable markets: one row per pair of that tab that matches the search, the coins you follow first. Perps
 * reads `BTC/USDT`; the other tabs (main app: priced by CoinGecko, practice only) read the symbol alone.
 */
function MarketRows({ tab }: { tab: 'crypto' | MarketTab }) {
  const rows = assetRows(ASSETS_UI.q, tab);
  if (!rows.length) return tab === 'crypto' ? <div className="empty">No asset matches that.</div> : <SoonRows k={tab} />;
  return (
    <>
      {rows.map((p) => {
        const ch = chgOf(p), n = readList(p).length, fav = ST.coins.has(p.s);
        return (
          <div className={'arow ' + (p === ST.pair ? 'sel' : '')} key={p.s}>
            <button className="row" data-p={p.s} style={ROW} onClick={() => pickAsset(p)}>
              <CoinDot pair={p} />
              <span className="m"><b>{tab === 'crypto' ? `${p.s}/USDT` : p.s}</b><small>{p.name}{p.open === false ? ' · closing only' : null}{n ? <> · <span className="acn">{n} call{n > 1 ? 's' : ''}</span></> : null}</small></span>
              <span className="r">{tab === 'ng' ? '₦' : null}{fmt(p.price)}<small className={ch >= 0 ? 'up' : 'dn'}>{sgnPct(ch)}</small></span>
            </button>
            <button className={'st ' + (fav ? 'on' : '')} data-f={p.s} aria-label="Follow" onClick={() => toggleCoin(p.s)}><Icon name="star" size={18} /></button>
          </div>
        );
      })}
      {SEAMS.market ? <div className="as-credit">{CREDIT[tab]}</div> : null}
    </>
  );
}

/** The predictions tab: the open prediction markets of the Live shows. A tap opens that show's chat in Live. */
function PredictionRows() {
  useBus('chat');
  /* main app: the open questions are read again each time the tab opens */
  useEffect(() => { SEAMS.predict?.refresh(); }, []);
  const M = assetMarkets();
  if (!M.length) return <div className="empty">{ASSETS_UI.q.trim() ? 'No open market matches that.' : SEAMS.predict ? 'No open predictions right now. They open with each round of a Live show, and on the big markets through the day.' : 'No open prediction markets right now. They open during Live shows.'}</div>;
  /* main app: grouped as on the server's list: on a show now, on a market, on a call */
  const groups: [string, typeof M][] = SEAMS.predict
    ? [['Live now', M.filter((m) => m.sh)], ['Markets', M.filter((m) => !m.sh && m.kind !== 'call')], ['Calls', M.filter((m) => !m.sh && m.kind === 'call')]]
    : [['', M]];
  return (
    <>
      {groups.filter(([, L]) => L.length).map(([h, L]) => (
        <Fragment key={h}>
          {h ? <div className="h-sec">{h}</div> : null}
          {L.map((m) => {
            const y = Math.round(m.yes / (m.yes + m.no) * 100);
            return (
              <div className="arow" key={m.id}>
                <button className="row" data-m={m.id} style={ROW} onClick={() => pickMarket(m)}>
                  <span className="dot pr"><Icon name="predict" size={14} /></span>
                  <span className="m"><b>{m.q}</b><small>{m.sh ? `${m.sh.cfg.title} · in Live` : m.pm?.sym ?? 'Market'} · {m.pm?.currency === 'usdc' ? 'USDC, real money' : 'Coins, not money'}</small></span>
                  <span className="r">{y}¢<small>yes</small></span>
                </button>
              </div>
            );
          })}
        </Fragment>
      ))}
    </>
  );
}

/** A tab with no markets yet: its kinds named, greyed out, not connected yet. */
function SoonRows({ k }: { k: MarketTab }) {
  return (
    <>
      {assetSoon(k).map((n) => (
        <div className="arow soon" key={n}>
          <span className="row" style={ROW}><span className="dot">{n[0]}</span><span className="m"><b>{n}</b><small>Not connected yet</small></span></span>
        </div>
      ))}
      <div className="empty">{acatLabel(k)} will trade here once they are connected.</div>
    </>
  );
}

/** Everything inside the sheet. Mounted each time the sheet opens. */
function AssetsBody() {
  useBus('assets');
  const tabs = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), first = useRef(true);
  const U = ASSETS_UI, cat = U.cat;
  /* every new list starts at the top */
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [U.v]);
  /* the pill under the tabs: placed without a transition when the sheet opens, sliding when a tab is tapped */
  useEffect(() => {
    const pill = (sm: boolean): void => {
      const T = tabs.current;
      if (!T) return;
      const b = T.querySelector<HTMLElement>('button.on'), pi = T.querySelector<HTMLElement>('.dzt-pill');
      if (!b || !pi) return;
      pi.style.transition = sm ? '' : 'none';
      pi.style.width = b.offsetWidth + 'px';
      pi.style.transform = `translateX(${b.offsetLeft}px)`;
      T.scrollTo({ left: b.offsetLeft - (T.clientWidth - b.offsetWidth) / 2, behavior: sm ? 'smooth' : 'auto' });
    };
    if (!first.current) { pill(true); return; }
    first.current = false;
    const id = requestAnimationFrame(() => pill(false));
    return () => cancelAnimationFrame(id);
  }, [cat]);
  return (
    <>
      <SheetHead title="Markets" />
      <div className="dzt as-t" id="asT" ref={tabs}>
        <i className="dzt-pill" />
        {ACATS.map(([k, l]) => <button key={k} className={k === cat ? 'on' : ''} data-ac={k} onClick={() => setAssetCat(k)}>{l}</button>)}
      </div>
      <div className="search" id="asS">
        <Icon name="search" size={18} />
        <input id="asQ" placeholder={'Search ' + acatLabel(cat).toLowerCase()} autoComplete="off" value={U.q} onChange={(e) => setAssetQuery(e.target.value)} />
      </div>
      <div id="asL" ref={list}>
        {cat === 'pred' ? <PredictionRows /> : <MarketRows tab={cat} />}
      </div>
    </>
  );
}

/**
 * The markets sheet (`#shAssets`, a fixed-height sheet): category tabs (`[data-ac]`: Perps, Predictions, Equities,
 * Commodities, RWA, AI, Memes), a search box (`#asQ`) and the list (`#asL`). Crypto rows (`.row[data-p]`) show the coin, its
 * name and open calls, price and change, with a follow star (`.st[data-f]`); a tap puts that market on the Trade
 * chart. Prediction rows open the show's chat in Live. The other categories are listed as "not connected yet".
 * Open it with `openAssets()` from core/ticket.
 * Prototype: `openAssets()` in ui2.js. Events: ui (through `Sheet`), assets.
 */
export function AssetsSheet() {
  return <Sheet id="shAssets"><AssetsBody /></Sheet>;
}
