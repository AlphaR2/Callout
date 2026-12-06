// The market page behind Zuby's button on Trade (December batch): one market's sections from our server
// (GET /v1/markets/:sym/desk), each a row with its one plain line; tapping a row opens that section in place, with a
// back arrow. "Ask Zuby" opens the existing Zuby panel. A Trade button is pinned at the bottom of every view and opens
// his ticket on this market. Drawn inside his sheet (`shDesk`, a bottom sheet on the phone and a centred dialog when
// wide), with his row and section styles. Read only: nothing here decides anything.
import { marketDeskView, type DeskSection, type MarketDeskView } from '@earnduel/contract';
import { useEffect, useState, type ReactNode } from 'react';
import { emit } from '@/callout/core/bus';
import { fmt } from '@/callout/core/format';
import { ST } from '@/callout/core/state';
import { openTicket, setAssetCat } from '@/callout/core/ticket';
import { callBySid } from './calls';
import { pmOpen } from './predict';
import { playCall } from '@/callout/core/trade';
import { closeSheets, openSheet, zuby } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import { Icon } from '@/callout/ui/Icon';
import { SheetHead } from '@/callout/ui/Sheet';

export interface DeskDeps {
  api: string;
  fetch?: typeof fetch;
}

type Id = DeskSection['id'] | 'ask';

/** the name of each section in the list, in his words */
export const DESK_TITLE: Record<Id, string> = {
  business: 'Business',
  holders: 'Holders',
  pools: 'Pools',
  funding: 'Funding and open interest',
  news: 'News',
  range: 'Zuby’s range',
  predictions: 'Predictions',
  calls: 'Calls',
  ask: 'Ask Zuby',
};
const ICON: Record<Id, string> = {
  business: 'info',
  holders: 'layers',
  pools: 'ticker',
  funding: 'board',
  news: 'text',
  range: 'eye',
  predictions: 'predict',
  calls: 'calls',
  ask: 'agent',
};

/* ------------------------------------------------------------------ figures */

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
/** $1.2M, $830K, −$90.4M, or a dash */
export const usd = (v: number | null | undefined): string =>
  v == null ? '—' : (v < 0 ? '−$' : '$') + compact.format(Math.abs(v));
/** +2.4%, −0.8%, or a dash */
export const pct = (v: number | null | undefined, dp = 1): string =>
  v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(dp) + '%';
const plain = (v: number | null | undefined): string => (v == null ? '—' : compact.format(v));
const addr = (a: string): string => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
const tone = (v: number | null | undefined): string => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'dn');
/** a day, a week and a month of a dollar figure (fees, revenue) */
type Money = { d1: number | null; d7: number | null; d30: number | null };
const days = (x: Money) => [
  { l: '1d', v: usd(x.d1) },
  { l: '7d', v: usd(x.d7) },
  { l: '30d', v: usd(x.d30) },
];
/** fees or revenue worth a row: some period earned something (a chain with none reads as $0 everywhere, so it is left out) */
const earns = (x: Money | null): x is Money => !!x && [x.d1, x.d7, x.d30].some((v) => v != null && v > 0);
const ago = (at: number): string => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

/** a row of label and value, in his `.crow` look */
function Fact({ k, v, t }: { k: string; v: ReactNode; t?: string }) {
  return (
    <div className="crow co-desk-fact">
      <span className="m">
        <small>{k}</small>
      </span>
      <span className={'r ' + (t ?? '')}>{v}</span>
    </div>
  );
}

/** several figures on one row, each with its own short label: "24h +1.2%  7d −3.4%" */
function Parts({ p }: { p: { l: string; v: string; t?: string }[] }) {
  return (
    <span className="co-desk-parts">
      {p.map((x) => (
        <span key={x.l} className={x.t ?? ''}>
          <em>{x.l}</em>
          {x.v}
        </span>
      ))}
    </span>
  );
}

/** a share as a bar: buys against sells, long against short */
function Split({ a, al, bl }: { a: number; al: string; bl: string }) {
  const x = Math.max(0, Math.min(100, a));
  return (
    <div className="co-desk-split" role="img" aria-label={`${al} ${Math.round(x)}%, ${bl} ${Math.round(100 - x)}%`}>
      <div className="bar">
        <i className="up" style={{ width: x + '%' }} />
        <i className="dn" style={{ width: 100 - x + '%' }} />
      </div>
      <div className="lbl">
        <span className="up">
          {al} {Math.round(x)}%
        </span>
        <span className="dn">
          {bl} {Math.round(100 - x)}%
        </span>
      </div>
    </div>
  );
}

