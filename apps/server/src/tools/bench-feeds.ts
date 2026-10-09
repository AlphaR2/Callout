// `pnpm bench:feeds`: measure the price feeds the paper engine could trade on, from where this runs (run it on the
// production host's shell to get the numbers that matter: latency depends on the region). Read-only; nothing is stored.
//
//   pnpm --filter @earnduel/server bench:feeds -- --seconds 30 --symbols nectarfi
//   options: --seconds N (default 30)   --symbols nectarfi | all | BTC,ETH,SOL,...   --providers phoenix,hyperliquid,pyth
//            --csv path (one row per provider and symbol)
//
// What it measures per provider (the book feeds use the same adapters the server would run, so a bug in an adapter shows
// up here): coverage (symbols that delivered a live book or price), time to the first message, updates per second,
// spread, depth (levels per side), the longest silence, and how far its mid is from the other providers' (basis points
// off the median of all providers). Pyth is an oracle (a price and a confidence, no order book) and is measured as the
// independent reference, with its publish lag.
import { writeFileSync } from 'node:fs';
import { PYTH_HERMES } from '@earnduel/paper';
import { hyperliquidFeed } from '../modules/feeds/hyperliquid';
import { type MarketFeed, phoenixFeed } from '../modules/feeds/phoenix';

/** the markets NectarFi's catalogue lists (their symbols, 9 Oct 2026) */
const NECTARFI =
  'AAPL AAVE ADA AMAT AMD AMZN ANSEM ARB ARM ASML AVAX AVGO BABA BNB BP BTC CBRS CHIP COIN CRCL CRV CRWD CRWV DELL DOGE ENA ETH FARTCOIN FET FIL GOOGL HOOD HYPE INTC IREN JTO JUP KBONK KPEPE KSHIB LINK LIT LLY LTC MEGA MET META MON MORPHO MRNA MRVL MSFT MSTR MU NBIS NEAR NET NFLX NVDA ONDO OPEN ORCL PLTR PONS PUMP QCOM QQQ RAY RENDER SKHY SKR SNDK SOL SPCX SPY STONK SUI TAO TRX TSLA TSM UNI VIRTUAL VVV WLD WTI XAG XAU XCU XLM XPL XRP ZEC ZRO'.split(
    ' ',
  );
const TOP20 = 'BTC ETH SOL XRP DOGE BNB AVAX LINK SUI HYPE NVDA TSLA AAPL MSFT AMZN GOOGL META COIN SPY QQQ'.split(' ');

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 ? (process.argv[i + 1] ?? d) : d;
};
const seconds = Number(arg('seconds', '30'));
const symArg = arg('symbols', 'top20');
const symbols =
  symArg === 'all' || symArg === 'nectarfi' ? NECTARFI : symArg === 'top20' ? TOP20 : symArg.toUpperCase().split(',');
const providers = arg('providers', 'phoenix,hyperliquid,pyth').split(',');
const csv = arg('csv', '');

interface Stat {
  first: number | null;
  books: number;
  trades: number;
  spreads: number[];
  bidLevels: number[];
  askLevels: number[];
  lastAt: number;
  maxGapMs: number;
  mid: number | null;
  /** pyth: how old the published price was when it arrived, ms */
  lagMs: number[];
}
const stats = new Map<string, Map<string, Stat>>();
const stat = (provider: string, sym: string): Stat => {
  let p = stats.get(provider);
  if (!p) stats.set(provider, (p = new Map()));
  let s = p.get(sym);
  if (!s)
    p.set(
      sym,
      (s = {
        first: null,
        books: 0,
        trades: 0,
        spreads: [],
        bidLevels: [],
        askLevels: [],
        lastAt: 0,
        maxGapMs: 0,
        mid: null,
        lagMs: [],
      }),
    );
  return s;
};
const t0 = Date.now();
const touch = (s: Stat, now: number) => {
  if (s.first == null) s.first = now - t0;
  if (s.lastAt) s.maxGapMs = Math.max(s.maxGapMs, now - s.lastAt);
  s.lastAt = now;
};

