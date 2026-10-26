'use client';
// Callouts: the challenges people send each other, newest first, by state. Read only; reports about a callout are in Moderation.
import { useState } from 'react';
import type { AdminCalloutRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card, Pill, type Tone } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { useAdminCalloutsQuery } from '@/store/api';
import { Empty, ErrorLine, Loading, PageHead, ago, waiting, when } from './admin-ui';
import { go } from './admin-route';

type State = '' | 'open' | 'accepted' | 'live' | 'done' | 'declined' | 'cancelled' | 'expired';
const TONE: Record<string, Tone> = {
  open: 'signal',
  accepted: 'signal',
  live: 'long',
  done: 'neutral',
  declined: 'amber',
  cancelled: 'short',
  expired: 'neutral',
};

export function CalloutsPage() {
  const [state, setState] = useState<State>('');
  return (
    <>
      <PageHead page="callouts" />
      <Segmented<State>
        label="State"
        value={state}
        onChange={setState}
        options={[
          { value: '', label: 'All' },
          { value: 'open', label: 'Open' },
          { value: 'accepted', label: 'Accepted' },
          { value: 'live', label: 'Live' },
          { value: 'done', label: 'Done' },
          { value: 'declined', label: 'Declined' },
          { value: 'expired', label: 'Expired' },
        ]}
      />
      <Pages key={state} state={state} />
    </>
  );
}

/** pages are kept as separate requests: each "Load more" asks for the next one and the earlier ones stay shown */
function Pages({ state }: { state: State }) {
  const [cursors, setCursors] = useState<number[]>([]);
  const last = cursors.length;
  return (
    <div className="flex flex-col gap-3">
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-[14px]">
          <thead className="ed-label-mono text-ink-500">
            <tr>
              <th className="p-3 font-normal">From</th>
              <th className="p-3 font-normal">To</th>
              <th className="p-3 font-normal">State</th>
              <th className="p-3 font-normal">Round</th>
              <th className="p-3 font-normal">Broadcast</th>
              <th className="p-3 font-normal">Winner</th>
              <th className="p-3 font-normal">Sent</th>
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
    </div>
  );
}

function Page({ state, before, more }: { state: State; before?: number; more: null | ((n: number) => void) }) {
  const q = useAdminCalloutsQuery(
    { ...(state ? { state } : {}), ...(before ? { before } : {}) },
    { pollingInterval: before ? 0 : 20_000 },
  );
  if (waiting(q))
    return (
      <tr>
        <td colSpan={7} className="p-3">
          <Loading rows={1} />
        </td>
      </tr>
    );
  if (q.isError || !q.data)
    return (
      <tr>
        <td colSpan={7} className="p-3">
          <ErrorLine q={q} />
        </td>
      </tr>
    );
  const d = q.data;
  return (
    <>
      {!d.callouts.length && !before && (
        <tr>
          <td colSpan={7} className="p-3">
            <Empty title="No callouts here.">Callouts appear as people challenge each other from a profile.</Empty>
          </td>
        </tr>
      )}
      {d.callouts.map((c) => (
        <Row key={c.id} c={c} />
      ))}
      {more && d.next && (
        <tr>
          <td colSpan={7} className="p-3">
            <Button size="sm" onClick={() => more(d.next!)}>
              Load more
            </Button>
          </td>
        </tr>
      )}
    </>
  );
}

function Row({ c }: { c: AdminCalloutRow }) {
  return (
    <tr>
      <td className="p-3 font-semibold">{c.challenger ? '@' + c.challenger : 'someone'}</td>
      <td className="p-3">{c.players.length ? c.players.map((p) => '@' + p).join(', ') : '—'}</td>
      <td className="p-3">
        <Pill tone={TONE[c.state] ?? 'neutral'}>{c.state}</Pill>
      </td>
      <td className="p-3 text-ink-300">
        {c.roundMin} min · {c.mode}
      </td>
      <td className="p-3">{c.broadcast ? <Pill tone="signal">on</Pill> : <span className="text-ink-500">off</span>}</td>
      <td className="p-3">
        {c.winner ? (
          '@' + c.winner
        ) : c.room ? (
          <button type="button" className="text-signal hover:underline" onClick={() => go('rooms', c.room!)}>
            room
          </button>
        ) : (
          <span className="text-ink-500">—</span>
        )}
      </td>
      <td className="p-3 text-ink-300" title={when(c.at)}>
        {ago(c.at)}
      </td>
    </tr>
  );
}
