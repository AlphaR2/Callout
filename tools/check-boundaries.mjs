#!/usr/bin/env node
// `pnpm boundaries`: the repository's import rules (docs/RULES.md "Layout"), checked without installing anything.
// Exit code 1 when a rule is broken. Also prints which server modules import which, so a new dependency between parts
// is visible in review (not a failure: parts do depend on each other, but the list should stay short and one-way).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    if (['node_modules', '.next', 'dist', '.turbo', '.data', '.tsbuild'].includes(f)) return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs)$/.test(p) ? [p] : [];
  });
const RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;

/** [where the importing file lives, what it must not import (regex on the specifier), why] */
const RULES = [
  [
    'apps/web/',
    /^@earnduel\/(server|paper)\b|apps\/server/,
    'the web app shows state and sends intents: no server or engine code (docs/RULES.md rules 1 and 4)',
  ],
  ['packages/contract/', /^@earnduel\//, 'the contract is the only coupling and imports nothing of ours'],
  ['packages/paper/', /^@earnduel\/(?!contract\b)/, 'the engine depends on the contract only'],
  ['packages/stage/', /^@earnduel\/(?!contract\b)/, 'the broadcast stage depends on the contract only'],
  ['packages/ui/', /^@earnduel\//, 'design tokens import nothing of ours'],
  ['packages/solana/', /^@earnduel\//, 'the transaction library imports nothing of ours'],
  [
    'apps/server/src/core/',
    /(^|\/)(modules|db|jobs|sim|tools)\/|\/app$|\/index$/,
    'core is the bottom layer: it imports no module, database or entry point',
  ],
  ['apps/server/src/db/', /(^|\/)(modules|jobs|sim|tools)\/|\/app$/, 'the database layer imports no module'],
  [
    'apps/server/src/modules/',
    /(^|\.\.\/)(\.\.\/)?app$|\/index$|(^|\/)(sim|tools)\//,
    'a module never imports the app or the entry point (the app composes modules)',
  ],
];

let broken = 0;
const edges = new Map();
for (const file of walk(ROOT)) {
  if (/\.config\.(mjs|ts)$/.test(file)) continue; // tool configs may import the shared lint config
  const rel = relative(ROOT, file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(RE)) {
    const spec = m[2];
    for (const [where, bad, why] of RULES)
      if (rel.startsWith(where) && bad.test(spec)) {
        broken++;
        console.log(`✗ ${rel}: imports "${spec}" - ${why}`);
      }
    const part = /^apps\/server\/src\/modules\/([^/]+)\//.exec(rel)?.[1];
    if (part && spec.startsWith('.')) {
      const target = relative(ROOT, resolve(dirname(file), spec));
      const other = /^apps\/server\/src\/modules\/([^/]+)/.exec(target)?.[1];
      if (other && other !== part) edges.set(`${part} -> ${other}`, (edges.get(`${part} -> ${other}`) ?? 0) + 1);
    }
  }
}
console.log(broken ? `\n${broken} rule(s) broken` : '✓ import rules hold');
if (edges.size) {
  console.log('\nserver modules: who imports whom (count of imports)');
  for (const [k, n] of [...edges].sort()) console.log(`  ${k}  (${n})`);
}
process.exit(broken ? 1 : 0);
