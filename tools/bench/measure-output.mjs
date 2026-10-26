// Reads what the broadcast wrote to the local bucket and reports what viewers get, over the WHOLE show (the newest recorder
// try's segments), not just its last seconds: a show ends on a quiet picture, which reads far below what it carried.
//   node tools/bench/measure-output.mjs <room-id> [play-url=http://localhost:9000/earnduel]
// For a real R2 bucket set the BENCH_S3_* and BENCH_PLAY_URL variables described in bucket.mjs.
// Needs ffprobe for resolution/fps/keyframes (brew install ffmpeg), read from segments in the middle of the show.
// Writes bench-results/output-<room>.json.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BUCKET, lateUploads, segmentsOf } from './bucket.mjs';

const [room, bucket = BUCKET] = process.argv.slice(2);
if (!room) {
  console.error('usage: measure-output.mjs <room-id> [bucket-url]');
  process.exit(2);
}

const tries = await segmentsOf(room);
if (!tries.length) {
  console.error('nothing under live/' + room + ' yet: is the broadcast on air?');
  process.exit(1);
}
const { stamp, segments } = tries.at(-1);
const prefix = `live/${room}/${stamp}`;
const name = (n) => `seg_${String(n).padStart(5, '0')}.ts`;

/* the full playlist has every segment's length (live.m3u8 only the newest few) */
const pl = await (await fetch(`${bucket}/${prefix}/index.m3u8`)).text();
const dur = new Map(); // segment number -> seconds
for (const m of pl.matchAll(/#EXTINF:([\d.]+),?[^\n]*\n(?:#[^\n]*\n)*seg_(\d+)\.ts/g))
  dur.set(Number(m[2]), Number(m[1]));
const target = +(pl.match(/#EXT-X-TARGETDURATION:(\d+)/)?.[1] ?? NaN);
const measured = segments
  .filter((s) => dur.has(s.n))
  .map((s) => ({ ...s, sec: dur.get(s.n), kbps: (s.size * 8) / 1000 / dur.get(s.n) }));
const durs = measured.map((s) => s.sec);
const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const totalSec = durs.reduce((a, b) => a + b, 0);
const meanKbps = totalSec ? Math.round((measured.reduce((a, s) => a + s.size, 0) * 8) / 1000 / totalSec) : null;
/* the closing partial segment (under a second) is leftover, not a segment's worth of picture */
const full = measured.filter((s) => s.sec >= 1);
const peak = full.reduce((m, s) => (s.kbps > (m?.kbps ?? 0) ? s : m), null);

const out = {
  room,
  prefix,
  segments: measured.length,
  segmentSec: { min: Math.min(...durs), max: Math.max(...durs), target },
  /** the average over the whole show, kept as `kbps` for the report */
  kbps: meanKbps,
  meanKbps,
  p95Kbps: full.length
    ? Math.round(
        pct(
          full.map((s) => s.kbps),
          0.95,
        ),
      )
    : null,
  peakKbps: peak ? Math.round(peak.kbps) : null,
  peakSegment: peak?.n ?? null,
  lateUploads: lateUploads(segments),
};
const mid = Math.floor(measured.length / 2);
const probeSegs = measured.slice(Math.max(0, mid - 2), mid + 2).map((s) => name(s.n));
try {
  const probe = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,avg_frame_rate,codec_name,profile',
        '-of',
        'json',
        `${bucket}/${prefix}/${probeSegs[0]}`,
      ],
      { encoding: 'utf8' },
    ),
  );
  out.video = probe.streams[0];
  out.probedSegments = probeSegs;
  /* a 2 s segment holds one keyframe, so the gap is read across a few segments in a row (their timestamps run on) */
  const kf = [];
  for (const seg of probeSegs) {
    const pk = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'packet=pts_time,flags',
        '-of',
        'csv=p=0',
        `${bucket}/${prefix}/${seg}`,
      ],
      { encoding: 'utf8' },
    );
    for (const l of pk.split('\n')) if (l.includes(',K')) kf.push(+l.split(',')[0]);
  }
  kf.sort((x, y) => x - y);
  out.keyframes = kf.length;
  out.keyframeGapSec =
    kf.length > 1
      ? +kf
          .slice(1)
          .map((t, i) => t - kf[i])
          .reduce((m, g) => Math.max(m, g), 0)
          .toFixed(2)
      : null;
} catch {
  out.video = 'ffprobe missing or failed';
}

const w = out.video?.width,
  h = out.video?.height;
/* The encoder aims at 6000 kbps video (+128 audio). A calm picture uses less, so a low number is not the fault; a ceiling is.
   Measured on a 2-camera show: average 2.8 Mbps, busiest 2 s segment 8.6 Mbps. */
const gate = {
  'is 1080p': w === 1920 && h === 1080,
  'is 30 fps': out.video?.avg_frame_rate === '30/1',
  'segments <= 2.5 s': out.segmentSec.max <= 2.5,
  'average over the show <= 7500 kbps': meanKbps !== null && meanKbps <= 7500,
  'busiest segment <= 10000 kbps': out.peakKbps !== null && out.peakKbps <= 10000,
  'keyframe gap <= 2.5 s': out.keyframeGapSec !== null && out.keyframeGapSec <= 2.5,
};
console.log(JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(gate)) console.log(`${v ? 'PASS' : 'FAIL'}  ${k}`);
mkdirSync('bench-results', { recursive: true });
writeFileSync(`bench-results/output-${room}.json`, JSON.stringify({ ...out, gate }, null, 2));
process.exit(Object.values(gate).every(Boolean) ? 0 : 1);
