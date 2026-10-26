// `pnpm bench`: one command for a measured broadcast run. It starts the local media stack (LiveKit, Egress, MinIO), starts
// the app (`pnpm dev`, with the viewer telemetry and the clock strip on), and records everything while you run a show:
// container CPU and memory, the recorder's log, LiveKit's camera events, the server's log, the viewers' delay. Press Ctrl-C
// when the show is over (end the show first: the recorder writes the MP4 then, and the report waits for it) and it writes
// a report (analyze.mjs): per show, the recorder's tries, Go live to on air, output quality, CPU and memory by stretch of
// the same cameras, the delay viewers saw, warnings, and the recordings in the bucket.
//
//   pnpm bench                 start everything and record (Ctrl-C: stop and write the report)
//   pnpm bench --setup         first time: put the local media settings into apps/server/.env (backed up first)
//   pnpm bench --restore-env   put apps/server/.env back as it was before --setup
//   pnpm bench --no-dev        attach to a dev server you already started (it must have the telemetry on)
//   pnpm bench --down          also stop the media stack at the end
//   pnpm bench --report <dir>  write the report again from a saved run (bench-results/run-...)
//
// Everything lands in bench-results/run-<time>/ (git ignores it): report.md, report.json, stats.csv, egress.log,
// livekit.log, dev.log, playback.json, output-<room>.json. Nothing in it is secret: the recorder's health page (which lists
// storage and stream keys) is only read for its room names and load, never written down.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { platform } from 'node:os';
import { join } from 'node:path';
import { analyze, render } from './analyze.mjs';

const root = new URL('../../', import.meta.url).pathname;
process.chdir(root);
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const COMPOSE = ['compose', '-f', 'infra/media/local/docker-compose.yml'];
const API = 'http://localhost:4000';
const WEB = 'http://localhost:3000';
const EGRESS_HEALTH = 'http://localhost:9091';
const BUCKET = 'http://localhost:9000/earnduel';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => console.log(`\x1b[36m[bench]\x1b[0m ${s}`);
const warn = (s) => console.log(`\x1b[33m[bench]\x1b[0m ${s}`);
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

const up = async (url, ms = 2500) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(ms) })).status < 500;
  } catch {
    return false;
  }
};
const run = (cmd, a, o = {}) => execFileSync(cmd, a, { stdio: 'inherit', ...o });
const quiet = (cmd, a) => {
  try {
    return execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  } catch {
    return null;
  }
};

