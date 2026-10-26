// `pnpm bench:remote root@<server ip>`: the measurements of `pnpm bench`, for a media server somewhere else (the rented test box
// of infra/media/hetzner). It connects over SSH, records the server's container CPU and memory, the recorder's log and LiveKit's
// camera events while you run a show, and on Ctrl-C writes the same report (analyze.mjs).
//
//   pnpm bench:remote root@203.0.113.7                       start recording; Ctrl-C when the show is over
//   pnpm bench:remote root@203.0.113.7 --identity ~/.ssh/key use a particular SSH key
//   pnpm bench:remote root@203.0.113.7 --playback-log f.txt  also read the viewers' "playback ..." lines copied from the app server's log
//   pnpm bench:remote --local --dir infra/media/local        the same against this computer's room-test stack (to try the tool)
//
// The report's bucket checks (bitrate over the whole show, late segment uploads, the MP4) need read access to the bucket: set
// the BENCH_S3_* and BENCH_PLAY_URL variables described in tools/bench/bucket.mjs for this command only. Without them the rest
// of the report is still written.
//
// Nothing secret is brought back: the recorder's health page (which lists storage and stream keys) is read ON the server and
// only its room names are sent here.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze, render } from './analyze.mjs';

const root = new URL('../../', import.meta.url).pathname;
process.chdir(root);
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const local = flag('--local');
const dirOnServer = opt('--dir', local ? 'infra/media/local' : '/opt/earnduel-media');
const identity = opt('--identity', null);
const target = args.find(
  (a, i) => !a.startsWith('--') && !['--dir', '--identity', '--playback-log'].includes(args[i - 1]),
);
if (!local && !target) {
  console.error(
    'usage: pnpm bench:remote <user@host> [--identity key] [--dir /opt/earnduel-media] [--playback-log file]',
  );
  process.exit(2);
}
const say = (s) => console.log(`\x1b[36m[remote]\x1b[0m ${s}`);
const warn = (s) => console.log(`\x1b[33m[remote]\x1b[0m ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** run a shell command on the server (or here, with --local) */
const sshArgs = [
  '-o',
  'BatchMode=yes',
  '-o',
  'ConnectTimeout=10',
  '-o',
  'ServerAliveInterval=15',
  ...(identity ? ['-i', identity] : []),
];
const on = (cmd) => (local ? ['bash', ['-c', cmd]] : ['ssh', [...sshArgs, target, cmd]]);
const once = (cmd) => execFileSync(...on(cmd), { encoding: 'utf8', timeout: 30_000 }).trim();
const stream = (cmd, onLine) => {
  const p = spawn(...on(cmd), { stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '';
  p.stdout.on('data', (b) => {
    buf += b.toString();
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    lines.forEach(onLine);
  });
  p.stderr.on('data', (b) => process.stderr.write(`\x1b[2m${b}\x1b[0m`));
  return p;
};

/* ---------------- connect, and check what is on the other end ---------------- */
let cores;
try {
  cores = Number(once('getconf _NPROCESSORS_ONLN'));
  const up = once(`cd ${dirOnServer} && docker compose ps --format '{{.Service}} {{.State}}'`);
  say(
    `connected: ${cores} CPUs. Services:\n${up
      .split('\n')
      .map((l) => '  ' + l)
      .join('\n')}`,
  );
  if (!/egress running/.test(up) || !/livekit running/.test(up))
    warn('the recorder or the SFU is not running: check `docker compose ps` on the server');
} catch (e) {
  console.error(`cannot reach the server: ${String(e.message).split('\n')[0]}`);
  console.error(
    'check the address, that your SSH key is accepted (--identity), and that port 22 is open to you in the firewall',
  );
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const dir = join('bench-results', `run-${stamp}-remote`);
mkdirSync(dir, { recursive: true });
const meta = { startedAt: Date.now(), cores, dir, remote: true, egress: {} };
const saveMeta = () => writeFileSync(join(dir, 'run.json'), JSON.stringify(meta, null, 2));
saveMeta();
say(`recording to ${dir}/`);

/* ---------------- the collectors ---------------- */
const mib = (s) => {
  const m = String(s).match(/([\d.]+)\s*([KMG]i?B)/);
  if (!m) return 0;
  const n = Number(m[1]);
  return m[2].startsWith('G') ? n * 1024 : m[2].startsWith('K') ? n / 1024 : n;
};
const statsFile = join(dir, 'stats.csv');
writeFileSync(statsFile, 'time,name,cpu_pct,mem_mib\n');
let last = null;
/* docker stats takes about 2 s a round; each line is stamped with the SERVER's clock, the same clock as its logs */
const stats = stream(
  `while true; do docker stats --no-stream --format '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}' | while IFS= read -r l; do echo "$(date -u +%Y-%m-%dT%H:%M:%SZ),$l"; done; done`,
  (l) => {
    const [t, rest] = [l.slice(0, l.indexOf(',')), l.slice(l.indexOf(',') + 1)];
    const [name, cpu, mem] = rest.split('|');
    if (!name || !/egress|livekit|redis|caddy/.test(name)) return;
    const row = { name, cpu: parseFloat(cpu), mem: mib(String(mem).split('/')[0]) };
    writeFileSync(statsFile, `${t},${row.name},${row.cpu},${row.mem.toFixed(1)}\n`, { flag: 'a' });
    if (/egress/.test(name)) last = row;
  },
);

const egressLog = createWriteStream(join(dir, 'egress.log'));
const livekitLog = createWriteStream(join(dir, 'livekit.log'));
const scrub = (s) => s.replace(/"(secret|access_key|token|stream_key)"\s*:\s*"[^"]*"/g, '"$1":"<redacted>"');
const jobs = new Map(); // egressID -> { room, active, ending, done }
const roomOf = (id) => (meta.egress[id]?.room && meta.egress[id].room !== '?' ? meta.egress[id].room : '?');
const eg = stream(`cd ${dirOnServer} && docker compose logs -f --no-log-prefix --since 1s egress 2>&1`, (l) => {
  egressLog.write(scrub(l) + '\n');
  const f = l.split('\t');
  const id = f[5]?.match(/"egressID":\s*"(EG_[A-Za-z0-9]+)"/)?.[1];
  if (!id) return;
  const j = jobs.get(id) ?? jobs.set(id, { room: null, active: false, ending: false, done: false }).get(id);
  j.room ??= roomOf(id);
  if (f[4] === 'egress_active') {
    j.active = true;
    say(`on air: ${j.room === '?' ? 'a show' : j.room} (${id})`);
  } else if (f[4] === 'egress_failed') {
    j.done = true;
    warn(
      `the recorder ${j.active ? 'stopped' : 'could not start'} (${id}): ${f[5].match(/"error":\s*"([^"]*)"/)?.[1] || 'failed'}`,
    );
  } else if (f[4] === 'egress_ending') {
    j.ending = true;
    say(`the recorder is finishing ${j.room}: writing the MP4…`);
  } else if (f[4] === 'egress_complete') {
    j.done = true;
    say(`the recorder finished ${j.room}`);
  }
});
const lk = stream(
  `cd ${dirOnServer} && docker compose logs -f --no-log-prefix --since 1s livekit 2>&1 | grep --line-buffered -E 'mediaTrack published|participant closing'`,
  (l) => livekitLog.write(l + '\n'),
);
/* which recorder job is which room: read ON the server, only the names come back */
const rooms = stream(
  `while true; do curl -s localhost:9091 | python3 -c '
import sys, json
try:
    for k, v in json.load(sys.stdin).items():
        if k.startswith("EG_"):
            print(k, (v.get("RoomComposite") or {}).get("room_name", "?"), flush=True)
except Exception:
    pass
'; sleep 3; done`,
  (l) => {
    const [id, room] = l.trim().split(' ');
    if (!id?.startsWith('EG_')) return;
    const e = (meta.egress[id] ??= { room, firstSeen: Date.now() });
    if (e.room === '?' && room !== '?') e.room = room;
    e.lastSeen = Date.now();
    const j = jobs.get(id);
    if (j && !j.room) j.room = room;
    if (j && j.room === '?') j.room = room;
    saveMeta();
  },
);
const children = [stats, eg, lk, rooms];

