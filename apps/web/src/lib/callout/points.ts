// Seam 4 of the Callout integration: his You screens (Rating, the Edge log, season points, the boards, the coin wallet)
// read from our server. Plugging in (`SEAMS.points`) makes his rating, season and coin functions return the server's
// numbers, turns his browser-side scoring off (no slot taken, no Edge worked out, no coin moved here), and makes the
// daily bonus and the shop ask the server. Nothing here decides anything: every number is the server's answer.
import { coinWallet, pointsBoard, pointsStanding, type PointsStanding, type Wallet } from '@earnduel/contract';
import { z } from 'zod';
import { emit, on } from '@/callout/core/bus';
import { SHOP, WAL, cf } from '@/callout/core/coins';
import { EDGE } from '@/callout/core/edge';
import { ST } from '@/callout/core/state';
import { toast } from '@/callout/core/ui';
import { SEAMS, type PointsSeam } from '@/callout/seams';
import type { BestWeek, BoardPerson, Rating, SeasonInfo } from '@/callout/types/edge';
import type { WalletKind } from '@/callout/types/coins';

const DAY = 864e5;
/** the boards change slowly: asked again this often while the app is open */
const REFRESH_MS = 60_000;
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const daily = z.object({ paid: z.number().int(), wallet: coinWallet });
const NO_RATING: Rating = { days: 0, avg: null, margin: null, r: null, ranked: false };

export interface PointsDeps {
  api: string;
  fetch?: typeof fetch;
}

export function connectPoints(d: PointsDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  let standing: PointsStanding | null = null;
  let wallet: Wallet | null = null;
  let people: BoardPerson[] = [];
  /* his best-week card (the Skill board's answer) */
  let best: BestWeek | null = null;
  let stopped = false;

  async function get<T>(path: string, parse: z.ZodType<T>): Promise<T | null> {
    try {
      const r = await doFetch(api + path, { credentials: 'include' });
      if (!r.ok) return null;
      return parse.parse(await r.json());
    } catch {
      return null;
    }
  }
  async function post<T>(path: string, body: unknown, parse: z.ZodType<T>): Promise<T | string> {
    try {
      const r = await doFetch(api + path, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: unknown = await r.json().catch(() => null);
      if (r.ok) return parse.parse(json);
      if (r.status === 401) return 'Sign in first';
      const e = apiError.safeParse(json);
      return e.success ? e.data.error.message : 'Something went wrong: try again';
    } catch {
      return 'No connection: try again';
    }
  }

  /** the server's standing into his Edge log (newest first), so his Rating sheet lists what the server settled */
  function takeStanding(s: PointsStanding) {
    standing = s;
    EDGE.log = s.log.map((x) => ({
      k: x.kind,
      title: x.title,
      sub: x.sub ?? '',
      edge: x.edge,
      lk: x.lk ?? 0,
      scored: x.scored,
      t: x.t,
      ...(x.sp != null ? { sp: x.sp } : {}),
    }));
    emit('you');
  }

  /** the server's wallet into his: the balance, the streak, the activity log, what you own */
  function takeWallet(w: Wallet) {
    wallet = w;
    ST.pts = w.balance;
    WAL.streak = w.streak;
    WAL.daily = w.dailyDone ? new Date().toDateString() : null;
    WAL.owned = { ...w.owned };
    WAL.log = w.log.map((x) => ({ amt: x.amt, label: x.label, kind: x.kind as WalletKind, t: x.at }));
    emit('coins');
    emit('tape');
  }

  async function refreshStanding() {
    const s = await get('/v1/me/points', pointsStanding);
    if (s && !stopped) takeStanding(s);
  }
  async function refreshWallet() {
    const w = await get('/v1/me/coins', coinWallet);
    if (w && !stopped) takeWallet(w);
  }
  /** the three boards into one list of people, as his board functions expect (they sort it) */
  async function refreshBoards() {
    const tabs = await Promise.all(
      (['skill', 'season', 'rising'] as const).map((tab) => get(`/v1/boards?tab=${tab}&limit=100`, pointsBoard)),
    );
    if (stopped) return;
    const bw = tabs[0]?.bestWeek ?? null;
    best = bw ? { k: bw.handle, avg: bw.avg, days: bw.days } : null;
    const byKey = new Map<string, BoardPerson>();
    for (const b of tabs)
      for (const r of [...(b?.rows ?? []), ...(b?.you ? [b.you] : [])]) {
        if (!r.handle) continue;
        const k = '@' + r.handle;
        byKey.set(k, { k, name: r.name ?? k, ...(r.you ? { you: true } : {}), R: r.rating, sp: r.points });
      }
    people = [...byKey.values()];
    emit('boards');
  }
  const refreshAll = () => Promise.all([refreshStanding(), refreshWallet(), refreshBoards()]);

  const seam: PointsSeam = {
    rating: () => standing?.rating ?? NO_RATING,
    season(): SeasonInfo {
      const s = standing?.season ?? { n: 0, t0: 0, t1: 0 };
      const now = Date.now();
      return {
        n: s.n,
        t0: s.t0,
        t1: s.t1,
        left: s.t1 ? Math.max(0, Math.ceil((s.t1 - now) / DAY)) : 0,
        week: s.n ? Math.floor((now - s.t0) / (7 * DAY)) + 1 : 0,
      };
    },
    seasonPoints: () => standing?.points ?? 0,
    seasonRank: () => standing?.seasonRank ?? 0,
    board: () => people,
    bestWeek: () => best,
    today: () => ({ calls: standing?.today.calls ?? 0, bouts: standing?.today.bouts ?? 0 }),
    dailyDone: () => wallet?.dailyDone ?? false,
    dailyAmt: () => wallet?.dailyNext ?? 100,
    claimDaily() {
      void post('/v1/me/coins/daily', {}, daily).then((r) => {
        if (typeof r === 'string') return toast(r);
        takeWallet(r.wallet);
        toast(r.paid ? `+${r.paid} coins · daily bonus` : `Above ${cf(r.wallet.ceil)}: no free coins today`);
      });
    },
    buy(k: string) {
      const it = SHOP.find((x) => x.k === k);
      if (!it || it.later) return;
      void post('/v1/me/coins/buy', { item: k }, coinWallet).then((r) => {
        if (typeof r === 'string') return toast(r);
        takeWallet(r);
        toast(`${it.n} · ${cf(it.p)} coins`);
      });
    },
  };

  SEAMS.points = seam;
  /* a settled trade changes the Edge log, Rating and season points */
  const off = on('closed', () => void refreshStanding());
  const timer = setInterval(() => void refreshAll(), REFRESH_MS);
  const ready = refreshAll().then(() => undefined);

  return {
    ready,
    refresh: refreshAll,
    stop() {
      stopped = true;
      off();
      clearInterval(timer);
      if (SEAMS.points === seam) SEAMS.points = null;
    },
  };
}
