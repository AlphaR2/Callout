'use client';
// The admin's People tab: find a person and see their card (broadcast access and who gave it, badges, rooms hosted and
// played); everyone who may broadcast; what people reported; and scored results with a way to take one out of the scoring
// (and put it back). Every action asks why and lands in the audit list; the server rebuilds the ratings and points without
// a voided result.
import { useState } from 'react';
import type { AdminPerson } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Card, Pill, Skeleton } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import {
  useAdminBadgeMutation,
  useAdminGrantMutation,
  useAdminGrantsQuery,
  useAdminPeopleQuery,
  useAdminPersonQuery,
  useAdminReportResolveMutation,
  useAdminReportsQuery,
  useAdminResultVoidMutation,
  useAdminResultsQuery,
} from '@/store/api';

const when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

export function PeopleView() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <>
      <FindPerson picked={picked} onPick={setPicked} />
      {picked && <PersonCard id={picked} onClose={() => setPicked(null)} />}
      <BroadcastAccess onPick={setPicked} />
      <Reports />
      <Results />
    </>
  );
}

/** by handle (or its start), name, or an exact email address */
function FindPerson({ picked, onPick }: { picked: string | null; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const found = useAdminPeopleQuery(term, { skip: term.length < 2 });
  return (
    <Card className="flex flex-col gap-3 p-4" label="Find a person">
      <h2 className="font-semibold">Find a person</h2>
      <TextField
        label="Handle, name or email"
        placeholder="@handle"
        autoCapitalize="none"
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {term.length >= 2 &&
        (found.isFetching && !found.data ? (
          <Skeleton className="h-10" />
        ) : !found.data?.length ? (
          <p className="text-[13px] text-ink-500">No one found.</p>
        ) : (
          <ul className="divide-y divide-ink-700">
            {found.data.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onPick(p.id)}
                  aria-pressed={picked === p.id}
                  className="flex w-full flex-wrap items-center gap-3 py-2 text-left text-[14px] hover:text-paper"
                >
                  <span className="font-semibold">{p.handle ? '@' + p.handle : p.displayName}</span>
                  <span className="text-ink-300">{p.displayName}</span>
                  <span className="font-mono text-[12px] text-ink-500">{p.email}</span>
                  {p.grants.includes('broadcast') && <Pill tone="signal">can broadcast</Pill>}
                </button>
              </li>
            ))}
          </ul>
        ))}
    </Card>
  );
}

