// `pnpm --filter @earnduel/server keys:gen [-- --suffix 2026q4]`: make the three Ed25519 signing keys NectarFi trusts, one
// per purpose (launch, assert, control; see modules/venues/launch.ts), with key ids that name them.
//
//   stdout  the three lines to set on the server: ED_LAUNCH_KEY=…, ED_ASSERT_KEY=…, ED_CONTROL_KEY=… (PRIVATE keys: paste
//           them into Render's environment and nowhere else; never save them to a file, a chat or git)
//   stderr  what to tell NectarFi: each key id and its public half (public keys are not secret; the server also publishes
//           them at /v1/launch/jwks.json)
//
// The keys are loaded back through the server's own key loader before anything is printed, so a set that the server would
// refuse is never handed out. Rotation: generate a new set with a new suffix, set each variable to a JWK Set holding the new
// key first and the old one second (docs/DEPLOY.md), and tell NectarFi the new key ids.
import { generateKeyPairSync } from 'node:crypto';
import { launchService, PURPOSES, type KeyConfig } from '../modules/venues/launch';

const arg = (k: string) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const now = new Date();
const suffix = (arg('suffix') ?? `${now.getUTCFullYear()}q${Math.floor(now.getUTCMonth() / 3) + 1}`).toLowerCase();
if (!/^[a-z0-9][a-z0-9.-]{1,30}$/.test(suffix)) {
  console.error('--suffix: letters, digits, dots and dashes (for example 2026q4)');
  process.exit(2);
}

const cfg: KeyConfig = {};
const lines: string[] = [];
for (const p of PURPOSES) {
  const jwk = generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' });
  const named = JSON.stringify({ ...jwk, kid: `${p}-${suffix}` });
  const name = `ED_${p.toUpperCase()}_KEY` as keyof KeyConfig;
  cfg[name] = named;
  lines.push(`${name}=${named}`);
}

/* the server's own loader must accept them: right purpose prefix, distinct keys, usable for signing */
const svc = await launchService(cfg);
console.log(lines.join('\n'));

console.error('\nTell NectarFi (public, safe to send):');
for (const k of svc.jwks.keys) console.error(`  ${k.kid}   x=${k.x}`);
console.error(
  '\nEach key is trusted for one purpose only (NectarFi: ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict). Our server publishes the three at\n' +
    '/v1/launch/jwks.json. Set the three lines above on the server, redeploy, then check /admin → Providers or `pnpm doctor`.',
);