/* ---- the book feeds: the server's own adapters ---- */
async function benchBook(name: string, feed: MarketFeed) {
  /* subscribe in small batches: a burst of ninety sockets or requests is rate-limited by the venues and would measure that,
     not the feed (the server itself subscribes to a handful of markets) */
  let n = 0;
  for (const sym of symbols) {
    if (n++ > 0 && n % 8 === 1) await new Promise((r) => setTimeout(r, 1500));
    feed.subscribe(sym, (m, source) => {
      if (source !== 'live') return; // rehearsal prices are not this provider's
      const s = stat(name, sym);
      const now = Date.now();
      if (m.kind === 'book') {
        const bids = m.bids as ReadonlyArray<readonly [unknown, unknown]>,
          asks = m.asks as ReadonlyArray<readonly [unknown, unknown]>;
        const b = Number(bids[0]?.[0]),
          a = Number(asks[0]?.[0]);
        if (!(b > 0 && a > 0)) return;
        touch(s, now);
        s.books++;
        s.mid = (a + b) / 2;
        s.spreads.push(((a - b) / s.mid) * 1e4);
        s.bidLevels.push(bids.length);
        s.askLevels.push(asks.length);
      } else if (m.kind === 'trade') s.trades++;
    });
  }
}

/* ---- Pyth: the oracle reference over Hermes' server-sent events ---- */
async function benchPyth(signal: AbortSignal) {
  const ids = new Map<string, string>(); // feed id (no 0x) -> our symbol
  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const r = await fetch(`${PYTH_HERMES}/v2/price_feeds?query=${encodeURIComponent(sym)}`, { signal });
        const list = (await r.json()) as Array<{ id: string; attributes?: Record<string, string> }>;
        /* the USD pair whose base is exactly this symbol (the crypto feed first, then equity, then commodity) */
        const rank = (a?: Record<string, string>) =>
          a?.asset_type === 'Crypto' ? 0 : a?.asset_type?.startsWith('Equity') ? 1 : 2;
        /* Hermes names a feed `Crypto.BTC/USD`, `Equity.US.TSLA/USD`, `Metal.XAU/USD`: the symbol before `/USD` is the last part */
        const hit = list
          .filter((x) => new RegExp(`(^|\\.)${sym}/USD$`).test(x.attributes?.symbol ?? ''))
          .sort((a, b) => rank(a.attributes) - rank(b.attributes))[0];
        if (hit) ids.set(hit.id.replace(/^0x/, ''), sym);
      } catch {
        /* no feed found for this symbol: it counts as not covered */
      }
    }),
  );
  if (!ids.size) return;
  const qs = [...ids.keys()].map((i) => `ids[]=${i}`).join('&');
  const res = await fetch(`${PYTH_HERMES}/v2/updates/price/stream?${qs}&parsed=true&allow_unordered=true`, { signal });
  if (res.status === 401 || res.status === 403) {
    pythDenied = true; // the public Hermes now needs an API key: say so in the report instead of showing an empty row
    return;
  }
  if (!res.body) return;
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const ev = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const line = ev.split('\n').find((l) => l.startsWith('data:'));
      if (!line) continue;
      try {
        const j = JSON.parse(line.slice(5)) as {
          parsed?: Array<{ id: string; price: { price: string; expo: number; conf: string; publish_time: number } }>;
        };
        const now = Date.now();
        for (const p of j.parsed ?? []) {
          const sym = ids.get(p.id.replace(/^0x/, ''));
          if (!sym) continue;
          const s = stat('pyth', sym);
          const px = Number(p.price.price) * 10 ** p.price.expo;
          if (!(px > 0)) continue;
          touch(s, now);
          s.books++;
          s.mid = px;
          s.spreads.push(((2 * Number(p.price.conf) * 10 ** p.price.expo) / px) * 1e4); // the confidence band, as a spread
          s.lagMs.push(now - p.price.publish_time * 1000);
        }
      } catch {
        /* a keep-alive or a frame we do not read */
      }
    }
  }
}

let pythDenied = false;
const abort = new AbortController();
const feeds: MarketFeed[] = [];
if (providers.includes('phoenix')) {
  const f = phoenixFeed({ noCheck: true });
  feeds.push(f);
  void benchBook('phoenix', f);
}
if (providers.includes('hyperliquid')) {
  const f = hyperliquidFeed();
  feeds.push(f);
  void benchBook('hyperliquid', f);
}
const pyth = providers.includes('pyth') ? benchPyth(abort.signal).catch(() => undefined) : Promise.resolve();