/** a small line of [time, value] points */
function Line({ pts, zero = false }: { pts: [number, number][]; zero?: boolean }) {
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  /* the zero line only when the figures cross it; otherwise the line would sit flat at one edge of an empty box */
  const cross = zero && y0 < 0 && y1 > 0;
  if (y1 === y0) y1 = y0 + 1;
  const X = (x: number) => ((x - x0) / Math.max(1, x1 - x0)) * 300;
  const Y = (y: number) => 52 - ((y - y0) / (y1 - y0)) * 48;
  return (
    <svg className="co-desk-line" viewBox="0 0 300 56" preserveAspectRatio="none" aria-hidden="true">
      {cross ? <line x1="0" x2="300" y1={Y(0)} y2={Y(0)} className="z" /> : null}
      <polyline points={pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')} />
    </svg>
  );
}

/* ------------------------------------------------------------------ the sections, opened */

function Business({ d }: { d: Extract<DeskSection, { id: 'business' }>['data'] }) {
  /* a long description folds to a few lines, so the figures are in view without scrolling */
  const [more, setMore] = useState(false);
  const long = (d.about?.length ?? 0) > 260;
  return (
    <>
      {d.about ? (
        <div className="co-desk-about">
          <p className={'co-desk-p' + (long && !more ? ' fold' : '')}>{d.about}</p>
          {long ? (
            <button className="co-desk-more" aria-expanded={more} onClick={() => setMore((x) => !x)}>
              {more ? 'Show less' : 'Read more'}
            </button>
          ) : null}
        </div>
      ) : null}
      {d.categories.length ? (
        <div className="co-desk-tags">
          {d.categories.slice(0, 6).map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      ) : null}
      <Fact k="Rank by size" v={d.rank == null ? '—' : '#' + d.rank} />
      <Fact k="Market value" v={usd(d.marketCap)} />
      <Fact k="Fully diluted" v={usd(d.fullyDiluted)} />
      <Fact k="Traded, 24h" v={usd(d.volume24)} />
      <Fact
        k="Change"
        v={
          <Parts
            p={[
              { l: '24h', v: pct(d.change24h), t: tone(d.change24h) },
              { l: '7d', v: pct(d.change7d), t: tone(d.change7d) },
              { l: '30d', v: pct(d.change30d), t: tone(d.change30d) },
            ]}
          />
        }
      />
      {d.valueLocked != null ? <Fact k="Value locked" v={usd(d.valueLocked)} /> : null}
      {earns(d.fees) ? <Fact k="Fees" v={<Parts p={days(d.fees)} />} /> : null}
      {earns(d.revenue) ? <Fact k="Revenue" v={<Parts p={days(d.revenue)} />} /> : null}
      {d.site ? (
        <a className="co-desk-link" href={d.site} target="_blank" rel="noreferrer noopener">
          {new URL(d.site).hostname.replace(/^www\./, '')} <Icon name="arrowRight" size={12} />
        </a>
      ) : null}
    </>
  );
}

function Holders({ d }: { d: Extract<DeskSection, { id: 'holders' }>['data'] }) {
  return (
    <>
      <Fact k="Holders" v={plain(d.count)} />
      <Fact
        k="Change"
        v={
          <Parts
            p={[
              { l: '24h', v: pct(d.change24hPct), t: tone(d.change24hPct) },
              { l: '7d', v: pct(d.change7dPct), t: tone(d.change7dPct) },
            ]}
          />
        }
      />
      {d.trend.length > 1 ? <Line pts={d.trend} /> : null}
      <Fact k="Largest ten hold" v={d.top10Pct == null ? '—' : d.top10Pct.toFixed(1) + '%'} />
      <Fact k="Top traders in profit" v={d.inProfitPct == null ? '—' : Math.round(d.inProfitPct) + '%'} />
      <Fact
        k="Smart money since yesterday"
        v={
          d.smartFlowUsd == null
            ? 'Building'
            : (d.smartFlowUsd >= 0 ? 'added ' : 'cut ') + usd(Math.abs(d.smartFlowUsd))
        }
        t={tone(d.smartFlowUsd)}
      />
      <Fact
        k="New money"
        v={d.newMoney == null ? 'Building' : `${d.newMoney.wallets} wallets · ${usd(d.newMoney.usd)}`}
      />
      {d.whales?.length ? (
        <>
          <div className="h-sec">Whale moves</div>
          {d.whales.slice(0, 6).map((w, i) => (
            <Fact key={i} k={addr(w.address)} v={`${w.side} ${usd(w.usd)}`} t={w.side === 'bought' ? 'up' : 'dn'} />
          ))}
        </>
      ) : null}
      {d.traders.length ? (
        <>
          <div className="h-sec">Top traders</div>
          {d.traders.slice(0, 8).map((x) => (
            <div className="crow co-desk-fact" key={x.address}>
              <span className="m">
                <b>{addr(x.address)}</b>
                <small>
                  bought {x.avgBuy == null ? '—' : fmt(x.avgBuy)} · sold {x.avgSell == null ? '—' : fmt(x.avgSell)}
                </small>
              </span>
              <span className="r co-desk-two">
                <b className={tone(x.realized)}>{usd(x.realized)}</b>
                <small className={tone(x.unrealized)}>open {usd(x.unrealized)}</small>
              </span>
            </div>
          ))}
        </>
      ) : null}
      {d.since == null ? (
        <p className="co-desk-note">Comparisons start a day after this market was first opened here.</p>
      ) : null}
    </>
  );
}

function Pools({ d }: { d: Extract<DeskSection, { id: 'pools' }>['data'] }) {
  return (
    <>
      {d.buyPct != null ? <Split a={d.buyPct} al="Buys" bl="Sells" /> : null}
      <Fact k="Trades, 24h" v={plain(d.buys + d.sells)} />
      <Fact
        k="Trades by side"
        v={
          <Parts
            p={[
              { l: 'buys', v: plain(d.buys), t: 'up' },
              { l: 'sells', v: plain(d.sells), t: 'dn' },
            ]}
          />
        }
      />
      <Fact
        k="Wallets"
        v={
          <Parts
            p={[
              { l: 'buyers', v: plain(d.buyers) },
              { l: 'sellers', v: plain(d.sellers) },
            ]}
          />
        }
      />
      <Fact k="Money in the pools" v={usd(d.liquidity)} />
      <Fact k="Traded in the pools, 24h" v={usd(d.volume24)} />
      <Fact k="Turnover (a day’s volume over the pools)" v={d.turnover == null ? '—' : d.turnover.toFixed(2) + '×'} />
      {d.perpVolume24 != null ? <Fact k="Perp volume, 24h" v={usd(d.perpVolume24)} /> : null}
      {d.spotVolume24 != null ? <Fact k="Spot volume everywhere, 24h" v={usd(d.spotVolume24)} /> : null}
      {d.top.length ? (
        <>
          <div className="h-sec">Largest pools</div>
          {d.top.slice(0, 5).map((p, i) => (
            <div className="crow co-desk-fact" key={i}>
              <span className="m">
                <b>{p.name}</b>
                <small>{p.dex ?? ''}</small>
              </span>
              <span className="r co-desk-two">
                <b>{usd(p.liquidity)}</b>
                <small>{usd(p.volume24)} a day</small>
              </span>
            </div>
          ))}
        </>
      ) : null}
    </>
  );
}

function Funding({ d }: { d: Extract<DeskSection, { id: 'funding' }>['data'] }) {
  return (
    <>
      <Fact k="Funding now, an hour" v={pct(d.hourPct, 4)} t={tone(-d.hourPct)} />
      <Fact
        k="Over time"
        v={
          <Parts
            p={[
              { l: '8h', v: pct(d.eightHourPct, 3) },
              { l: 'year', v: pct(d.yearPct, 1) },
            ]}
          />
        }
      />
      {d.history.length > 1 ? <Line pts={d.history} zero /> : null}
      <p className="co-desk-note">Positive: longs pay shorts. Negative: shorts pay longs.</p>
      <Fact k="Open interest" v={usd(d.openInterestUsd)} />
      <Fact k="Open interest change, 24h" v={pct(d.openInterestChange24hPct)} t={tone(d.openInterestChange24hPct)} />
      <Fact k="Volume, 24h" v={usd(d.volume24Usd)} />
    </>
  );
}

function News({ d }: { d: Extract<DeskSection, { id: 'news' }>['data'] }) {
  return (
    <>
      {d.notes.map((n, i) => (
        <div className="co-desk-note-card" key={'n' + i}>
          <b>{n.title}</b>
          <p>{n.text}</p>
          <small>{ago(n.at)}</small>
        </div>
      ))}
      {d.items.map((n, i) => (
        <a className="crow co-desk-news" key={i} href={n.url} target="_blank" rel="noreferrer noopener">
          <span className="m">
            <b>{n.title}</b>
            <small>
              {n.source ? n.source + ' · ' : ''}
              {ago(n.at)}
            </small>
          </span>
          <Icon name="arrowRight" size={14} />
        </a>
      ))}
    </>
  );
}

function Range({ d }: { d: Extract<DeskSection, { id: 'range' }>['data'] }) {
  const f = d.forecast;
  return (
    <>
      <Fact
        k={`Forecast, ${f.steps} × ${f.tf}`}
        v={(f.chg >= 0 ? 'rising ' : 'falling ') + pct(Math.abs(f.chg), 2).replace('+', '')}
        t={tone(f.chg)}
      />
      <Fact k="A typical move over that time" v={'±' + d.spreadPct.toFixed(2) + '%'} />
      <Fact
        k="Swings lately"
        v={
          d.againstUsual >= 1.25
            ? `wider than usual (${d.againstUsual.toFixed(1)}×)`
            : d.againstUsual <= 0.8
              ? `quieter than usual (${d.againstUsual.toFixed(1)}×)`
              : 'about usual'
        }
      />
      {d.levels.length ? (
        <>
          <div className="h-sec">Chance of touching</div>
          {d.levels.map((l, i) => (
            <Fact
              key={i}
              k={`${pct(l.pct)} · ${fmt(ST.pair.price * (1 + l.pct / 100))}`}
              v={Math.round(l.chance) + '%'}
              t={l.pct > 0 ? 'up' : 'dn'}
            />
          ))}
        </>
      ) : null}
      <p className="co-desk-note">From how it has been moving. Not advice.</p>
    </>
  );
}

function Predictions({ d }: { d: Extract<DeskSection, { id: 'predictions' }>['data'] }) {
  /* its card (lib/callout/predict.ts); one not listed here (USDC) opens the Predictions tab */
  const open = (id: string): void => {
    void pmOpen(id).then((ok) => {
      if (ok) return;
      setAssetCat('pred');
      openSheet('shAssets');
    });
  };
  return (
    <>
      {d.open.map((m) => (
        <button className="crow co-desk-pm" key={m.id} onClick={() => open(m.id)}>
          <span className="m">
            <b>{m.question}</b>
            <small>
              {m.currency === 'usdc' ? 'USDC' : 'Coins'} · closes {new Date(m.closesAt).toUTCString().slice(17, 22)} UTC
            </small>
          </span>
          <span className="r co-desk-two">
            <b>{Math.round(m.yes)}¢</b>
            <small>yes</small>
          </span>
        </button>
      ))}
    </>
  );
}

function Calls({ d }: { d: Extract<DeskSection, { id: 'calls' }>['data'] }) {
  return (
    <>
      {d.longPct != null ? <Split a={d.longPct} al="Long" bl="Short" /> : null}
      {d.calls.map((c) => (
        <button
          className="crow co-desk-pm"
          key={c.id}
          onClick={() => {
            const mine = callBySid(c.id);
            if (mine) playCall(mine);
          }}
        >
          <span className="m">
            <b>
              @{c.by.handle} · {c.side}
            </b>
            <small>
              {c.tf} · take {fmt(c.tp)} · stop {fmt(c.sl)}
            </small>
          </span>
          <span className="r co-desk-two">
            <b className={c.status === 'open' ? '' : tone(c.result)}>{c.status === 'open' ? 'open' : pct(c.result)}</b>
            <small>{c.listens} played</small>
          </span>
        </button>
      ))}
    </>
  );
}

function Detail({ s }: { s: DeskSection }) {
  switch (s.id) {
    case 'business':
      return <Business d={s.data} />;
    case 'holders':
      return <Holders d={s.data} />;
    case 'pools':
      return <Pools d={s.data} />;
    case 'funding':
      return <Funding d={s.data} />;
    case 'news':
      return <News d={s.data} />;
    case 'range':
      return <Range d={s.data} />;
    case 'predictions':
      return <Predictions d={s.data} />;
    case 'calls':
      return <Calls d={s.data} />;
  }
}

/* ------------------------------------------------------------------ the sheet */

/** while the page is read: the shape of the list to come, so the sheet never stands empty */
function Reading() {
  return (
    <div className="co-desk-list co-desk-wait" role="status" aria-label="Reading the market">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div className="crow co-desk-row" key={i} aria-hidden="true">
          <span className="dot" />
          <span className="m">
            <i className="bar b" />
            <i className="bar s" />
          </span>
        </div>
      ))}
    </div>
  );
}

