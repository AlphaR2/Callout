'use client';
// People: everyone with an account, newest first, narrowed by a filter or found by handle, name or exact email. Open a person for
// the whole picture: profile, how they have played, what they may do and who allowed it, their broadcast minutes against their
// limit, badges, their coins and ledger, the rooms they were in, private notes and every admin action taken on them. Email addresses are masked;
// revealing one needs a reason and is recorded. What an analyst sees is the same, without the buttons.
import { useState } from 'react';
import type { AdminPerson, AdminPersonRow, PeopleFilter } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { TextAreaField, TextField, inputClass } from '@/components/ui/field';
import { Card, Facts, Notice, Pill } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import {
  useAdminBadgeMutation,
  useAdminEmailRevealMutation,
  useAdminGrantMutation,
  useAdminLimitMutation,
  useAdminNoteAddMutation,
  useAdminPeopleQuery,
  useAdminPersonQuery,
} from '@/store/api';
import {
  Empty,
  ErrorLine,
  Loading,
  Meter,
  PageHead,
  ReasonDialog,
  ago,
  day,
  num,
  useCan,
  useDebounced,
  waiting,
  when,
} from './admin-ui';
import { go } from './admin-route';
import { PersonCoins } from './coins';
import { ExportCsv } from './export-csv';
import { sentence } from './help-content';
import { InfoTip } from './info';
import { BoardExclude } from './season';

const FILTERS: Array<{ value: PeopleFilter; label: string; hint: string }> = [
  { value: 'recent', label: 'Newest', hint: 'Everyone, newest first' },
  { value: 'access', label: 'Can broadcast', hint: 'People an admin let broadcast' },
  { value: 'hosts', label: 'Hosts', hint: 'People who hosted a room' },
  { value: 'badged', label: 'Badged', hint: 'People with a badge' },
  { value: 'reported', label: 'Reported', hint: 'People with an open report about them' },
  { value: 'limited', label: 'Limited', hint: 'People with their own monthly broadcast limit' },
];

/** a Solana address shortened for reading: 9Qm4…a2Lx */
const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

export function PeoplePage({ openId }: { openId: string | null }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<PeopleFilter>('recent');
  const term = useDebounced(q.trim());
  const searching = term.length >= 2;
  return (
    <>
      <PageHead page="people" />
      <div className="flex flex-col gap-3">
        <input
          className={inputClass}
          placeholder="Find someone: @handle, name, or an exact email address"
          aria-label="Find a person"
          autoCapitalize="none"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Segmented<PeopleFilter>
          label="People"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((f) => ({ value: f.value, label: f.label, hint: f.hint }))}
        />
      </div>
      <PeoplePages key={`${searching ? term : ''}|${filter}`} q={searching ? term : ''} filter={filter} />
      <div className="max-w-xl">
        <ExportCsv path="people.csv" what="People" />
      </div>
      <PersonSheet id={openId} />
    </>
  );
}

/** the pages are separate requests: "Load more" asks for the next and the earlier ones stay shown */
function PeoplePages({ q, filter }: { q: string; filter: PeopleFilter }) {
  const [cursors, setCursors] = useState<number[]>([]);
  return (
    <Card className="divide-y divide-ink-700">
      {[undefined, ...cursors].map((c, i) => (
        <PeoplePageList
          key={c ?? 'first'}
          q={q}
          filter={filter}
          {...(c ? { before: c } : {})}
          first={i === 0}
          more={i === cursors.length ? (n) => setCursors([...cursors, n]) : null}
        />
      ))}
    </Card>
  );
}

function PeoplePageList({
  q,
  filter,
  before,
  first,
  more,
}: {
  q: string;
  filter: PeopleFilter;
  before?: number;
  first: boolean;
  more: null | ((n: number) => void);
}) {
  const res = useAdminPeopleQuery({ filter, ...(q ? { q } : {}), ...(before ? { before } : {}) });
  if (waiting(res))
    return (
      <div className="p-4">
        <Loading rows={1} />
      </div>
    );
  if (res.isError || !res.data)
    return (
      <div className="p-4">
        <ErrorLine q={res} />
      </div>
    );
  const { people, next } = res.data;
  return (
    <>
      {first && !people.length && (
        <div className="p-4">
          <Empty title={q ? 'No one found.' : 'No one matches.'}>
            {q
              ? 'Search by the start of a handle, part of a name, or a whole email address.'
              : filter === 'recent'
                ? 'No one has signed up yet.'
                : 'No one has this yet. Try another filter.'}
          </Empty>
        </div>
      )}
      {people.map((p) => (
        <PersonRow key={p.id} p={p} />
      ))}
      {more && next && (
        <div className="p-3">
          <Button size="sm" onClick={() => more(next)}>
            Load more
          </Button>
        </div>
      )}
    </>
  );
}