function PersonCard({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useAdminPersonQuery(id);
  const p = q.data;
  return (
    <Card className="flex flex-col gap-4 p-4" label="Person">
      {!p ? (
        <p className="text-[13px] text-ink-500">{q.isError ? messageOf(q.error) : 'Loading…'}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-[18px] font-semibold">{p.handle ? '@' + p.handle : p.displayName}</h2>
              <span className="text-[13px] text-ink-300">
                {p.displayName} · <span className="font-mono">{p.email}</span> · joined {when(p.joinedAt).slice(0, 10)}
              </span>
              <span className="text-[13px] text-ink-500">
                hosted {p.hosted} · played {p.played}
                {p.handle && (
                  <>
                    {' · '}
                    <a
                      className="text-signal underline-offset-2 hover:underline"
                      href={'/u/' + p.handle}
                      target="_blank"
                      rel="noreferrer"
                    >
                      profile
                    </a>
                  </>
                )}
              </span>
            </div>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
          <Access person={p} />
          {p.handle && <PersonBadges handle={p.handle} badges={p.badges.map((b) => b.label)} />}
        </>
      )}
    </Card>
  );
}

/** broadcast access: give or take away, with a reason for the audit list */
function Access({ person }: { person: AdminPerson }) {
  const [note, setNote] = useState('');
  const [grant, { isLoading }] = useAdminGrantMutation();
  const on = person.grants.includes('broadcast');
  const given = person.granted.find((g) => g.grant === 'broadcast');
  const change = (to: boolean) => {
    if (note.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void grant({ id: person.id, grant: 'broadcast', on: to, note: note.trim() })
      .unwrap()
      .then(() => {
        setNote('');
        toast.ok(to ? 'They can broadcast now' : 'Broadcast access taken away', 'From their next battle.');
      })
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ink-700 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Broadcast</span>
        {on ? <Pill tone="signal">allowed</Pill> : <Pill>not allowed</Pill>}
        {given && (
          <span className="text-[13px] text-ink-500">
            by {given.by}, {when(given.at)}: {given.note}
          </span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <TextField
          label="Why"
          placeholder="a few words for the audit list"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button variant={on ? 'secondary' : 'primary'} loading={isLoading} onClick={() => change(!on)}>
          {on ? 'Take away' : 'Let them broadcast'}
        </Button>
      </div>
    </div>
  );
}

function PersonBadges({ handle, badges }: { handle: string; badges: string[] }) {
  const [badge, setBadge] = useState(BADGES[0]!.id);
  const [give, { isLoading }] = useAdminBadgeMutation();
  const run = (grant: boolean) =>
    void give({ handle, badge, grant })
      .unwrap()
      .then((o) =>
        toast.ok(
          grant ? 'Badge given' : 'Badge taken away',
          o.badges.map((b) => b.label).join(', ') || 'no badges now',
        ),
      )
      .catch((e) => toast.error('Not done', messageOf(e)));
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ink-700 p-3">
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold">Badges</span>
        <span className="text-[13px] text-ink-500">
          {badges.length ? badges.join(', ') : 'none'}. An admin gives Verified, Verified creator and Partner; the rest
          are earned.
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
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
    </div>
  );
}

/** everyone who may broadcast: who allowed it, when and why */
function BroadcastAccess({ onPick }: { onPick: (id: string) => void }) {
  const q = useAdminGrantsQuery('broadcast');
  const rows = q.data ?? [];
  return (
    <Card className="flex flex-col gap-3 p-4" label="Who can broadcast">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Who can broadcast</h2>
        <p className="text-[13px] text-ink-500">
          Broadcasting is off for everyone else: their battles can still be recorded on their own computer.
        </p>
      </div>
      {!q.data ? (
        <p className="text-[13px] text-ink-500">{q.isError ? messageOf(q.error) : 'Loading…'}</p>
      ) : !rows.length ? (
        <p className="text-[13px] text-ink-500">No one yet. Find a person above to let them.</p>
      ) : (
        <ul className="divide-y divide-ink-700">
          {rows.map((g) => (
            <li key={g.person.id}>
              <button
                type="button"
                onClick={() => onPick(g.person.id)}
                className="flex w-full flex-wrap items-center gap-3 py-2 text-left text-[14px] hover:text-paper"
              >
                <span className="font-semibold">{g.person.handle ? '@' + g.person.handle : g.person.displayName}</span>
                <span className="text-ink-500">
                  by {g.by}, {when(g.at)}: {g.note}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Results() {
  const [room, setRoom] = useState('');
  const [why, setWhy] = useState('');
  const q = useAdminResultsQuery(room.trim() ? { room: room.trim() } : {});
  const [change, { isLoading }] = useAdminResultVoidMutation();
  const rows = q.data ?? [];
  const page = usePage(rows, undefined, room.trim());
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
            : 'The latest scored results. Voiding a result removes it from the scoring, and everything is rebuilt without it.'}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Room id"
          aside="empty: the latest"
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
          {room.trim() ? 'No scored results in that room.' : 'No results scored yet.'}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead className="ed-label-mono text-ink-500">
                <tr>
                  {['Room', 'Person', 'Finish', 'State', ''].map((h) => (
                    <th key={h} className="p-2 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {page.items.map((r) => (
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
          <Pager {...page.pager} label="Results" />
        </>
      )}
    </Card>
  );
}

const BADGES = [
  { id: 'verified', label: 'Verified' },
  { id: 'verified_creator', label: 'Verified creator' },
  { id: 'partner', label: 'Partner' },
];

/** what people reported (callouts and profiles): read, then dismiss it or cancel the callout it is about */
function Reports() {
  const q = useAdminReportsQuery('open');
  const [resolve, { isLoading }] = useAdminReportResolveMutation();
  const [note, setNote] = useState('');
  const rows = q.data ?? [];
  const page = usePage(rows);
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
        <p className="text-[13px] text-ink-500">What people reported: callouts (names, harassment) and profiles.</p>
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
        <>
          <ul className="divide-y divide-ink-700">
            {page.items.map((r) => (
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
          <Pager {...page.pager} label="Reports" />
        </>
      )}
    </Card>
  );
}
