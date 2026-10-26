// The capacity and cost maths for the self-hosted media stack, with every input in one place and labelled by where it came
// from, so it can be re-run when a measurement replaces an assumption:
//   node tools/bench/size.mjs                      the tables for the product's limits
//   node tools/bench/size.mjs --shows 8 --viewers 1000
// Inputs are of three kinds:
//   CODE      read from the product (rooms/service.ts, contract/domain.ts, env.ts, stage-input.ts)
//   MEASURED  from `pnpm bench` runs on one Mac (Docker, 8 CPUs, Apple silicon, Chrome's fake cameras at 720p)
//   ASSUMED   a choice or a guess: the ones that matter most are marked, and a test on the real server replaces them
// Prices were read on 2026-10-25 (see docs/MEDIA_CAPACITY.md for the sources).
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const SHOWS = arg('shows', 8); // big shows a month
const VIEWERS = arg('viewers', 1000);

/* ---------------- CODE: the shape of a show ---------------- */
const DEFAULT = { round: 30, brk: 5, pre: 5, lobby: 30 }; // minutes (rooms/service.ts, env ED_LOBBY_MIN)
const MAX = { round: 120, brk: 60, pre: 60, lobby: 240 }; // what the code accepts
const ROUNDS = { 4: 1, 8: 3, 16: 7 }; // a final; 2 heats + final; 4 heats + 2 semis + final
const onAir = (seats, t) => t.pre + ROUNDS[seats] * t.round + (ROUNDS[seats] - 1) * t.brk + t.lobby;
const SHAPES = [
  ['4 seats, defaults', 4, DEFAULT],
  ['8 seats, defaults', 8, DEFAULT],
  ['16 seats, defaults', 16, DEFAULT],
  ['16 seats, 45-min rounds, 10-min breaks', 16, { round: 45, brk: 10, pre: 10, lobby: 30 }],
  ['16 seats, every maximum the code allows', 16, MAX],
].map(([name, seats, t]) => ({ name, seats, min: onAir(seats, t) }));
const LONG = SHAPES[2]; // the reference show: 16 seats, defaults
const LONGEST = SHAPES[3]; // the longest show we plan for

/* ---------------- MEASURED: what the recorder costs (reference cores = this Mac's Docker cores) ---------------- */
const CPU_AT_4 = 4.0; // cores, mean, 4 cameras (3.7-4.1 in the run)
const P95_OVER_MEAN = 1.45; // 5.9 / 4.1 at 4 cameras
const PEAK_OVER_MEAN = 2.1; // 8.6 / 4.1
const MEM_BASE_GB = 0.9;
const MEM_PER_CAM_GB = 0.22; // 0.9 -> 1.74 GB from 0 to 4 cameras
const MEM_GROWTH_MB_MIN = 23.5; // measured with 4 cameras (9-17 with 2); NOT known to level off
const MBPS_AVG = 3.3; // average video bitrate over a show with cameras (2.8-3.5)
const MBPS_PEAK = 8.6; // busiest 2 s segment seen

/* ---------------- ASSUMED ---------------- */
const SLOPE = { central: 0.55, pessimistic: 0.8 }; // extra cores per camera beyond 4 (0.54 fitted over 0-4 cameras; real webcams carry more bits than Chrome's test pattern)
const HEADROOM = 0.7; // plan for p95 to use at most 70% of the cores
const X86 = { low: 1.0, central: 1.3, high: 2.0 }; // a rented x86 thread vs this Mac's core: THE biggest unknown
const SFU_CORES = 1; // LiveKit server; measured 0.1-1.0 at 4 cameras, and its own benchmark: 150x150 video users = 85% of 16 cores

const meanCores = (cams, s) => (cams <= 4 ? 1.6 + ((CPU_AT_4 - 1.6) * cams) / 4 : CPU_AT_4 + s * (cams - 4));
const p95Cores = (cams, s) => meanCores(cams, s) * P95_OVER_MEAN;
const vcpu = (cams, s, x) => Math.ceil((p95Cores(cams, s) / HEADROOM) * x + SFU_CORES);
const memGB = (cams, minutes) => MEM_BASE_GB + MEM_PER_CAM_GB * cams + (MEM_GROWTH_MB_MIN * minutes) / 1024;

const f1 = (n) => (Math.round(n * 10) / 10).toString();
const hm = (m) => `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min`;
const out = [];
const say = (s = '') => out.push(s);
const table = (head, rows) => {
  say(`| ${head.join(' | ')} |`);
  say(`| ${head.map(() => '---').join(' | ')} |`);
  for (const r of rows) say(`| ${r.join(' | ')} |`);
  say();
};

