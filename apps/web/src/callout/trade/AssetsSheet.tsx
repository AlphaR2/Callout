'use client';
import { useEffect, useRef } from 'react';
import { fmt, sgnPct } from '../core/format';
import { chgOf } from '../core/market';
import { ST } from '../core/state';
import {
  ACATS, ASSETS_UI, acatLabel, assetMarkets, assetRows, assetSoon, pickAsset, pickMarket, setAssetCat, setAssetQuery, toggleCoin,
} from '../core/ticket';
import { readList } from '../core/trade';
import { useBus } from '../react/hooks';
import { CoinDot } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';

const ROW = { flex: 1, gap: 12 };

/** The crypto tab: one row per pair that matches the search, the coins you follow first. */
function CryptoRows() {
  const rows = assetRows();
  if (!rows.length) return <div className="empty">No asset matches that.</div>;
  return (
    <>
      {rows.map((p) => {
        const ch = chgOf(p), n = readList(p).length, fav = ST.coins.has(p.s);
        return (
          <div className={'arow ' + (p === ST.pair ? 'sel' : '')} key={p.s}>
            <button className="row" data-p={p.s} style={ROW} onClick={() => pickAsset(p)}>
              <CoinDot pair={p} />
              <span className="m"><b>{p.s}/USDT</b><small>{p.name}{n ? <> · <span className="acn">{n} call{n > 1 ? 's' : ''}</span></> : null}</small></span>
              <span className="r">{fmt(p.price)}<small className={ch >= 0 ? 'up' : 'dn'}>{sgnPct(ch)}</small></span>
            </button>
            <button className={'st ' + (fav ? 'on' : '')} data-f={p.s} aria-label="Follow" onClick={() => toggleCoin(p.s)}><Icon name="star" size={18} /></button>
          </div>
        );
      })}
    </>
  );
}

/** The predictions tab: the open prediction markets of the Live shows. A tap opens that show's chat in Live. */
function PredictionRows() {
  const M = assetMarkets();
  if (!M.length) return <div className="empty">{ASSETS_UI.q.trim() ? 'No open market matches that.' : 'No open prediction markets right now. They open during Live shows.'}</div>;
  return (
    <>
      {M.map((m) => {
        const y = Math.round(m.yes / (m.yes + m.no) * 100);
        return (
          <div className="arow" key={m.id}>
            <button className="row" data-m={m.id} style={ROW} onClick={() => pickMarket(m)}>
              <span className="dot pr"><Icon name="predict" size={14} /></span>
              <span className="m"><b>{m.q}</b><small>{m.sh.cfg.title} · in Live · points, not money</small></span>
              <span className="r">{y}¢<small>yes</small></span>
            </button>
          </div>
        );
      })}
    </>
  );
}

/** Equities, commodities and real-world assets: named, greyed out, not connected yet. */
function SoonRows({ k }: { k: 'eq' | 'cmd' | 'rwa' }) {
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
        {cat === 'crypto' ? <CryptoRows /> : cat === 'pred' ? <PredictionRows /> : <SoonRows k={cat} />}
      </div>
    </>
  );
}

/**
 * The markets sheet (`#shAssets`, a fixed-height sheet): category tabs (`[data-ac]`: Crypto, Predictions, Equities,
 * Commodities, RWA), a search box (`#asQ`) and the list (`#asL`). Crypto rows (`.row[data-p]`) show the coin, its
 * name and open calls, price and change, with a follow star (`.st[data-f]`); a tap puts that market on the Trade
 * chart. Prediction rows open the show's chat in Live. The other categories are listed as "not connected yet".
 * Open it with `openAssets()` from core/ticket.
 * Prototype: `openAssets()` in ui2.js. Events: ui (through `Sheet`), assets.
 */
export function AssetsSheet() {
  return <Sheet id="shAssets"><AssetsBody /></Sheet>;
}