function PersonRow({ p }: { p: AdminPersonRow }) {
  return (
    <button
      type="button"
      onClick={() => go('people', p.id)}
      className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-ink-800/50"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-ink-800 font-mono text-[13px] text-ink-300 uppercase"
      >
        {(p.handle ?? p.displayName).slice(0, 2)}
      </span>
      <span className="flex min-w-0 flex-1 basis-48 flex-col">
        <span className="font-semibold">{p.handle ? '@' + p.handle : p.displayName}</span>
        <span className="truncate text-[13px] text-ink-300">
          {p.displayName} · <span className="font-mono text-ink-500">{p.email}</span>
        </span>
      </span>
      {!p.onboarded && <Pill tone="amber">setting up</Pill>}
      {p.grants.includes('broadcast') && <Pill tone="signal">can broadcast</Pill>}
      <span className="text-[13px] text-ink-500" title={when(p.joinedAt)}>
        joined {ago(p.joinedAt)}
      </span>
    </button>
  );
}

/* ---------------- one person ---------------- */
function PersonSheet({ id }: { id: string | null }) {
  const q = useAdminPersonQuery(id ?? '', { skip: !id });
  const p = q.data;
  return (
    <Sheet
      open={!!id}
      onOpenChange={(o) => !o && go('people')}
      wide
      kicker="Person"
      title={p ? (p.handle ? '@' + p.handle : p.displayName) : 'Loading…'}
      {...(p ? { description: `${p.displayName} · joined ${day(p.joinedAt)}` } : {})}
    >
      {!id ? null : !p ? q.error ? <ErrorLine q={q} /> : <Loading rows={2} /> : <PersonBody key={p.id} p={p} />}
    </Sheet>
  );
}