type Load = { st: 'loading' } | { st: 'error' } | { st: 'ok'; v: MarketDeskView };

export function connectDesk(d: DeskDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  /* a page per market and timeframe, kept a minute (the server caches it too) */
  const cache = new Map<string, { at: number; v: MarketDeskView }>();

  async function load(sym: string, tf: string): Promise<MarketDeskView> {
    const k = sym + ':' + tf,
      hit = cache.get(k);
    if (hit && Date.now() - hit.at < 60_000) return hit.v;
    const r = await doFetch(`${api}/v1/markets/${encodeURIComponent(sym)}/desk?tf=${encodeURIComponent(tf)}`);
    if (!r.ok) throw new Error(String(r.status));
    const v = marketDeskView.parse(await r.json());
    cache.set(k, { at: Date.now(), v });
    return v;
  }

  function Desk({ sym, tf }: { sym: string; tf: string }) {
    /* each answer is kept with the request it answers, so a new market or timeframe reads as loading with no state set
       inside the effect; an open section belongs to its market too */
    const [n, setN] = useState(0);
    const at = `${sym}|${tf}`,
      k = `${at}|${n}`;
    const [got, setGot] = useState<{ k: string; r: Load } | null>(null);
    const [opened, setOpened] = useState<{ at: string; id: DeskSection['id'] } | null>(null);
    const s: Load = got && got.k === k ? got.r : { st: 'loading' };
    const open = opened && opened.at === at ? opened.id : null;
    const setOpen = (id: DeskSection['id'] | null): void => setOpened(id ? { at, id } : null);
    useEffect(() => {
      let live = true;
      load(sym, tf).then(
        (v) => live && setGot({ k, r: { st: 'ok', v } }),
        () => live && setGot({ k, r: { st: 'error' } }),
      );
      return () => {
        live = false;
      };
    }, [sym, tf, k]);
    const sec = s.st === 'ok' && open ? s.v.sections.find((x) => x.id === open) : undefined;
    const trade = (): void => openTicket({ pair: ST.pair, side: 'long' });
    const ask = (): void => {
      closeSheets();
      zuby(true);
      emit('zuby', true);
    };
    return (
      <div className="co-desk">
        {sec ? (
          <>
            <div className="grab" />
            <div className="sh-h co-desk-h">
              <button className="xb" aria-label="Back to the list" onClick={() => setOpen(null)}>
                <Icon name="back" size={16} />
              </button>
              <h2>
                {DESK_TITLE[sec.id]}
                <small>{sec.line}</small>
              </h2>
              <button className="xb" data-x="" aria-label="Close" onClick={closeSheets}>
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="co-desk-body co-desk-detail">
              <Detail s={sec} />
              {sec.credit ? <div className="as-credit">Data by {sec.credit}</div> : null}
            </div>
          </>
        ) : (
          <>
            <SheetHead title={sym} sub={`Zuby’s desk · ${tf}`} />
            <div className="co-desk-body">
              {s.st === 'loading' ? <Reading /> : null}
              {s.st === 'error' ? (
                <div className="empty">
                  Could not load this market.{' '}
                  <button className="btn quiet sm" onClick={() => setN((x) => x + 1)}>
                    Try again
                  </button>
                </div>
              ) : null}
              <div className="co-desk-list">
                {s.st === 'ok'
                  ? s.v.sections.map((x) => (
                      <button className="crow co-desk-row" key={x.id} onClick={() => setOpen(x.id)}>
                        <span className="dot">
                          <Icon name={ICON[x.id]} size={20} />
                        </span>
                        <span className="m">
                          <b>{DESK_TITLE[x.id]}</b>
                          <small>{x.line}</small>
                        </span>
                        <Icon name="chev" size={14} />
                      </button>
                    ))
                  : null}
                {/* everything waits together: Ask Zuby shows with the sections, not ahead of them */}
                {s.st === 'loading' ? null : (
                  <button className="crow co-desk-row" onClick={ask}>
                    <span className="dot k">
                      <Icon name="agent" size={20} />
                    </span>
                    <span className="m">
                      <b>{DESK_TITLE.ask}</b>
                      <small>Ask anything about {sym}</small>
                    </span>
                    <Icon name="chev" size={14} />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        <div className="co-desk-foot">
          <button className="btn" onClick={trade} disabled={ST.pair.open === false || (!sec && s.st === 'loading')}>
            {ST.pair.open === false ? 'Closing only' : `Trade ${sym}`}
          </button>
        </div>
      </div>
    );
  }

  SEAMS.desk = { render: (sym: string, tf: string): ReactNode => <Desk sym={sym} tf={tf} /> };
  return {
    stop() {
      SEAMS.desk = null;
    },
  };
}
