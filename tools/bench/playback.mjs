// What the viewers' players reported: the window open now and every closed minute, from the local server's /dev/playback.
//   node tools/bench/playback.mjs [api=http://localhost:4000]
// "p50/p95" are the real delay: from the stream's clock when the player can read it (`clock n/m` says how many samples),
// else the playlist edge. "edge" is hls.js's distance from the newest segment (reads low); "glass" is the clock strip
// (stage to screen), only when the server runs with ED_STAGE_BENCH=1.
const api = process.argv[2] ?? 'http://localhost:4000';
let d;
try {
  d = await (await fetch(`${api}/dev/playback`, { signal: AbortSignal.timeout(4000) })).json();
} catch (e) {
  console.log(`no answer from ${api}/dev/playback (${e.message}): is pnpm dev running, and NODE_ENV not production?`);
  process.exit(1);
}
const rows = [...d.windows, ...d.now.map((w) => ({ ...w, at: Date.now(), open: true }))];
if (!rows.length) {
  console.log(
    'no viewer samples: ED_PLAYBACK_TELEMETRY=1 in apps/server/.env, and a watch page playing the video in a visible tab?',
  );
  process.exit(1);
}
for (const w of rows)
  console.log(
    `${new Date(w.at).toTimeString().slice(0, 8)}  ${w.room ?? ''}  ${w.source.padEnd(6)}  p50 ${String(w.p50).padStart(5)} s  p95 ${String(w.p95).padStart(5)} s` +
      `  clock ${w.clockSamples ?? 0}/${w.samples}` +
      (w.edge ? `  edge ${w.edge.p50} s` : '') +
      (w.glass ? `  glass ${w.glass.p50} s` : '') +
      `  stalls ${w.stalls} (${w.stallSec ?? 0} s)${w.open ? '  (open)' : ''}`,
  );
const p50 = rows.map((w) => w.p50).sort((a, b) => a - b);
console.log(
  `median of the minute medians ${p50[Math.floor(p50.length / 2)]} s, worst p95 ${Math.max(...rows.map((w) => w.p95))} s`,
);
