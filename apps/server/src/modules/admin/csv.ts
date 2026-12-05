// CSV for the admin exports: quoted where needed, a text cell that a spreadsheet would run as a formula made plain text
// (people choose their handles and bout titles), and sent in batches so a large export is never built in memory at once.
import { Readable } from 'node:stream';
import type { AdminExportQuery } from '@earnduel/contract';
import { fail } from '../../core/errors';
import { DAY_MS } from '../points/rules';

export type Cell = string | number | null | undefined;

export function csvCell(v: Cell): string {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}
export const csvLine = (cells: Cell[]) => cells.map(csvCell).join(',') + '\r\n';

const BATCH = 1000;

/** the header, then batch after batch until `next` has no more or `cap` rows went out; `next(after, n)` returns up to `n`
 *  rows following the cursor `after` (undefined: from the start) */
export function csvStream<R, C>(o: {
  header: string[];
  cap: number;
  next: (after: C | undefined, n: number) => Promise<R[]>;
  cursor: (r: R) => C;
  cells: (r: R) => Cell[];
}): Readable {
  async function* lines() {
    yield csvLine(o.header);
    let after: C | undefined;
    let left = o.cap;
    while (left > 0) {
      const n = Math.min(BATCH, left);
      const rows = await o.next(after, n);
      if (!rows.length) return;
      yield rows.map((r) => csvLine(o.cells(r))).join('');
      if (rows.length < n) return;
      left -= rows.length;
      after = o.cursor(rows[rows.length - 1]!);
    }
  }
  return Readable.from(lines(), { objectMode: false });
}

/** the moments an export's two days cover (both included; either may be left out) */
export function dayRange(q: AdminExportQuery): { from: number | undefined; until: number | undefined } {
  const at = (d: string | undefined) => {
    if (!d) return undefined;
    const t = Date.parse(d + 'T00:00:00Z');
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) fail(400, 'bad_date', `${d} is not a date`);
    return t;
  };
  const from = at(q.from),
    to = at(q.to);
  if (from !== undefined && to !== undefined && to < from) fail(400, 'bad_range', 'the last day is before the first');
  return { from, until: to === undefined ? undefined : to + DAY_MS };
}