function PersonBody({ p }: { p: AdminPerson }) {
  const can = useCan();
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center gap-2">
        {p.onboarded ? <Pill tone="long">onboarded</Pill> : <Pill tone="amber">setting up</Pill>}
        <Pill>{p.profile.privacy} profile</Pill>
        {p.grants.includes('broadcast') && <Pill tone="signal">can broadcast</Pill>}
        {p.badges.map((b) => (
          <Pill key={b.id} tone="violet">
            {b.label}
          </Pill>
        ))}
        {p.handle && (
          <a
            className="text-[13px] text-signal underline-offset-2 hover:underline"
            href={'/u/' + p.handle}
            target="_blank"
            rel="noreferrer"
          >
            public profile
          </a>
        )}
      </div>

      <Facts
        rows={[
          ['Rooms hosted · played', `${p.hosted} · ${p.played}`],
          ['Scored results', num(p.record.results)],
          ['Contests · wins · podiums', `${p.record.contests} · ${p.record.wins} · ${p.record.podiums}`],
          ['Followers · following', `${p.follows.followers} · ${p.follows.following}`],
          ['Callouts sent · received', `${p.callouts.sent} · ${p.callouts.received}`],
          ['Reports about them (open) · by them', `${p.reports.about} (${p.reports.openAbout}) · ${p.reports.by}`],
          [
            'Wallet',
            p.walletInfo
              ? `${short(p.walletInfo.address)} · ${p.walletInfo.kind === 'created' ? 'created with email' : 'connected'}${p.walletInfo.provider ? ' · ' + p.walletInfo.provider : ''} · since ${when(p.walletInfo.linkedAt)}`
              : p.wallet
                ? 'yes'
                : 'none',
          ],
          ['Who may call them out', p.profile.callouts],
        ]}
      />
      {p.walletLog.length > 0 && (
        <details className="rounded-xl border border-ink-700 p-3 text-[14px]">
          <summary className="cursor-pointer font-semibold">Wallet history ({p.walletLog.length})</summary>
          <ul className="mt-2 flex flex-col gap-1 text-ink-300">
            {p.walletLog.map((w, i) => (
              <li key={i}>
                {w.action === 'link' ? 'Linked' : 'Unlinked'} <span className="font-mono">{short(w.address)}</span>
                {w.provider ? ` (${w.provider})` : ''} · {when(w.at)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {p.profile.bio && (
        <p className="rounded-xl border border-ink-700 p-3 text-[14px] text-ink-300">{p.profile.bio}</p>
      )}

      <BroadcastSection p={p} canAct={can.act} />
      {p.handle && <BadgesSection handle={p.handle} badges={p.badges.map((b) => b.label)} canAct={can.act} />}
      <EmailSection p={p} canAct={can.act} />
      <PersonCoins id={p.id} />
      <section className="flex flex-col gap-2 rounded-xl border border-ink-700 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-1 font-semibold">
            Boards
            <InfoTip term="season.excluded" />
          </h3>
          {p.excluded ? <Pill tone="amber">excluded</Pill> : <Pill tone="long">shown</Pill>}
          <span className="ml-auto">
            <BoardExclude id={p.id} name={p.handle ? '@' + p.handle : p.displayName} excluded={!!p.excluded} />
          </span>
        </div>
        {p.excluded && (
          <p className="text-[13px] text-ink-500">
            {p.excluded.by}, {when(p.excluded.at)}: {p.excluded.why}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Recent rooms</h3>
        {!p.recent.length ? (
          <p className="text-[14px] text-ink-300">No rooms yet.</p>
        ) : (
          <ul className="divide-y divide-ink-700 rounded-xl border border-ink-700">
            {p.recent.map((r) => (
              <li key={r.room + r.role}>
                <button
                  type="button"
                  onClick={() => go('rooms', r.room)}
                  className="flex w-full flex-wrap items-center gap-3 px-3 py-2 text-left text-[14px] hover:bg-ink-800/50"
                >
                  <span className="font-semibold">{r.name}</span>
                  <Pill>{r.role === 'host' ? 'hosted' : 'played'}</Pill>
                  <Pill>{r.state}</Pill>
                  <span className="ml-auto text-[13px] text-ink-500">{ago(r.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NotesSection p={p} canAct={can.act} />

      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          Admin history
          <InfoTip term="audit" />
        </h3>
        {!p.trail.length ? (
          <p className="text-[14px] text-ink-300">No admin has done anything to this person yet.</p>
        ) : (
          <ul className="divide-y divide-ink-700 rounded-xl border border-ink-700">
            {p.trail.map((t, i) => (
              <li key={`${t.at}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 text-[14px]">
                <span>
                  <span className="font-semibold">{t.actor}</span> {sentence(t)}
                </span>
                <span className="text-[12px] text-ink-500">{when(t.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** access (give or take away, with a reason) and the monthly limit */
function BroadcastSection({ p, canAct }: { p: AdminPerson; canAct: boolean }) {
  const [note, setNote] = useState('');
  const [grant, granting] = useAdminGrantMutation();
  const [minutes, setMinutes] = useState('');
  const [limitNote, setLimitNote] = useState('');
  const [setLimit, limiting] = useAdminLimitMutation();
  const on = p.grants.includes('broadcast');
  const given = p.granted.find((g) => g.grant === 'broadcast');
  const u = p.usage;
  const change = (to: boolean) => {
    if (note.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void grant({ id: p.id, grant: 'broadcast', on: to, note: note.trim() })
      .unwrap()
      .then(() => {
        setNote('');
        toast.ok(to ? 'They can broadcast now' : 'Broadcast access taken away', 'From their next battle.');
      })
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  const saveLimit = (to: number | null) => {
    if (limitNote.trim().length < 3) return toast.error('Say why', 'A few words for the audit list.');
    void setLimit({ id: p.id, minutes: to, note: limitNote.trim() })
      .unwrap()
      .then(() => {
        setLimitNote('');
        setMinutes('');
        toast.ok(to == null ? 'Back to the default limit' : `Limit set to ${to} minutes a month`);
      })
      .catch((e) => toast.error('Not done', messageOf(e)));
  };
  const n = Number(minutes);
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-ink-700 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          Broadcast
          <InfoTip term="access" />
        </h3>
        {on ? <Pill tone="signal">allowed</Pill> : <Pill>not allowed</Pill>}
        {given && (
          <span className="text-[13px] text-ink-500">
            by {given.by}, {when(given.at)}: {given.note}
          </span>
        )}
      </div>

      {canAct && (
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <TextField
            label="Why"
            placeholder="a few words for the audit list"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button variant={on ? 'secondary' : 'primary'} loading={granting.isLoading} onClick={() => change(!on)}>
            {on ? 'Take away' : 'Let them broadcast'}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-ink-700 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-[14px] font-semibold">
            This month ({u.month})
            <InfoTip term="usage" />
          </span>
          <span className="font-mono text-[14px] tabular-nums">
            {num(u.minutes)} min · {u.shows} show{u.shows === 1 ? '' : 's'}
          </span>
          <Meter value={u.minutes} max={u.limit} />
        </div>
        <p className="flex items-center gap-1 text-[13px] text-ink-300">
          {u.limit == null
            ? 'No monthly limit.'
            : u.limitFrom === 'person'
              ? `Their own limit: ${num(u.limit)} minutes a month.`
              : `The server default: ${num(u.limit)} minutes a month.`}
          <InfoTip term="limit" />
        </p>
        {canAct &&
          (on ? (
            <div className="grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
              <TextField
                label="Minutes a month"
                inputMode="numeric"
                placeholder="e.g. 120"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))}
              />
              <TextField
                label="Why"
                placeholder="a few words"
                value={limitNote}
                onChange={(e) => setLimitNote(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  loading={limiting.isLoading}
                  disabled={!(n >= 1)}
                  onClick={() => saveLimit(n)}
                >
                  Set limit
                </Button>
                {u.limitFrom === 'person' && (
                  <Button loading={limiting.isLoading} onClick={() => saveLimit(null)}>
                    Clear
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-ink-500">Give them broadcast access first: the limit belongs to it.</p>
          ))}
      </div>
    </section>
  );
}

const BADGES = [
  { id: 'verified', label: 'Verified' },
  { id: 'verified_creator', label: 'Verified creator' },
  { id: 'partner', label: 'Partner' },
  /* Callout: only analysts post calls (seam 3) */
  { id: 'analyst', label: 'Analyst' },
];

function BadgesSection({ handle, badges, canAct }: { handle: string; badges: string[]; canAct: boolean }) {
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
    <section className="flex flex-col gap-3 rounded-xl border border-ink-700 p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold">Badges</h3>
        <span className="text-[13px] text-ink-500">
          {badges.length ? badges.join(', ') : 'none'}. An admin gives Verified, Verified creator and Partner; the rest
          are earned.
        </span>
      </div>
      {canAct && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Badge"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="h-11 rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-paper"
          >
            {BADGES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <Button variant="primary" loading={isLoading} onClick={() => run(true)}>
            Give
          </Button>
          <Button loading={isLoading} onClick={() => run(false)}>
            Take away
          </Button>
        </div>
      )}
    </section>
  );
}

function EmailSection({ p, canAct }: { p: AdminPerson; canAct: boolean }) {
  const [ask, setAsk] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const [reveal, revealing] = useAdminEmailRevealMutation();
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-ink-700 p-4">
      <h3 className="flex items-center gap-1 font-semibold">
        Email
        <InfoTip term="masked" />
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-[14px]">{shown ?? p.email}</span>
        {canAct && !shown && (
          <Button size="sm" onClick={() => setAsk(true)}>
            Reveal
          </Button>
        )}
        {shown && (
          <Button size="sm" onClick={() => void navigator.clipboard?.writeText(shown).then(() => toast.ok('Copied'))}>
            Copy
          </Button>
        )}
      </div>
      {shown && <Notice tone="warn">Shown once and recorded in the audit list. Reload to hide it again.</Notice>}
      <ReasonDialog
        open={ask}
        onOpenChange={setAsk}
        min={5}
        title="Reveal this email address?"
        description="Say why you need it. Your name and the reason are kept in the audit list."
        confirmLabel="Reveal"
        busy={revealing.isLoading}
        onConfirm={(why) =>
          void reveal({ id: p.id, why })
            .unwrap()
            .then((r) => {
              setShown(r.email);
              setAsk(false);
            })
            .catch((e) => toast.error('Not done', messageOf(e)))
        }
      />
    </section>
  );
}

function NotesSection({ p, canAct }: { p: AdminPerson; canAct: boolean }) {
  const [text, setText] = useState('');
  const [add, { isLoading }] = useAdminNoteAddMutation();
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-semibold">Notes</h3>
      <p className="text-[13px] text-ink-500">Private to admins. Write what the next admin should know.</p>
      {canAct && (
        <div className="flex flex-col gap-2">
          <TextAreaField label="New note" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
          <Button
            className="self-start"
            variant="primary"
            size="sm"
            loading={isLoading}
            disabled={text.trim().length < 3}
            onClick={() =>
              void add({ id: p.id, text: text.trim() })
                .unwrap()
                .then(() => {
                  setText('');
                  toast.ok('Note saved');
                })
                .catch((e) => toast.error('Not done', messageOf(e)))
            }
          >
            Save note
          </Button>
        </div>
      )}
      {!p.notes.length ? (
        <p className="text-[14px] text-ink-300">No notes yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {p.notes.map((n, i) => (
            <li key={`${n.at}-${i}`} className="rounded-xl border border-ink-700 p-3 text-[14px]">
              <p className="whitespace-pre-wrap">{n.text}</p>
              <span className="text-[12px] text-ink-500">
                {n.by} · {when(n.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
