// `pnpm --filter @earnduel/server keys:gen [-- --suffix 2026q4] [--only result]`: make the three Ed25519 signing keys NectarFi trusts, one
// per purpose (launch, assert, control; see modules/venues/launch.ts), with key ids that name them.
//
//   stdout  the lines to set on the server: ED_LAUNCH_KEY=…, ED_ASSERT_KEY=…, ED_CONTROL_KEY=…, and ED_RESULT_KEY=… (signs a show's public result) (PRIVATE keys: paste
//           them into Render's environment and nowhere else; never save them to a file, a chat or git)
//           `--only result` prints ED_RESULT_KEY alone (a server that already runs with the other three)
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

const only = arg('only');
if (only !== undefined && only !== 'result') {
  console.error('--only: result (the one key a running server may be missing)');
  process.exit(2);
}

const cfg: KeyConfig = {};
const lines: string[] = [];
for (const p of only ? [] : PURPOSES) {
  const jwk = generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' });
  const named = JSON.stringify({ ...jwk, kid: `${p}-${suffix}` });
  const name = `ED_${p.toUpperCase()}_KEY` as keyof KeyConfig;
  cfg[name] = named;
  lines.push(`${name}=${named}`);
}

/* the server's own loader must accept them: right purpose prefix, distinct keys, usable for signing */
/* the fourth key signs each show's public result (not a venue's concern, so it is not one of the three purposes) */
{
  const jwk = generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' });
  cfg.ED_RESULT_KEY = JSON.stringify({ ...jwk, kid: `result-${suffix}` });
  lines.push(`ED_RESULT_KEY=${cfg.ED_RESULT_KEY}`);
}
const svc = await launchService(cfg);
console.log(lines.join('\n'));
if (only) {
  console.error(
    "\nED_RESULT_KEY signs each show's public result; its public half is at /v1/results/jwks.json. Not for NectarFi.",
  );
  process.exit(0);
}

console.error('\nTell NectarFi (public, safe to send):');
for (const k of svc.jwks.keys) console.error(`  ${k.kid}   x=${k.x}`);
console.error(
  "\nNot for NectarFi: ED_RESULT_KEY signs each show's public result; its public half is at /v1/results/jwks.json.",
);
console.error(
  '\nEach key is trusted for one purpose only (NectarFi: ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict). Our server publishes the three at\n' +
    '/v1/launch/jwks.json. Set the three lines above on the server, redeploy, then check /admin → Providers or `pnpm doctor`.',
);
