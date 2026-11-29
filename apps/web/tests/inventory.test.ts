/**
 * The "nothing was lost" test.
 *
 * 1. Every item in the inventory (every screen, sheet, widget and control found in the prototype) is covered by a
 *    component in the registry.
 * 2. Every registry entry points at a file that exists and exports that name; components are client components.
 * 3. Every component has a render test and every engine module has a unit test.
 * 4. Every root element named in the inventory still exists somewhere in the library's markup.
 * 5. Every function and constant of the prototype is accounted for: it still exists by name, or a registry entry says
 *    which component it became, or tests/parity/dropped.json says why it is gone.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MANIFEST } from '@/callout/manifest';

const ROOT = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const walk = (dir: string, out: string[] = []): string[] => {
  for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = dir + '/' + f.name;
    if (f.isDirectory()) { if (f.name !== 'out') walk(p, out); } else out.push(p);
  }
  return out;
};
interface Item { id: string; name: string; selectors: string[]; kind: string }
const INV: Item[] = JSON.parse(read('tests/parity/inventory.json'));
const SYMBOLS: Record<string, string[]> = JSON.parse(read('tests/parity/symbols.json'));
const DROPPED: Record<string, string> = JSON.parse(read('tests/parity/dropped.json'));
const SRC = walk('src/callout').filter((f) => /\.tsx?$/.test(f));
const srcText = SRC.map(read).join('\n');
const TESTS = walk('tests').filter((f) => /\.test\.tsx?$/.test(f) && !/inventory\.test/.test(f));
const testText = Object.fromEntries(TESTS.map((f) => [f, read(f)]));
const word = (w: string) => new RegExp('(^|[^\\w$])' + w.replace(/[$]/g, '\\$') + '(?![\\w$])');

describe('inventory', () => {
  it('has every item covered by a registry entry', () => {
    const covered = new Set(MANIFEST.flatMap((e) => e.inventory));
    expect(INV.filter((i) => !covered.has(i.id)).map((i) => i.id)).toEqual([]);
  });
  it('has no registry entry pointing at an unknown item', () => {
    const ids = new Set(INV.map((i) => i.id));
    expect(MANIFEST.flatMap((e) => e.inventory.filter((i) => !ids.has(i)).map((i) => e.name + ' → ' + i))).toEqual([]);
  });
  it('keeps every root element of the inventory in the library markup', () => {
    const lost: string[] = [];
    for (const it of INV) {
      const first = it.selectors[0];
      const tokens = first.match(/[#.][A-Za-z][\w-]*/g) || [];
      if (!tokens.every((t) => word(t.slice(1)).test(srcText))) lost.push(it.id + ' ' + first);
    }
    expect(lost).toEqual([]);
  });
});

describe('registry', () => {
  it('has unique names', () => {
    const names = MANIFEST.map((e) => e.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
  it('points at files that exist and export the entry', () => {
    const bad: string[] = [];
    for (const e of MANIFEST) {
      const f = 'src/callout/' + e.file;
      if (!fs.existsSync(path.join(ROOT, f))) { bad.push(e.name + ': no file ' + f); continue; }
      if (e.kind === 'logic') continue;
      const src = read(f);
      if (!new RegExp('export (default )?(function|const|class) ' + e.name + '\\b').test(src) && !new RegExp('export \\{[^}]*\\b' + e.name + '\\b').test(src)) bad.push(e.name + ': not exported from ' + f);
      if (/\.tsx$/.test(f) && !/^\s*(\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*['"]use client['"]/.test(src)) bad.push(e.name + ': ' + f + " does not start with 'use client'");
    }
    expect(bad).toEqual([]);
  });
  it('lists every component file of the library', () => {
    const listed = new Set(MANIFEST.map((e) => 'src/callout/' + e.file));
    const missing = SRC.filter((f) => /\.tsx$/.test(f) && !listed.has(f));
    expect(missing).toEqual([]);
  });
  it('lists every engine module', () => {
    const listed = new Set(MANIFEST.map((e) => 'src/callout/' + e.file));
    const missing = SRC.filter((f) => /^src\/callout\/core\/.*\.ts$/.test(f) && !listed.has(f));
    expect(missing).toEqual([]);
  });
  it('has a render test for every component', () => {
    const all = Object.entries(testText).filter(([f]) => /tests\/components\//.test(f)).map(([, t]) => t).join('\n');
    expect(MANIFEST.filter((e) => e.kind !== 'logic' && !word(e.name).test(all)).map((e) => e.name)).toEqual([]);
  });
  it('has a unit test for every engine module', () => {
    const all = Object.values(testText).join('\n');
    const untested = MANIFEST.filter((e) => e.kind === 'logic' && /^core\//.test(e.file)).filter((e) => {
      const mod = '@/callout/' + e.file.replace(/\.ts$/, '');
      return !all.includes(mod + "'") && !all.includes(mod + '"');
    }).map((e) => e.name);
    expect(untested).toEqual([]);
  });
});

describe('prototype functions', () => {
  it('are all accounted for', () => {
    const from = new Set(MANIFEST.flatMap((e) => e.from));
    const lost: string[] = [];
    for (const [file, names] of Object.entries(SYMBOLS)) {
      for (const n of names) {
        if (from.has(n) || n in DROPPED) continue;
        if (word(n).test(srcText)) continue;
        lost.push(file + ': ' + n);
      }
    }
    expect(lost).toEqual([]);
  });
  it('gives a reason for everything that was dropped', () => {
    expect(Object.entries(DROPPED).filter(([, why]) => !why || why.length < 8).map(([n]) => n)).toEqual([]);
  });
});