let idle = 0;
const statusTimer = setInterval(() => {
  const live = [...jobs.values()].filter((j) => j.active && !j.ending && !j.done);
  const quiet = !live.length && ![...jobs.values()].some((j) => j.ending && !j.done);
  idle = quiet ? idle + 1 : 0;
  if (quiet && idle > 1 && idle % 20 !== 1) return;
  say(
    `recorder ${last ? `${(last.cpu / 100).toFixed(1)} of ${cores} cores, ${(last.mem / 1024).toFixed(2)} GB` : '-'}` +
      ` · on air: ${live.length ? live.map((j) => j.room).join(', ') : 'none'}`,
  );
}, 15_000);

say('RECORDING. Run the show now; press Ctrl-C when it is over (end the show first so the recorder writes its MP4).');

/* ---------------- stop and report ---------------- */
/** the viewers' summary lines the app server logs each minute, as copied from its log: "playback rm_x bucket: p50 7.7s p95 7.7s
 *  (17/17 by the stream clock), edge p50 4.1s, glass p50 8.7s, stalls 7 (12.3 s)" */
export function playbackFromLog(text) {
  const re =
    /playback (rm_\w+) (stream|bucket): p50 ([\d.]+)s p95 ([\d.]+)s \((\d+)\/(\d+) by the stream clock\)(?:, edge p50 ([\d.]+)s)?(?:, glass p50 ([\d.]+)s)?, stalls (\d+)(?: \(([\d.]+) s\))?/g;
  const windows = [];
  for (const m of text.matchAll(re))
    windows.push({
      room: m[1],
      source: m[2],
      p50: Number(m[3]),
      p95: Number(m[4]),
      clockSamples: Number(m[5]),
      samples: Number(m[6]),
      edge: m[7] ? { p50: Number(m[7]), p95: Number(m[7]) } : null,
      glass: m[8] ? { p50: Number(m[8]), p95: Number(m[8]) } : null,
      stalls: Number(m[9]),
      ...(m[10] != null ? { stallSec: Number(m[10]) } : {}),
    });
  return { windows, now: [] };
}