/* ---------------- one-off actions ---------------- */
if (has('--restore-env')) {
  run('python3', ['tools/bench/apply-env.py', '--restore']);
  process.exit(0);
}
if (has('--report')) {
  const dir = args[args.indexOf('--report') + 1];
  if (!dir || !existsSync(dir)) {
    console.error('usage: pnpm bench --report bench-results/run-<time>');
    process.exit(2);
  }
  await writeReport(dir, JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')));
  process.exit(0);
}

/* ---------------- 1. Docker and the media stack ---------------- */
if (quiet('docker', ['info']) === null) {
  if (platform() !== 'darwin') {
    console.error('Docker is not running: start it, then run pnpm bench again');
    process.exit(1);
  }
  say('starting Docker Desktop…');
  quiet('open', ['-a', 'Docker']);
  for (let i = 0; i < 60 && quiet('docker', ['info']) === null; i++) await sleep(2000);
  if (quiet('docker', ['info']) === null) {
    console.error('Docker did not start in 2 minutes: start it by hand, then run pnpm bench again');
    process.exit(1);
  }
}
const cores = (quiet('docker', ['info', '--format', '{{.NCPU}}']) ?? '').trim();
say(`Docker is up (${cores || '?'} CPUs for containers). Starting the media stack…`);
run('infra/media/local/up.sh', []);

/* ---------------- 2. The server's settings ---------------- */
const envFile = 'apps/server/.env';
const readEnv = () =>
  existsSync(envFile)
    ? Object.fromEntries(
        readFileSync(envFile, 'utf8')
          .split('\n')
          .filter((l) => /^[A-Z_0-9]+=/.test(l))
          .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
      )
    : {};
/* what the local test needs, by value where the value matters (no secret is printed) */
const wanted = {
  LIVEKIT_URL: (v) => v === 'ws://localhost:7880',
  LIVEKIT_API_KEY: (v) => !!v,
  LIVEKIT_API_SECRET: (v) => !!v,
  R2_ENDPOINT: (v) => v === 'http://localhost:9000',
  R2_EGRESS_ENDPOINT: (v) => v === 'http://host.docker.internal:9000',
  R2_PUBLIC_URL: (v) => v === 'http://localhost:9000/earnduel',
  R2_BUCKET: (v) => v === 'earnduel',
};
const wrong = () => {
  const e = readEnv();
  return Object.entries(wanted)
    .filter(([k, ok]) => !ok(e[k] ?? ''))
    .map(([k]) => k);
};
if (wrong().length && has('--setup')) run('python3', ['tools/bench/apply-env.py']);
if (wrong().length) {
  console.error(
    `apps/server/.env is not set for the local media test (${wrong().join(', ')}).\n` +
      'Run once:  pnpm bench --setup   (it backs the file up; pnpm bench --restore-env puts it back)',
  );
  process.exit(1);
}
if (readEnv().CF_STREAM_API_TOKEN) warn('CF_STREAM_API_TOKEN is set: locally viewers should play the bucket stream');

/* ---------------- 3. The run folder and the app ---------------- */
const dir = join('bench-results', `run-${stamp()}`);
mkdirSync(dir, { recursive: true });
const meta = { startedAt: Date.now(), cores: Number(cores) || null, dir, egress: {}, goLive: {} };
const saveMeta = () => writeFileSync(join(dir, 'run.json'), JSON.stringify(meta, null, 2));
saveMeta();
say(`recording to ${dir}/`);

let dev = null;
let lastStartRoom = null; // the room of the latest Go live / Start the server accepted
if (await up(`${API}/v1/health`)) {
  if (!has('--no-dev')) {
    console.error(
      'A dev server is already running on :4000. Stop it (so this run starts one with the telemetry on), or pass --no-dev\n' +
        'if it already has ED_PLAYBACK_TELEMETRY=1 and ED_STAGE_BENCH=1.',
    );
    process.exit(1);
  }
  warn('using the dev server already running (its log is not recorded)');
} else {
  /* the values in the environment win over apps/server/.env: the telemetry, every viewer reporting, and the clock strip */
  dev = spawn('pnpm', ['dev'], {
    detached: true,
    env: {
      ...process.env,
      ED_PLAYBACK_TELEMETRY: '1',
      ED_PLAYBACK_SAMPLE: '1',
      ED_STAGE_BENCH: '1',
      /* every host may broadcast here (no admin grant needed); a battle still needs its "Broadcast this battle" switch */
      ED_BROADCAST_ACCESS: 'everyone',
      FORCE_COLOR: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = createWriteStream(join(dir, 'dev.log'));
  dev.stdout.pipe(log);
  dev.stderr.pipe(log);
  /* Go live is read from the server's own request log: the first doors (or broadcast) request for a room that the
     server accepted, timed from when it came in (a refused one, e.g. without the host's pass, does not count) */
  const lineBuf = { s: '' };
  const asked = new Map(); // reqId -> { room, time }
  dev.stdout.on('data', (b) => {
    lineBuf.s += b.toString();
    const lines = lineBuf.s.split('\n');
    lineBuf.s = lines.pop() ?? '';
    for (const l of lines) {
      const m = l.match(
        /"time":(\d+).*"reqId":"([^"]+)".*"method":"POST","url":"\/v1\/rooms\/(rm_[a-z0-9]+)\/(?:doors|broadcast)"/,
      );
      if (m) asked.set(m[2], { time: Number(m[1]), room: m[3] });
      const done = l.match(/"reqId":"([^"]+)".*"statusCode":(\d+)/);
      const a = done && asked.get(done[1]);
      if (!a) continue;
      asked.delete(done[1]);
      if (Number(done[2]) >= 300) continue;
      lastStartRoom = a.room;
      if (!meta.goLive[a.room]) {
        meta.goLive[a.room] = a.time;
        saveMeta();
        say(`Go live: ${a.room}`);
      } else say(`start pressed again: ${a.room}`);
    }
  });
  say('starting the app (pnpm dev)…');
  for (let i = 0; i < 90 && !((await up(`${API}/v1/health`)) && (await up(WEB, 8000))); i++) await sleep(2000);
  if (!(await up(`${API}/v1/health`))) {
    console.error(`the app did not start in 3 minutes: see ${dir}/dev.log`);
    stopDev();
    process.exit(1);
  }
}
say(`app up: ${WEB}`);

/* The recorder's Chrome opens http://localhost:3000/stage/... inside its container: the `bridge` service forwards that to
   this Mac. The bridge shares the egress container's network, so when egress restarts alone (a crash, a `docker restart`)
   the bridge is left on the old network and the page fails with "net::ERR_CONNECTION_REFUSED". Checked here and again
   with every status line; a broken bridge is restarted. */
const inEgress = (port, path = '/') =>
  new Promise((ok) =>
    execFile(
      'docker',
      [
        ...COMPOSE,
        'exec',
        '-T',
        'egress',
        'curl',
        '-s',
        '-o',
        '/dev/null',
        '-w',
        '%{http_code}',
        '--max-time',
        '4',
        `http://localhost:${port}${path}`,
      ],
      (err, out) => ok(!err && /^[1-4]\d\d$/.test(String(out).trim())),
    ),
  );
const bridgeOk = async () => (await inEgress(3000)) && (await inEgress(4000, '/v1/health'));
async function mendBridge(when) {
  if (await bridgeOk()) return true;
  warn(`${when}: the recorder cannot reach the app (the bridge lost the egress network): restarting the bridge…`);
  quiet('docker', [...COMPOSE, 'restart', 'bridge']);
  await sleep(2000);
  if (await bridgeOk()) {
    warn('the bridge is back: the recorder can reach the app again');
    return true;
  }
  warn('the recorder still cannot reach localhost:3000/4000: run infra/media/local/up.sh again');
  return false;
}
await mendBridge('before the show');

/* ---------------- 4. The recorders ---------------- */
const statsFile = join(dir, 'stats.csv');
writeFileSync(statsFile, 'time,name,cpu_pct,mem_mib\n');
const egressLog = createWriteStream(join(dir, 'egress.log'));
const livekitLog = createWriteStream(join(dir, 'livekit.log'));
/** a `docker compose logs -f` of one service, handed over a line at a time */
function follow(service, onLine) {
  const p = spawn('docker', [...COMPOSE, 'logs', '-f', '--no-log-prefix', '--since', '1s', service], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  const take = (b) => {
    buf += b.toString();
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    lines.forEach(onLine);
  };
  p.stdout.on('data', take);
  p.stderr.on('data', take);
  return p;
}
/* the recorder's log, with any storage key that might appear in it blanked */
const scrub = (s) => s.replace(/"(secret|access_key|token|stream_key)"\s*:\s*"[^"]*"/g, '"$1":"<redacted>"');
/** the recorder's tries, from its own log: what each became, said as it happens */
const jobs = new Map(); // egressID -> { room, active, ending, done }
const roomOfJob = (id) =>
  meta.egress[id]?.room && meta.egress[id].room !== '?' ? meta.egress[id].room : (lastStartRoom ?? '?');
const follower = follow('egress', (l) => {
  egressLog.write(scrub(l) + '\n');
  const f = l.split('\t');
  const id = f[5]?.match(/"egressID":\s*"(EG_[A-Za-z0-9]+)"/)?.[1];
  if (!id) return;
  const j = jobs.get(id) ?? jobs.set(id, { room: null, active: false, ending: false, done: false }).get(id);
  j.room ??= roomOfJob(id);
  if (f[4] === 'egress_active') {
    j.active = true;
    say(`on air: ${j.room} (${id}). Open ${WEB}/w/${j.room} to add a viewer.`);
  } else if (f[4] === 'egress_failed') {
    j.done = true;
    const why = f[5].match(/"error":\s*"([^"]*)"/)?.[1] || 'failed';
    warn(`the recorder ${j.active ? 'stopped' : 'could not start'} for ${j.room} (${id}): ${why}`);
  } else if (f[4] === 'egress_ending') {
    j.ending = true;
    say(`the recorder is finishing ${j.room}: writing the MP4…`);
  } else if (f[4] === 'egress_complete') {
    j.done = true;
    say(`the recorder finished ${j.room}`);
  }
});
/* LiveKit's log, only the lines that say who publishes video and who leaves (the report's phases) */
const lkFollower = follow('livekit', (l) => {
  if (/mediaTrack published|participant closing/.test(l)) livekitLog.write(l + '\n');
});

const mib = (s) => {
  const m = String(s).match(/([\d.]+)\s*([KMG]i?B)/);
  if (!m) return 0;
  const n = Number(m[1]);
  return m[2].startsWith('G') ? n * 1024 : m[2].startsWith('K') ? n / 1024 : n;
};
let last = { egress: null, playback: null };
/* `docker stats --no-stream` takes about 2 s: it runs in the background (one at a time) so the other pollers are not held up */
let sampling = false;
const statsTimer = setInterval(() => {
  if (sampling) return;
  sampling = true;
  execFile('docker', ['stats', '--no-stream', '--format', '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}'], (err, out) => {
    sampling = false;
    if (err || !out) return;
    const t = new Date().toISOString();
    for (const l of out.trim().split('\n')) {
      const [name, cpu, mem] = l.split('|');
      if (!/egress|livekit|minio|redis/.test(name)) continue;
      const row = { name, cpu: parseFloat(cpu), mem: mib(mem.split('/')[0]) };
      appendFileSync(statsFile, `${t},${row.name},${row.cpu},${row.mem.toFixed(1)}\n`);
      if (/egress/.test(name)) last.egress = row;
    }
  });
}, 2000);
/* which recorder job is which room, and when it was seen running (room names and load only) */
const healthTimer = setInterval(async () => {
  try {
    const h = await (await fetch(EGRESS_HEALTH, { signal: AbortSignal.timeout(2000) })).json();
    for (const [id, job] of Object.entries(h)) {
      if (!id.startsWith('EG_')) continue;
      const room = job?.RoomComposite?.room_name ?? job?.Web?.url ?? '?';
      const e = (meta.egress[id] ??= { room, firstSeen: Date.now() });
      if (e.room === '?' && room !== '?') e.room = room;
      e.lastSeen = Date.now();
    }
    saveMeta();
  } catch {
    /* the recorder restarting, or no job: nothing to note */
  }
}, 3000);
const playbackTimer = setInterval(async () => {
  try {
    last.playback = await (await fetch(`${API}/dev/playback`, { signal: AbortSignal.timeout(3000) })).json();
    writeFileSync(join(dir, 'playback.json'), JSON.stringify(last.playback, null, 2));
  } catch {
    /* the app restarting */
  }
}, 15_000);
let idleTicks = 0;
const statusTimer = setInterval(() => {
  void mendBridge('during the run');
  const e = last.egress;
  const live = [...jobs.values()].filter((x) => x.active && !x.ending && !x.done);
  const p = [...(last.playback?.now ?? [])].at(-1);
  /* nothing on air: one line now and then (every 5 minutes), not a wall of identical ones */
  const quiet = !live.length && ![...jobs.values()].some((j) => j.ending && !j.done);
  idleTicks = quiet ? idleTicks + 1 : 0;
  if (quiet && idleTicks > 1 && idleTicks % 20 !== 1) return;
  say(
    `recorder ${e ? `${(e.cpu / 100).toFixed(1)} cores, ${(e.mem / 1024).toFixed(2)} GB` : '-'}` +
      ` · on air: ${live.length ? live.map((x) => x.room).join(', ') : 'none'}` +
      (p
        ? ` · viewers: delay p50 ${p.p50}s${p.glass ? `, glass ${p.glass.p50}s` : ''}, stalls ${p.stalls} (${p.stallSec ?? 0} s)`
        : ''),
  );
}, 15_000);

say(
  'READY. Now: sign in, create a room with "Broadcast this battle" switched on, add seats (tools/bench/seats.sh), press Go live, open the watch page.',
);
say('Press Ctrl-C when the show is over to write the report.');

/* ---------------- 5. Stop and report ---------------- */
let stopping = false;
function stopDev() {
  if (!dev) return;
  try {
    process.kill(-dev.pid, 'SIGINT');
  } catch {
    /* already gone */
  }
}
let skipWait = false;
async function finish() {
  if (stopping) return;
  stopping = true;
  console.log('');
  /* a show that is ending is writing its MP4: the report waits for it (Ctrl-C again to skip) */
  const finishing = () => [...jobs.values()].filter((j) => j.ending && !j.done);
  if (finishing().length) {
    say(
      `waiting for the recorder to finish ${finishing()
        .map((j) => j.room)
        .join(', ')} (up to 90 s; Ctrl-C again to skip)…`,
    );
    for (let i = 0; i < 90 && finishing().length && !skipWait; i++) await sleep(1000);
  }
  const still = [...jobs.values()].filter((j) => j.active && !j.ending && !j.done);
  if (still.length)
    warn(
      `${still.map((j) => j.room).join(', ')} is still on air: its MP4 is written when the show ends. The recorder keeps running after this; end the show in the host console.`,
    );
  say('writing the report…');
  for (const t of [statsTimer, healthTimer, playbackTimer, statusTimer]) clearInterval(t);
  try {
    last.playback = await (await fetch(`${API}/dev/playback`, { signal: AbortSignal.timeout(3000) })).json();
    writeFileSync(join(dir, 'playback.json'), JSON.stringify(last.playback, null, 2));
  } catch {
    /* keep the last one saved */
  }
  await sleep(1500); // the last log lines
  follower.kill('SIGTERM');
  lkFollower.kill('SIGTERM');
  meta.endedAt = Date.now();
  saveMeta();
  await writeReport(dir, meta);
  stopDev();
  if (dev) {
    await sleep(4000);
    try {
      process.kill(-dev.pid, 'SIGKILL');
    } catch {
      /* stopped */
    }
  }
  if (has('--down')) run('infra/media/local/up.sh', ['down']);
  else say('the media stack is still running (infra/media/local/up.sh down to stop it)');
  process.exit(0);
}
process.on('SIGINT', () => (stopping ? (skipWait = true) : void finish()));
process.on('SIGTERM', () => void finish());

/* ---------------- the report ---------------- */
async function writeReport(dir, meta) {
  const rep = await analyze(dir, meta);
  writeFileSync(join(dir, 'report.json'), JSON.stringify(rep, null, 2));
  const md = render(rep);
  writeFileSync(join(dir, 'report.md'), md);
  console.log('\n' + md);
  say(`report: ${join(dir, 'report.md')}`);
}
