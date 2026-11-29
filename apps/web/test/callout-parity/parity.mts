/**
 * Parity check: our build of the Callout library against the founder's prototype, screen by screen.
 * A TypeScript port of his tests/parity/parity.py (same recipes, inventory, allow list and in-page rules), run with
 * Playwright from our own stack instead of Python.
 *
 * For every surface (a screen, sheet or state reached by a short recipe), on a phone and on a desktop:
 *  1. open the prototype (reference/callout-v10.html) and our test-build page, run the same recipe in both;
 *  2. every control the prototype shows must exist and be visible in ours with the same tag, id, classes and data
 *     attributes ("missing"); every control ours shows must exist in the prototype ("extra");
 *  3. the main blocks must have the same size within 6 px or 4% ("size");
 *  4. photograph every inventory item in both (unless --no-shots).
 *
 * Usage (from apps/web; the page exists only in a CALLOUT_PARITY=1 build, see next.config.ts):
 *   pnpm parity:build && pnpm parity:start &
 *   pnpm parity [--lib http://localhost:3100/callout-parity] [--only trade,live] [--no-shots] [--jobs 5]
 * Writes .tmp/callout-parity/parity.json and its pictures. Exit code 1 if any control is missing or a page errored.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { BOX, CHECK, DUMP, SEED, TAG } from './page-scripts.mts';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = join(WEB, 'tests/parity');
const OUT = join(WEB, '.tmp/callout-parity');

/* ---- options (same names and defaults as parity.py) ---- */
const argv = process.argv.slice(2);
const opt = (name: string, d: string): string => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : d;
};
const A = {
  lib: opt('--lib', 'http://localhost:3100/callout-parity'),
  proto: opt('--proto', pathToFileURL(join(WEB, 'reference/callout-v10.html')).href),
  only: opt('--only', '').split(',').filter(Boolean),
  shots: !argv.includes('--no-shots'),
  jobs: Number(opt('--jobs', '5')),
};

/* ---- the founder's data ---- */
interface Recipe {
  section: string;
  recipe: string;
  wait: number;
  root: Partial<Record<Mode, string>>;
}
interface Item {
  id: string;
  selectors: string[];
  surfaces: string[];
  shows: 'both' | Mode;
}
type Mode = 'phone' | 'desktop';
type Allow = Record<string, Partial<Record<Mode | 'both', string[]>>>;
const json = <T,>(f: string): T => JSON.parse(readFileSync(join(DATA, f), 'utf8')) as T;
const RECIPES = json<Record<string, Recipe>>('recipes.json');
const INV = json<Item[]>('inventory.json');
const ALLOW = json<Allow>('allow.json');

const MODES: [Mode, [number, number]][] = [
  ['phone', [390, 844]],
  ['desktop', [1440, 900]],
];

/* The page scripts are function expressions as text; turn each into a function so Playwright can call it with an argument. */
// the founder's rules are kept as text so they stay verbatim
const fn = (src: string) => new Function(`return ${src}`)() as (arg: unknown) => unknown;
const dumpFn = fn(DUMP);
const checkFn = fn(CHECK);
const boxFn = fn(BOX);