console.log(`measuring ${providers.join(', ')} on ${symbols.length} symbols for ${seconds} s from this machine…`);
await new Promise((r) => setTimeout(r, seconds * 1000));
abort.abort();
for (const f of feeds) f.close();
await pyth;

/* ---- the report ---- */
const med = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]! : NaN);
const pct = (a: number[], p: number) =>
  a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : NaN;
const f1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '–');
/** the median of every provider's last mid, per symbol: the reference each is compared to */
const consensus = new Map<string, number>();
for (const sym of symbols) {
  const mids = [...stats.values()].map((p) => p.get(sym)?.mid).filter((m): m is number => m != null);
  if (mids.length >= 2) consensus.set(sym, med(mids));
}
const rows: string[] = [
  'provider,symbol,first_ms,updates_per_s,spread_bps,bid_levels,ask_levels,max_gap_ms,dev_bps,lag_ms',
];
console.log(
  '\nprovider      covered   first(ms)  upd/s(med)  spread bps(med)  depth lvls(med)  gap max(ms) p95   off consensus bps (med / p95)',
);
for (const name of providers) {
  const p = stats.get(name) ?? new Map<string, Stat>();
  const live = [...p.entries()].filter(([, s]) => s.books > 0);
  const devs = live
    .map(([sym, s]) =>
      consensus.has(sym) && s.mid ? (Math.abs(s.mid - consensus.get(sym)!) / consensus.get(sym)!) * 1e4 : NaN,
    )
    .filter(Number.isFinite);
  console.log(
    `${name.padEnd(13)} ${`${live.length}/${symbols.length}`.padEnd(9)} ${f1(med(live.map(([, s]) => s.first!))).padStart(9)}  ${f1(med(live.map(([, s]) => s.books / seconds))).padStart(10)}  ${f1(med(live.flatMap(([, s]) => s.spreads))).padStart(15)}  ${f1(med(live.map(([, s]) => (med(s.bidLevels) + med(s.askLevels)) / 2))).padStart(15)}  ${f1(
      pct(
        live.map(([, s]) => s.maxGapMs),
        0.95,
      ),
    ).padStart(16)}   ${f1(med(devs))} / ${f1(pct(devs, 0.95))}`,
  );
  for (const [sym, s] of live)
    rows.push(
      [
        name,
        sym,
        s.first,
        (s.books / seconds).toFixed(2),
        f1(med(s.spreads)),
        f1(med(s.bidLevels)),
        f1(med(s.askLevels)),
        s.maxGapMs,
        consensus.has(sym) && s.mid
          ? ((Math.abs(s.mid - consensus.get(sym)!) / consensus.get(sym)!) * 1e4).toFixed(1)
          : '',
        f1(med(s.lagMs)),
      ].join(','),
    );
}
if (pythDenied)
  console.log(
    '\npyth: the public Hermes answered "unauthorized": it now needs an API key (Pyth\'s docs), so it was not measured.',
  );
const lag = [...(stats.get('pyth')?.values() ?? [])].flatMap((s) => s.lagMs);
if (lag.length)
  console.log(`\npyth publish lag (when it reached us, ms): median ${f1(med(lag))}, p95 ${f1(pct(lag, 0.95))}`);
for (const name of providers) {
  const have = new Set([...(stats.get(name)?.entries() ?? [])].filter(([, s]) => s.books > 0).map(([sym]) => sym));
  const missing = symbols.filter((s) => !have.has(s));
  if (missing.length) console.log(`\n${name} did not deliver: ${missing.join(' ')}`);
}
if (csv) writeFileSync(csv, rows.join('\n') + '\n');
console.log(
  '\nreading it: coverage decides which markets a contest can offer; spread and depth decide how real a fill feels; first-message time and the longest silence decide whether a feed can be trusted after the bell (the engine pauses a market after 15 s of silence); "off consensus" shows a provider whose prices disagree with the others.',
);
process.exit(0);
