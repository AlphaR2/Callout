// What the watch page's player tells the server about how far behind live it is (see the server's playback-telemetry.ts),
// and the small decisions around it, kept pure so they can be tested.
import { BENCH_BITS, BENCH_BLOCK, msOf } from '@/components/stage/bench-strip';

export interface PlaybackSample {
  source: 'stream' | 'bucket';
  latencySec: number;
  basis: 'clock' | 'edge';
  edgeSec?: number;
  glassSec?: number;
  stalls: number;
  stallSec: number;
}

const sec = (n: number) => Math.min(600, Math.max(0, Math.round(n * 10) / 10));
const ok = (n: number | null | undefined): n is number => n != null && Number.isFinite(n) && n >= 0;

/** `play` is the address being played; `fallback` the bucket's, given only when Cloudflare Stream carries the show. So the
 *  bucket is what plays when there is no fallback at all, or when the fallback is the address being played.
 *  `clockSec`: the delay from the stream's own clock (EXT-X-PROGRAM-DATE-TIME against the server's time), the real one.
 *  `edgeSec`: hls.js's distance from the playlist's newest segment (leaves out encoding and upload: reads low).
 *  `glassSec`: a latency test only, read from the clock strip. `stalls`, `stallSec`: how many times, and for how many seconds, the picture waited for data since the last sample (see `stallMeter`). A sample is only
 *  made when the player knows a delay; it says which one `latencySec` is. */
export function playbackSample(o: {
  play: string;
  fallback: string | null;
  clockSec?: number | null;
  edgeSec?: number | null;
  glassSec?: number | null;
  stalls: number;
  stallSec?: number;
}): PlaybackSample | null {
  const clock = ok(o.clockSec) ? o.clockSec : null;
  const edge = ok(o.edgeSec) ? o.edgeSec : null;
  const latency = clock ?? edge;
  if (latency == null) return null;
  return {
    source: !o.fallback || o.play === o.fallback ? 'bucket' : 'stream',
    latencySec: sec(latency),
    basis: clock != null ? 'clock' : 'edge',
    ...(edge != null ? { edgeSec: sec(edge) } : {}),
    ...(ok(o.glassSec) ? { glassSec: sec(o.glassSec) } : {}),
    stalls: Math.min(10000, Math.max(0, Math.floor(o.stalls))),
    stallSec: Math.min(3600, Math.max(0, Math.round((o.stallSec ?? 0) * 10) / 10)),
  };
}

/** how long the picture must have played on screen without a break (hidden, paused, waiting, seeking) before a sample counts */
export const WARM_UP_MS = 15_000;
export const warmedUp = (steadySince: number | null, now: number) =>
  steadySince != null && now - steadySince >= WARM_UP_MS;

/** whether this viewer is one of the share that reports (decided once per page) */
export const reports = (sample: number, roll: number) => sample > 0 && roll < sample;

/** How long to wait before asking for the playlist again after it failed (it is often not written yet, the first seconds
 *  of a broadcast): 1, 2, 4, 8 s, then every 10 s. */
export const reloadDelayMs = (attempt: number) => Math.min(10_000, 1000 * 2 ** Math.max(0, attempt));

/** hls.js's fatal network errors that mean "the playlist itself did not load": restarting the segment loader cannot fix
 *  those (it needs a playlist), the address has to be loaded again */
export const PLAYLIST_ERRORS = new Set(['manifestLoadError', 'manifestLoadTimeOut', 'manifestParsingError']);

/** The time the clock strip spells (see stage/bench-strip.tsx): `bright(i)` says whether block i is white. The strip holds
 *  Date.now() modulo 2^BENCH_BITS; `now` is the viewer's server-corrected time. The result is the delay in seconds, or null
 *  when the strip cannot be read (not there, or a value that makes no sense). */
export function stripDelaySec(bright: (i: number) => boolean, now: number): number | null {
  const bits = Array.from({ length: BENCH_BITS }, (_, i) => bright(i));
  const at = msOf(bits);
  const mod = 2 ** BENCH_BITS;
  const d = ((((now % mod) - at) % mod) + mod) % mod;
  return d > 0 && d < 120_000 ? d / 1000 : null;
}

/** where block i's centre is, in the 1920-wide program */
export const stripPoint = (i: number) => ({ x: i * BENCH_BLOCK + BENCH_BLOCK / 2, y: BENCH_BLOCK / 2 });

/** Counts the picture's waits for data (a stall) and how long they lasted. Only a wait the viewer could see counts: one that
 *  began or ended while the tab was hidden is a throttled background tab, not the stream, and a hidden tab's waits used to be
 *  reported later as stalls. The first wait, while the player starts, is not a stall. */
export function stallMeter() {
  let started = false;
  let since: number | null = null;
  let count = 0;
  let ms = 0;
  return {
    /** the video element said `waiting` */
    waiting(now: number, visible: boolean) {
      if (started && visible && since == null) since = now;
    },
    /** the video element said `playing` (again) */
    playing(now: number, visible: boolean) {
      if (since != null && visible) {
        count += 1;
        ms += now - since;
      }
      since = null;
      started = true;
    },
    /** the tab was hidden: a wait in progress is not counted */
    hidden() {
      since = null;
    },
    /** the totals since the last `take`, without resetting them */
    peek: () => ({ stalls: count, stallSec: Math.round(ms / 100) / 10 }),
    /** the totals since the last `take`, then start again from zero */
    take() {
      const r = { stalls: count, stallSec: Math.round(ms / 100) / 10 };
      count = 0;
      ms = 0;
      return r;
    },
  };
}