interface Block {
  d: number;
  sig: string;
  path: string;
  w: number;
  h: number;
}
interface Dump {
  controls: string[];
  blocks: Block[];
}
interface Check {
  missing: string[];
  size: { sig: string; proto: number[]; lib: number[] }[];
  noRoot?: boolean;
}
interface Box {
  sel: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
type Shot = { file: string; sel: string; w: number; h: number } | null;
interface Visit {
  page: Page;
  close: () => Promise<void>;
  err: string | null;
  errors: string[];
  dump: Dump | null;
  shots: Record<string, Shot>;
  root: string;
}

/** Inventory items photographed on this surface: the first surface (with a root for this mode) that lists them. */
function itemsFor(surface: string, mode: Mode): Item[] {
  return INV.filter((it) => {
    if (it.shows !== 'both' && it.shows !== mode) return false;
    const first = it.surfaces.find((s) => RECIPES[s]?.root[mode]);
    return first === surface;
  });
}

async function visit(
  browser: Browser,
  kind: 'proto' | 'lib',
  mode: Mode,
  vp: [number, number],
  name: string,
  rec: Recipe,
): Promise<Visit> {
  const phone = mode === 'phone';
  const ctx = await browser.newContext({
    viewport: { width: vp[0], height: vp[1] },
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.addInitScript(SEED);
  let js: string;
  if (kind === 'proto') {
    await page.addInitScript(TAG);
    await page.goto(A.proto);
    await page.waitForTimeout(1800);
    js = rec.recipe;
  } else {
    if (A.lib.startsWith('file:')) await page.addInitScript('window.CO=window'); // self-test: the prototype against itself
    await page.goto(A.lib);
    try {
      await page.waitForFunction("window.CO && document.querySelector('#app')", undefined, { timeout: 15000 });
    } catch (e) {
      errors.push('library did not start: ' + String(e).slice(0, 120));
    }
    await page.waitForTimeout(1800);
    js = '(function(){with(window.CO){' + rec.recipe + '}})()';
  }
  let err: string | null = null;
  try {
    await page.evaluate(js);
  } catch (e) {
    err = String(e).slice(0, 300);
  }
  await page.waitForTimeout(rec.wait);
  const root = rec.root[mode]!;
  const dump = (await page.evaluate(dumpFn, { root, tagged: kind === 'proto' })) as Dump | null;
  const shots: Record<string, Shot> = {};
  if (A.shots) {
    await page.screenshot({ path: `${OUT}/surf/${name}.${mode}.${kind}.jpg`, type: 'jpeg', quality: 82 });
    for (const it of itemsFor(name, mode)) {
      const b = (await page.evaluate(boxFn, it.selectors)) as Box | null;
      if (!b) {
        shots[it.id] = null;
        continue;
      }
      const pad = Math.max(b.w, b.h) > 60 ? 10 : 28;
      const x = Math.max(0, b.x - pad);
      const y = Math.max(0, b.y - pad);
      const w = Math.min(vp[0] - x, b.w + 2 * pad);
      const h = Math.min(vp[1] - y, b.h + 2 * pad);
      if (w < 4 || h < 4) {
        shots[it.id] = null;
        continue;
      }
      const file = `${it.id}.${mode}.${kind}.jpg`;
      await page.screenshot({
        path: `${OUT}/shots/${file}`,
        type: 'jpeg',
        quality: 86,
        clip: { x, y, width: w, height: h },
      });
      shots[it.id] = { file, sel: b.sel, w: Math.round(b.w), h: Math.round(b.h) };
    }
  }
  return { page, close: () => ctx.close(), err, errors: errors.slice(0, 3), dump, shots, root };
}

/** One surface on one layout: the prototype, then ours, then the comparison both ways. */
async function surface(
  browser: Browser,
  mode: Mode,
  vp: [number, number],
  name: string,
  rec: Recipe,
  res: Record<string, Record<string, unknown>>,
) {
  const P = await visit(browser, 'proto', mode, vp, name, rec);
  const L = await visit(browser, 'lib', mode, vp, name, rec);
  const out: Record<string, unknown> = {
    root: P.root,
    proto: { err: P.err, errors: P.errors, controls: P.dump?.controls.length ?? 0 },
    lib: { err: L.err, errors: L.errors, controls: L.dump?.controls.length ?? 0 },
    shots: { proto: P.shots, lib: L.shots },
  };
  let missing: string[] = [];
  let extra: string[] = [];
  let size: Check['size'] = [];
  if (P.dump === null) out.skip = 'root not in prototype';
  else {
    const chk = (await L.page.evaluate(checkFn, {
      root: P.root,
      sigs: P.dump.controls,
      blocks: P.dump.blocks.filter((b) => b.d <= 2),
    })) as Check;
    const rev = (await P.page.evaluate(checkFn, { root: P.root, sigs: L.dump?.controls ?? [], blocks: [] })) as Check;
    const a = ALLOW[name] ?? {};
    const allow = new Set([...(a[mode] ?? []), ...(a.both ?? []), ...(ALLOW['*']?.both ?? [])]);
    missing = chk.missing.filter((m) => !allow.has(m));
    extra = rev.missing.filter((m) => !allow.has(m));
    size = chk.size;
    Object.assign(out, {
      missing,
      allowed: chk.missing.filter((m) => allow.has(m)),
      extra,
      size,
      noRoot: chk.noRoot ?? false,
    });
  }
  (res[name] ??= { section: rec.section, recipe: rec.recipe })[mode] = out;
  const c = (v: Visit) => String(v.dump?.controls.length ?? 0).padStart(3);
  console.log(
    `${mode.padEnd(8)}${name.padEnd(28)} controls ${c(P)}/${c(L)}  missing ${String(missing.length).padStart(2)}  extra ${String(extra.length).padStart(2)}  size ${String(size.length).padStart(2)}  ${L.err ?? ''} ${L.errors[0] ?? ''}`,
  );
  await P.close();
  await L.close();
}

async function main() {
  mkdirSync(`${OUT}/shots`, { recursive: true });
  mkdirSync(`${OUT}/surf`, { recursive: true });
  const res: Record<string, Record<string, unknown>> = {};
  const browser = await chromium.launch();
  const jobs: (() => Promise<void>)[] = [];
  for (const [mode, vp] of MODES)
    for (const [name, rec] of Object.entries(RECIPES)) {
      if (A.only.length && !A.only.some((o) => name === o || name.startsWith(o + '.'))) continue;
      if (!rec.root[mode]) continue;
      jobs.push(() => surface(browser, mode, vp, name, rec, res));
    }
  /* at most --jobs surfaces at once, like the Python version's semaphore */
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, A.jobs) }, async () => {
      while (next < jobs.length) await jobs[next++]!();
    }),
  );
  await browser.close();

  const tot = { surfaces: 0, missing: 0, extra: 0, size: 0, errors: 0, controls: 0 };
  for (const r of Object.values(res))
    for (const m of ['phone', 'desktop'] as const) {
      const s = r[m] as
        | {
            missing?: string[];
            extra?: string[];
            size?: unknown[];
            lib: { errors: string[]; err: string | null };
            proto: { controls: number };
          }
        | undefined;
      if (!s) continue;
      tot.surfaces++;
      tot.missing += s.missing?.length ?? 0;
      tot.extra += s.extra?.length ?? 0;
      tot.size += s.size?.length ?? 0;
      tot.errors += s.lib.errors.length + (s.lib.err ? 1 : 0);
      tot.controls += s.proto.controls;
    }
  writeFileSync(`${OUT}/parity.json`, JSON.stringify({ totals: tot, surfaces: res }, null, 1));
  console.log(tot);
  process.exit(tot.missing || tot.errors ? 1 : 0);
}

await main();
