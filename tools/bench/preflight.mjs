// Checks everything the local room test needs before you start. Prints a line per check and exits 1 if one fails.
//   node tools/bench/preflight.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const results = [];
const ok = (name, pass, hint = '') => {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : '  -> ' + hint}`);
};
const has = (cmd, args = ['--version']) => {
  try {
    execFileSync(cmd, args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
const up = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).status < 500;
  } catch {
    return false;
  }
};

ok('docker installed and running', has('docker', ['info']), 'install Docker Desktop/OrbStack and start it');
ok('ffprobe installed (quality checks)', has('ffprobe', ['-version']), 'brew install ffmpeg');
ok(
  'Google Chrome installed (seat windows)',
  existsSync('/Applications/Google Chrome.app'),
  'install Chrome or set CHROME=',
);

const envFile = root + 'apps/server/.env';
const env = existsSync(envFile)
  ? Object.fromEntries(
      readFileSync(envFile, 'utf8')
        .split('\n')
        .filter((l) => /^[A-Z_0-9]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    )
  : {};
for (const k of ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'R2_ENDPOINT', 'R2_PUBLIC_URL', 'R2_BUCKET'])
  ok(`apps/server/.env has ${k}`, !!env[k], 'paste infra/media/local/server.env.snippet');
ok('Cloudflare Stream is OFF locally', !env.CF_STREAM_API_TOKEN, 'blank CF_STREAM_API_TOKEN for the local test');
ok('ED_PLAYBACK_TELEMETRY=1', env.ED_PLAYBACK_TELEMETRY === '1', 'add it to apps/server/.env');

ok('livekit answers on :7880', await up('http://localhost:7880'), 'infra/media/local/up.sh');
ok('egress health on :9091', await up('http://localhost:9091'), './up.sh logs egress');
ok('minio answers on :9000', await up('http://localhost:9000/minio/health/live'), './up.sh logs minio');
ok(
  'bucket is publicly readable',
  await up('http://localhost:9000/' + (env.R2_BUCKET || 'earnduel') + '/'),
  './up.sh logs bucket',
);
ok(
  'api answers on :4000',
  (await up('http://localhost:4000/health')) || (await up('http://localhost:4000/')),
  'pnpm dev',
);
ok('web answers on :3000', await up('http://localhost:3000'), 'pnpm dev');
process.exit(results.every(Boolean) ? 0 : 1);