let stopping = false;
let skipWait = false;
async function finish() {
  if (stopping) return;
  stopping = true;
  console.log('');
  const finishing = () => [...jobs.values()].filter((j) => j.ending && !j.done);
  if (finishing().length) {
    say('waiting for the recorder to finish (up to 90 s; Ctrl-C again to skip)…');
    for (let i = 0; i < 90 && finishing().length && !skipWait; i++) await sleep(1000);
  }
  const still = [...jobs.values()].filter((j) => j.active && !j.ending && !j.done);
  if (still.length)
    warn('a show is still on air: its MP4 is written when it ends. The recorder keeps running after this.');
  clearInterval(statusTimer);
  await sleep(1500);
  for (const c of children) c.kill('SIGTERM');
  if (!local)
    try {
      once(`pkill -f 'docker compose logs -f --no-log-prefix --since 1s' || true`);
    } catch {
      /* nothing left to stop */
    }
  const logFile = opt('--playback-log', null);
  if (logFile) {
    const pb = playbackFromLog(readFileSync(logFile, 'utf8'));
    writeFileSync(join(dir, 'playback.json'), JSON.stringify(pb, null, 2));
    say(`read ${pb.windows.length} viewer summary lines from ${logFile}`);
  }
  meta.endedAt = Date.now();
  saveMeta();
  say('writing the report…');
  const rep = await analyze(dir, meta);
  writeFileSync(join(dir, 'report.json'), JSON.stringify(rep, null, 2));
  const md = render(rep);
  writeFileSync(join(dir, 'report.md'), md);
  console.log('\n' + md);
  say(`report: ${join(dir, 'report.md')}`);
  process.exit(0);
}
process.on('SIGINT', () => (stopping ? (skipWait = true) : void finish()));
process.on('SIGTERM', () => void finish());
