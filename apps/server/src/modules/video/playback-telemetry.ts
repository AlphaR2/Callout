// How far behind live viewers really are. A share of the watch page's players (the stream response says which) send a sample
// about every 10 s: the room, the source, the delay and how often the picture stalled. This keeps the recent ones in
// memory per room and source, and writes one summary line a minute to the log (count, p50, p95, stalls), so the number can
// be read from the host's logs and compared across deploys. Nothing is stored per person: no address, no user agent, no
// identity. A restart empties it.
//
// Three delays, because they answer different questions:
// - `latency`: the real delay, from the stream's own clock (EXT-X-PROGRAM-DATE-TIME) when the player can read it, else the
//   playlist-edge distance (each sample says which: `basis`);
// - `edge`: hls.js's distance from the playlist's newest segment, which leaves out encoding and upload and so reads low;
// - `glass`: a latency test only, read from the clock strip the stage paints (stage to screen, the truest number).
export type PlaybackSource = 'stream' | 'bucket';
export interface PlaybackSample {
  room: string;
  source: PlaybackSource;
  latencySec: number;
  basis?: 'clock' | 'edge' | undefined;
  edgeSec?: number | undefined;
  glassSec?: number | undefined;
  stalls: number;
  stallSec?: number | undefined;
  native?: boolean | undefined;
}
/** p50 and p95 of one measure (null when no sample carried it) */
export interface Spread {
  p50: number;
  p95: number;
}
export interface PlaybackSummary {
  room: string;
  source: PlaybackSource;
  samples: number;
  /** the real delay (from the clock when the players could read it) */
  p50: number;
  p95: number;
  /** how many of the samples measured `latency` from the stream's clock (the rest are the playlist edge) */
  clockSamples: number;
  edge: Spread | null;
  glass: Spread | null;
  stalls: number;
  /** the seconds the stalls added up to (samples from players that do not report it count as 0) */
  stallSec: number;
}
/** a window's summary with the time it closed (ms), kept for `/dev/playback` so a test run can be read back as data */
export type PlaybackWindow = PlaybackSummary & { at: number };

const KEEP = 2000; // samples per room and source
const KEEP_WINDOWS = 720; // closed windows kept (12 hours of minutes for one room)

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
const r1 = (n: number) => Math.round(n * 10) / 10;
const spread = (xs: number[]): Spread | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return { p50: r1(pct(s, 0.5)), p95: r1(pct(s, 0.95)) };
};

export function playbackTelemetry(
  o: { log?: (s: PlaybackSummary) => void; everyMs?: number; clock?: () => number } = {},
) {
  /** samples by `room|source` */
  let by = new Map<string, PlaybackSample[]>();
  const windows: PlaybackWindow[] = [];
  let timer: NodeJS.Timeout | null = null;
  const summary = (xs: PlaybackSample[]): PlaybackSummary => {
    const lat = spread(xs.map((x) => x.latencySec))!;
    return {
      room: xs[0]!.room,
      source: xs[0]!.source,
      samples: xs.length,
      p50: lat.p50,
      p95: lat.p95,
      clockSamples: xs.filter((x) => x.basis === 'clock').length,
      edge: spread(xs.flatMap((x) => (x.edgeSec == null ? [] : [x.edgeSec]))),
      glass: spread(xs.flatMap((x) => (x.glassSec == null ? [] : [x.glassSec]))),
      stalls: xs.reduce((a, x) => a + x.stalls, 0),
      stallSec: r1(xs.reduce((a, x) => a + (x.stallSec ?? 0), 0)),
    };
  };
  const summaries = () =>
    [...by.values()]
      .filter((xs) => xs.length)
      .map(summary)
      .sort((a, b) => a.room.localeCompare(b.room) || a.source.localeCompare(b.source));
  return {
    add(s: PlaybackSample) {
      const k = `${s.room}|${s.source}`;
      const xs = by.get(k) ?? [];
      xs.push(s);
      if (xs.length > KEEP) xs.splice(0, xs.length - KEEP);
      by.set(k, xs);
    },
    summaries,
    /** the closed windows, oldest first */
    windows: () => windows.slice(),
    /** write the summaries to the log every minute and start a new window */
    start() {
      if (timer || !o.log) return;
      timer = setInterval(() => {
        for (const s of summaries()) {
          o.log!(s);
          windows.push({ ...s, at: (o.clock ?? Date.now)() });
        }
        if (windows.length > KEEP_WINDOWS) windows.splice(0, windows.length - KEEP_WINDOWS);
        by = new Map();
      }, o.everyMs ?? 60_000);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
export type PlaybackTelemetry = ReturnType<typeof playbackTelemetry>;
