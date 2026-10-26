// Sums up the newest bench-results/docker-stats-*.csv: per container, over the seconds the egress was busy (CPU > 100%).
//   node tools/bench/summarize-stats.mjs [csv]      (the cores Docker has: `docker info --format '{{.NCPU}}'`)
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'bench-results';
const file =
  process.argv[2] ??
  `${dir}/${readdirSync(dir)
    .filter((f) => f.startsWith('docker-stats-'))
    .sort()
    .at(-1)}`;
const rows = readFileSync(file, 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => l.split(','));
const at = (r) => r[0];
const busy = new Set(rows.filter((r) => r[1].includes('egress') && parseFloat(r[2]) > 100).map(at));
if (!busy.size) {
  console.log(`${file}: the egress was never busy (no sample above 100%): was the broadcast on air while this ran?`);
  process.exit(1);
}
const first = [...busy].sort()[0];
const last = [...busy].sort().at(-1);
console.log(`${file}\nbusy window ${first} to ${last} (${busy.size} samples)`);
for (const name of [...new Set(rows.map((r) => r[1]))]) {
  const v = rows.filter((r) => r[1] === name && busy.has(at(r)));
  if (!v.length) continue;
  const cpu = v.map((r) => parseFloat(r[2])).sort((a, b) => a - b);
  const mem = v.map((r) => parseFloat(r[3]) * (r[3].split(' / ')[0].includes('GiB') ? 1024 : 1));
  const q = (p) => cpu[Math.min(cpu.length - 1, Math.floor(p * cpu.length))].toFixed(0);
  console.log(
    `${name.padEnd(18)} cpu% mean ${(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(0)}  p95 ${q(0.95)}  max ${cpu.at(-1).toFixed(0)}   mem MiB start ${mem[0].toFixed(0)} end ${mem.at(-1).toFixed(0)} max ${Math.max(...mem).toFixed(0)}`,
  );
}