/* 1. how long a show is on air */
say('## 1. How long a broadcast runs (from the code)');
say();
say(
  'On air = pre-show + rounds + breaks + the public lobby (the broadcast stays up through it). Doors can open earlier: add that wait.',
);
say();
table(
  ['Show', 'Rounds', 'On air', 'MP4 + HLS in the bucket'],
  SHAPES.map((s) => [s.name, ROUNDS[s.seats], hm(s.min), `${f1(((MBPS_AVG * s.min * 60) / 8 / 1000) * 2)} GB`]),
);

/* 2. the recorder */
say('## 2. The recorder (one per show at a time): cores and memory');
say();
say(
  `Reference cores are the Mac's. Provisioned vCPU = p95 / ${HEADROOM} x (x86 factor) + ${SFU_CORES} for the SFU, rounded up. x86 factor: ${X86.low} (as fast as this Mac), ${X86.central} (central), ${X86.high} (half as fast).`,
);
say();
table(
  [
    'Cameras the recorder decodes',
    'Mean cores',
    'p95 cores',
    'Peak cores',
    'vCPU, x86 1.0',
    'vCPU, x86 1.3',
    'vCPU, x86 2.0 (pessimistic slope)',
  ],
  [4, 6, 8, 16].map((c) => [
    c,
    f1(meanCores(c, SLOPE.central)),
    f1(p95Cores(c, SLOPE.central)),
    f1(meanCores(c, SLOPE.central) * PEAK_OVER_MEAN),
    vcpu(c, SLOPE.central, X86.low),
    vcpu(c, SLOPE.central, X86.central),
    vcpu(c, SLOPE.pessimistic, X86.high),
  ]),
);
say(
  'Cameras: 4 is a heat (and a room of up to 4 seats). A cue (a visit, a duel) can add a few: about 6-8. Today, before the bell, a room of 8 or 16 seats makes the recorder decode **everyone** (up to 16): that row is what the current code would ask of the server.',
);
say();
say(
  `Memory (GB) = ${MEM_BASE_GB} + ${MEM_PER_CAM_GB} x cameras + ${MEM_GROWTH_MB_MIN} MB/min x minutes on air. The growth term is the worst measured and may level off; only a long run says.`,
);
say();
table(
  ['Cameras', `${hm(LONG.min)} (16 seats, defaults)`, `${hm(LONGEST.min)} (16 seats, 45-min rounds)`],
  [4, 8, 16].map((c) => [c, `${f1(memGB(c, LONG.min))} GB`, `${f1(memGB(c, LONGEST.min))} GB`]),
);

/* 3. network and disk */
const SEATS = 16;
const upSeat = 2.2; // Mbps: a 720p camera and its two smaller simulcast layers
const downSeat = 3.0; // Mbps: fifteen small tiles at the low layers (assumed)
const recDown = 8 * 1.7; // Mbps: the recorder takes eight cameras at the top layer
say('## 3. Network and disk for one 16-seat show');
say();
const sfuIn = SEATS * upSeat,
  sfuOut = SEATS * downSeat + recDown;
const pushOut = MBPS_AVG * 2 + 6; // HLS + (MP4 at the end, spread) + RTMP to Stream at the 6 Mbps target
table(
  ['What', 'Mbps', 'GB over the show'],
  [
    ['seats to the SFU (in)', f1(sfuIn), f1(((sfuIn / 8) * LONG.min * 60) / 1000)],
    ['SFU to seats and recorder (out)', f1(sfuOut), f1(((sfuOut / 8) * LONG.min * 60) / 1000)],
    ['recorder to the bucket and Stream (out)', f1(pushOut), f1(((pushOut / 8) * LONG.min * 60) / 1000)],
  ],
);
say(
  `Recorder's local disk: the MP4 is written locally and uploaded at the end: ${f1((MBPS_PEAK * 0.6 * LONGEST.min * 60) / 8 / 1000)} GB for the longest planned show at a high average (${f1(MBPS_PEAK * 0.6)} Mbps); keep 100 GB free.`,
);
say();

