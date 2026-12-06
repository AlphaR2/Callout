// CoinGecko's Pro API, and the one way this server asks it anything. The key is the server's only, sent as a header and
// never logged. Requests are spaced well inside the per-minute limit, a 429 waits as long as CoinGecko says, and the
// monthly allowance is read from CoinGecko itself (`/key`): every environment draws on the same one, so what is left, not
// what this process has asked, decides how often prices may be asked for.
import { z } from 'zod';

const BASE = 'https://pro-api.coingecko.com/api/v3';
const TIMEOUT_MS = 15_000;
/** at least this long between two requests: 240 a minute at most, under half the plan's 500 */
const GAP_MS = 250;
const TRIES = 3;
const USAGE_EVERY_MS = 10 * 60_000;
/** under this share of the month's allowance left, only prices are asked for */
const RESERVE = 0.05;
/** prices may plan on spending this share of what is left: the rest is the other environment's and the pages' */
const PRICE_SHARE = 0.6;
const MAX_INTERVAL_MS = 10 * 60_000;

export class CoinGeckoError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`CoinGecko ${status} for ${path.split('?')[0]}`);
  }
}

const keyAnswer = z.object({
  monthly_call_credit: z.number(),
  current_remaining_monthly_calls: z.number(),
});
export interface Usage {
  credit: number;
  remaining: number;
}

export interface CoinGeckoOptions {
  key: string;
  fetch?: typeof fetch;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: { warn(obj: object, msg?: string): void };
}

export function createCoinGecko(o: CoinGeckoOptions) {
  const F = o.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const clock = o.clock ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms).unref()));
  let usage: Usage | null = null;
  let usageAt = Number.NEGATIVE_INFINITY;
  /* requests start one after another, spaced; they may be in flight together. A request somebody is waiting for (a
     market page, prices) goes before the background ones (chart history, the hourly holders), so a page never waits
     behind a fill of a hundred markets */
  const waiting: { bg: boolean; go: () => void }[] = [];
  let lastStart = Number.NEGATIVE_INFINITY;
  let pumping = false;
  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (waiting.length) {
        const wait = lastStart + GAP_MS - clock();
        if (wait > 0) await sleep(Math.min(wait, GAP_MS));
        const i = waiting.findIndex((w) => !w.bg);
        const [next] = waiting.splice(i < 0 ? 0 : i, 1);
        lastStart = clock();
        next!.go();
      }
    } finally {
      pumping = false;
    }
  }
  const turn = (bg: boolean) =>
    new Promise<void>((go) => {
      waiting.push({ bg, go });
      void pump();
    });

  /** a GET of the Pro API; `background` for work nobody is waiting on */
  async function get(path: string, opt: { background?: boolean } = {}): Promise<unknown> {
    for (let i = 1; ; i++) {
      await turn(!!opt.background);
      const r = await F(BASE + path, {
        headers: { 'x-cg-pro-api-key': o.key, accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (r.ok) return r.json();
      if ((r.status === 429 || r.status >= 500) && i < TRIES) {
        const said = Number(r.headers.get('retry-after'));
        await sleep(Math.min(60_000, said > 0 ? said * 1000 : 1500 * i));
        continue;
      }
      throw new CoinGeckoError(r.status, path);
    }
  }

  /** what is left of the month's allowance, asked every ten minutes; the last answer while CoinGecko does not say */
  async function readUsage(): Promise<Usage | null> {
    if (clock() - usageAt < USAGE_EVERY_MS) return usage;
    usageAt = clock();
    try {
      const k = keyAnswer.parse(await get('/key'));
      usage = { credit: k.monthly_call_credit, remaining: k.current_remaining_monthly_calls };
    } catch (e) {
      o.log?.warn({ err: String(e) }, 'coingecko: the allowance could not be read');
    }
    return usage;
  }

  return {
    get,
    readUsage,
    usage: () => usage,
    /** whether anything other than prices may be asked for now */
    spare: () => !usage || usage.remaining > usage.credit * RESERVE,
    /** how long to leave between price polls of `batches` requests each, never less than `base`: as long as it takes for
     *  the month's remainder to last; null when nothing is left */
    pollEvery(base: number, batches: number): number | null {
      if (!usage) return base;
      if (usage.remaining < batches) return null;
      const now = new Date(clock());
      const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
      const polls = (usage.remaining * PRICE_SHARE) / Math.max(1, batches);
      return Math.max(base, Math.min(MAX_INTERVAL_MS, (end - now.getTime()) / Math.max(1, polls)));
    },
  };
}
export type CoinGecko = ReturnType<typeof createCoinGecko>;
