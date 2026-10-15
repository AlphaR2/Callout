'use client';
// The admin's People tab: scored results the engine flagged (two people from one device or address) with a way to take
// one out of the scoring (and put it back), and the badges an operator gives. Every action is confirmed, asks why, and
// lands in the audit list; the server rebuilds the ratings and points without the voided result.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Card, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import {
  useAdminBadgeMutation,
  useAdminReportResolveMutation,
  useAdminReportsQuery,
  useAdminResultVoidMutation,
  useAdminResultsQuery,
} from '@/store/api';

const when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

export function PeopleView() {
  return (
    <>
      <Reports />
      <FlaggedResults />
      <Badges />
    </>
  );
}

function FlaggedResults() {
  const [room, setRoom] = useState('');
  const [why, setWhy] = useState('');
  const q = useAdminResultsQuery(room.trim() ? { room: room.trim() } : { flagged: true });
  const [change, { isLoading }] = useAdminResultVoidMutation();
  const rows = q.data ?? [];
  const act = (r: { room: string; user: string; voided: boolean }) => {
    if (why.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void change({ room: r.room, user: r.user, why: why.trim(), void: !r.voided })
      .unwrap()
      .then(() => toast.ok(r.voided ? 'Put back in the scoring' : 'Taken out of the scoring'))
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <Card className="flex flex-col gap-4 p-4" label="Results">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Results</h2>
        <p className="text-[13px] text-ink-500">
          {room.trim()
            ? 'Every scored result in that room.'
            : 'Flagged: two people in one room who signed in from the same address (or the same address and browser). A flag changes no score; voiding a result removes it and everything is rebuilt.'}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Room id"
          aside="empty: flagged ones"
          placeholder="rm_…"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        />
        <TextField
          label="Why (for the audit list)"
          value={why}
          maxLength={200}
          onChange={(e) => setWhy(e.target.value)}
        />
      </div>
      {q.isLoading ? (
        <Skeleton className="h-16" />
      ) : q.isError ? (
        <p role="alert" className="text-short">
          {messageOf(q.error)}
        </p>
      ) : !rows.length ? (
        <p className="text-[14px] text-ink-300">
          {room.trim() ? 'No scored results in that room.' : 'Nothing flagged.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[14px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                {['Room', 'Person', 'Finish', 'Flag', 'State', ''].map((h) => (
                  <th key={h} className="p-2 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {rows.map((r) => (
                <tr key={r.room + r.user}>
                  <td className="p-2">
                    <span className="font-semibold">{r.roomName}</span>
                    <span className="block font-mono text-[12px] text-ink-500">
                      {r.room} · {when(r.at)}
                    </span>
                  </td>
                  <td className="p-2">
                    {r.handle ? '@' + r.handle : <span className="text-ink-500">no handle</span>}
                    <span className="block font-mono text-[12px] text-ink-500">{r.user}</span>
                  </td>
                  <td className="p-2 font-mono tabular-nums">
                    {r.finish}/{r.players}
                  </td>
                  <td className="p-2">
                    {r.flag ? (
                      <Pill tone="amber">{r.flag.replace('_', ' ')}</Pill>
                    ) : (
                      <span className="text-ink-500">–</span>
                    )}
                  </td>
                  <td className="p-2">
                    {r.voided ? (
                      <Pill tone="short">voided{r.voidWhy ? `: ${r.voidWhy}` : ''}</Pill>
                    ) : (
                      <Pill tone="long">counts</Pill>
                    )}
                  </td>
                  <td className="p-2">
                    <Button
                      size="sm"
                      variant={r.voided ? 'secondary' : 'danger'}
                      loading={isLoading}
                      onClick={() => act(r)}
                    >
                      {r.voided ? 'Put back' : 'Void'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const BADGES = [
  { id: 'verified', label: 'Verified' },
  { id: 'verified_creator', label: 'Verified creator' },
  { id: 'partner', label: 'Partner' },
];

function Badges() {
  const [handle, setHandle] = useState('');
  const [badge, setBadge] = useState(BADGES[0]!.id);
  const [give, { isLoading }] = useAdminBadgeMutation();
  const run = (grant: boolean) => {
    const h = handle.trim().replace(/^@/, '').toLowerCase();
    if (!h) return toast.error('Whose badge?', 'Type a handle.');
    void give({ handle: h, badge, grant })
      .unwrap()
      .then((o) =>
        toast.ok(
          grant ? 'Badge given' : 'Badge taken away',
          o.badges.map((b) => b.label).join(', ') || 'no badges now',
        ),
      )
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <Card className="flex flex-col gap-4 p-4" label="Badges">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Badges</h2>
        <p className="text-[13px] text-ink-500">
          The ones an operator gives. The rest (first win, podium…) are earned and cannot be handed out.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <TextField
          label="Handle"
          placeholder="@handle"
          autoCapitalize="none"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor="admin-badge" className="ed-label-mono text-ink-300">
            Badge
          </label>
          <select
            id="admin-badge"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="h-12 rounded-xl border border-ink-700 bg-ink-900 px-4 text-[16px] text-paper"
          >
            {BADGES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <Button variant="primary" loading={isLoading} onClick={() => run(true)}>
            Give
          </Button>
          <Button variant="secondary" loading={isLoading} onClick={() => run(false)}>
            Take away
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** what people reported (callouts and profiles): read, then dismiss it or cancel the callout it is about */
function Reports() {
  const q = useAdminReportsQuery('open');
  const [resolve, { isLoading }] = useAdminReportResolveMutation();
  const [note, setNote] = useState('');
  const rows = q.data ?? [];
  const act = (id: number, action: 'dismiss' | 'cancel_callout') => {
    if (note.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void resolve({ id, action, note: note.trim() })
      .unwrap()
      .then(() => toast.ok(action === 'dismiss' ? 'Dismissed' : 'Callout cancelled'))
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <Card className="flex flex-col gap-4 p-4" label="Reports">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Reports {rows.length > 0 && <Pill tone="amber">{rows.length} open</Pill>}</h2>
        <p className="text-[13px] text-ink-500">
          What people reported: callouts (abuse in the trash talk, names) and profiles.
        </p>
      </div>
      <TextField
        label="Why (for the audit list)"
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
      />
      {q.isLoading ? (
        <Skeleton className="h-16" />
      ) : q.isError ? (
        <p role="alert" className="text-short">
          {messageOf(q.error)}
        </p>
      ) : !rows.length ? (
        <p className="text-[14px] text-ink-300">Nothing to read.</p>
      ) : (
        <ul className="divide-y divide-ink-700">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-[14px]">
              <Pill tone="neutral">{r.kind}</Pill>
              <a
                className="font-mono text-signal underline-offset-2 hover:underline"
                href={r.kind === 'callout' ? `/x/${r.target}` : `/u/${r.target}`}
                target="_blank"
                rel="noreferrer"
              >
                {r.kind === 'callout' ? r.target : '@' + r.target}
              </a>
              <span className="min-w-0 flex-1 basis-60">{r.why}</span>
              <span className="text-[12px] text-ink-500">{when(r.at)}</span>
              <Button size="sm" variant="secondary" loading={isLoading} onClick={() => act(r.id, 'dismiss')}>
                Dismiss
              </Button>
              {r.kind === 'callout' && (
                <Button size="sm" variant="danger" loading={isLoading} onClick={() => act(r.id, 'cancel_callout')}>
                  Cancel the callout
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