/* 4. viewers */
say(`## 4. Delivery to viewers (${VIEWERS} watching, ${hm(LONG.min)} show; the code allows 5,000 per room)`);
say();
const viewerMin = VIEWERS * LONG.min;
const streamUsd = (viewerMin / 1000) * 1; // Cloudflare Stream: $1 per 1,000 minutes delivered
const r2Ops = VIEWERS * LONG.min * 60; // a segment and a playlist every 2 s = 1 request / s / viewer
const r2Usd = (r2Ops / 1e6) * 0.36; // R2 Class B, before the 10 M free a month and before any CDN cache hits
table(
  ['Route', 'Cost for this show', 'Notes'],
  [
    [
      'Cloudflare Stream',
      `$${f1(streamUsd)}`,
      '$1 per 1,000 minutes delivered; low-latency (about 3-4 s, unmeasured); live encoding free',
    ],
    [
      'Bucket (R2) on your own domain',
      `$${f1(r2Usd)} at most`,
      `${f1(r2Ops / 1e6)} M reads at $0.36 per million; egress free; one quality only; about 8 s behind; cache hits may be free (unverified)`,
    ],
  ],
);
say(
  'Stream at 5,000 viewers for this show: $' +
    f1(((5000 * LONG.min) / 1000) * 1) +
    '. R2 at most: $' +
    f1(((5000 * LONG.min * 60) / 1e6) * 0.36) +
    '.',
);
say();

/* 5. who runs it, and what it costs a month */
const EUR_USD = 1.18; // Hetzner's own table: 275.99 EUR = 325.49 USD
const part = 18; // seats + host + recorder
const lkEgressMin = LONG.min;
const lkPartMin = part * LONG.min;
const lkGB = (((SEATS * downSeat + recDown) / 8) * LONG.min * 60) / 1000;
const ship = (n) =>
  50 +
  Math.max(0, lkEgressMin * n - 600) * 0.02 +
  Math.max(0, lkPartMin * n - 150_000) * 0.0005 +
  Math.max(0, lkGB * n - 250) * 0.12;
const scale = (n) =>
  500 +
  Math.max(0, lkEgressMin * n - 8000) * 0.015 +
  Math.max(0, lkPartMin * n - 1_500_000) * 0.0004 +
  Math.max(0, lkGB * n - 3000) * 0.1;
const cloud = (n) => Math.min(ship(n), scale(n));
const ccx53Hour = (533.49 / 730) * EUR_USD; // 32 dedicated vCPU, 128 GB, billed hourly up to the monthly price
const onDemand = (n) => n * ((LONG.min / 60 + 0.5) * ccx53Hour);
const AX102 = 257.3 * EUR_USD,
  AX162 = 612.3 * EUR_USD;
say(
  `## 5. Who runs it: a month of ${SHOWS} big shows (16 seats, defaults, ${hm(LONG.min)} each), excluding viewer delivery`,
);
say();
table(
  ['Option', 'Per month', 'Per show', 'Notes'],
  [
    [
      'A. LiveKit Cloud (cheaper of Ship / Scale)',
      `$${Math.round(cloud(SHOWS))}`,
      `$${f1(cloud(SHOWS) / SHOWS)}`,
      `$50 Ship or $500 Scale + extra egress minutes, participant minutes and data; no ops. One show uses ${lkEgressMin} egress min, ${lkPartMin.toLocaleString()} participant min, about ${Math.round(lkGB)} GB.`,
    ],
    [
      'B1. One dedicated AX102 (16 cores / 32 threads)',
      `$${Math.round(AX102)}`,
      `$${f1(AX102 / SHOWS)}`,
      `+ $${Math.round(129 * EUR_USD)} setup; fits one recorder of about 8 cameras; always on`,
    ],
    [
      'B2. One dedicated AX162 (48 cores / 96 threads)',
      `$${Math.round(AX162)}`,
      `$${f1(AX162 / SHOWS)}`,
      `+ $${Math.round(304 * EUR_USD)} setup; about 3 shows at once`,
    ],
    [
      'C. On-demand cloud VM per show (CCX53, 32 vCPU)',
      `$${Math.round(onDemand(SHOWS))}`,
      `$${f1(onDemand(SHOWS) / SHOWS)}`,
      `$${f1(ccx53Hour)} an hour, billed per hour; show + 30 min set-up; needs automation`,
    ],
  ],
);
say('Break-even against LiveKit Cloud, per month:');
say();
table(
  ['Shows a month', 'A. LiveKit Cloud', 'B1. AX102', 'C. on-demand'],
  [2, 4, 8, 16, 30].map((n) => [n, `$${Math.round(cloud(n))}`, `$${Math.round(AX102)}`, `$${Math.round(onDemand(n))}`]),
);

console.log(out.join('\n'));
