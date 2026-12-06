'use client';
// Bouts: Callout bouts and solo sessions, newest first, by state. Each row says who hosts, who plays, the stake, and what each
// player got, and can be hidden from the public Live lists; the room is one click away (Rooms ends the battle). Below the
// list, the bouts made between two days download as CSV (one row per player).
import { useState } from 'react';
import type { AdminBoutRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card, Pill, type Tone } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { useAdminBoutsQuery } from '@/store/api';
import { Empty, ErrorLine, Loading, PageHead, ago, waiting, when } from './admin-ui';
import { go } from './admin-route';
import { ExportCsv } from './export-csv';
import { HideShow } from './hide-show';

type State = '' | 'lobby' | 'live' | 'done' | 'cancelled' | 'hidden';
const TONE: Record<string, Tone> = { lobby: 'signal', live: 'long', done: 'neutral', cancelled: 'short' };
const COLS = 7;
/** why a bout ended before its last bell */
const ENDED: Record<string, string> = {
  host: 'ended by its host',
  admin: 'ended by an admin',
  halt: 'stopped: trading halted',
  fault: 'stopped: a fault',
};
const edgeText = (e: number | null) => (e == null ? '—' : (e > 0 ? '+' : '') + e);
const coinText = (c: number | null) => (c == null ? '—' : (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c));

export function BoutsPage() {
  const [state, setState] = useState<State>('');
  return (
    <>
      <PageHead page="bouts" />
      <Segmented<State>
        label="State"
        value={state}
        onChange={setState}
        options={[
          { value: '', label: 'All' },
          { value: 'lobby', label: 'Lobby' },
          { value: 'live', label: 'Live' },
          { value: 'done', label: 'Done' },
          { value: 'cancelled', label: 'Cancelled' },
          { value: 'hidden', label: 'Hidden' },
        ]}
      />
      <Pages key={state} state={state} />
      <div className="max-w-xl">
        <ExportCsv path="bouts.csv" what="Bouts" />
      </div>
    </>
  );
}

/** pages are kept as separate requests: each "Load more" asks for the next one and the earlier ones stay shown */
function Pages({ state }: { state: State }) {
  const [cursors, setCursors] = useState<number[]>([]);
  const last = cursors.length;
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[880px] text-left text-[14px]">
        <thead className="ed-label-mono text-ink-500">
          <tr>
            <th className="p-3 font-normal">Bout</th>
            <th className="p-3 font-normal">Host</th>
            <th className="p-3 font-normal">State</th>
            <th className="p-3 font-normal">Stake</th>
            <th className="p-3 font-normal">Players · place · Edge · coins</th>
            <th className="p-3 font-normal">Created</th>
            <th className="p-3 font-normal">Live list</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-700">
          {[undefined, ...cursors].map((c, i) => (
            <Page
              key={c ?? 'first'}
              state={state}
              {...(c ? { before: c } : {})}
              more={i === last ? (n) => setCursors([...cursors, n]) : null}
            />
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Page({ state, before, more }: { state: State; before?: number; more: null | ((n: number) => void) }) {
  const q = useAdminBoutsQuery(
    { ...(state === 'hidden' ? { hidden: 'yes' as const } : state ? { state } : {}), ...(before ? { before } : {}) },
    { pollingInterval: before ? 0 : 20_000 },
  );
  if (waiting(q))
    return (
      <tr>
        <td colSpan={COLS} className="p-3">
          <Loading rows={1} />
        </td>
      </tr>
    );
  if (q.isError || !q.data)
    return (
      <tr>
        <td colSpan={COLS} className="p-3">
          <ErrorLine q={q} />
        </td>
      </tr>
    );
  const d = q.data;
  return (
    <>
      {!d.bouts.length && !before && (
        <tr>
          <td colSpan={COLS} className="p-3">
            <Empty title="No bouts here.">Bouts appear as people make them from You › New bout.</Empty>
          </td>
        </tr>
      )}
      {d.bouts.map((b) => (
        <Row key={b.id} b={b} />
      ))}
      {more && d.next && (
        <tr>
          <td colSpan={COLS} className="p-3">
            <Button size="sm" onClick={() => more(d.next!)}>
              Load more
            </Button>
          </td>
        </tr>
      )}
    </>
  );
}

function Row({ b }: { b: AdminBoutRow }) {
  return (
    <tr className="align-top">
      <td className="p-3">
        <button
          type="button"
          className="text-left font-semibold text-signal hover:underline"
          onClick={() => go('rooms', b.room)}
        >
          {b.title}
        </button>
        {b.solo && <span className="ml-2 text-ink-500">solo</span>}
      </td>
      <td className="p-3">{b.host ? '@' + b.host : 'someone'}</td>
      <td className="p-3">
        <Pill tone={TONE[b.state] ?? 'neutral'}>{b.state}</Pill>
        {b.ended && b.ended !== 'finished' && <div className="mt-1 text-[12px] text-ink-500">{ENDED[b.ended]}</div>}
      </td>
      <td className="p-3 tabular-nums">{b.solo ? '—' : b.stake}</td>
      <td className="p-3">
        <ul className="flex flex-col gap-1">
          {b.players.map((p, i) => (
            <li key={i} className="text-ink-300">
              <span className="font-semibold text-paper">{p.handle ? '@' + p.handle : 'someone'}</span>
              {p.place != null || p.edge != null || p.coins != null
                ? ` · #${p.place ?? '—'} · ${edgeText(p.edge)} · ${coinText(p.coins)}`
                : ` · ${p.state}`}
            </li>
          ))}
        </ul>
      </td>
      <td className="p-3 text-ink-300" title={when(b.at)}>
        {ago(b.at)}
      </td>
      <td className="p-3">
        <HideShow
          room={b.room}
          name={b.title}
          hidden={!!b.hidden}
          over={b.state === 'done' || b.state === 'cancelled'}
        />
      </td>
    </tr>
  );
}
