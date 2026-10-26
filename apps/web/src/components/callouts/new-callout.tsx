'use client';
// /x/new: call someone out. Who (a handle), how long, when (now, or one time they can accept), and, for someone an admin
// let broadcast, whether the battle is broadcast live (the other person sees that before accepting). The callout's words
// are made from those facts. The server decides who may be called out and says why not; this page sends it.
import { UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CALLOUT, HARD_OPEN_PCT, type RoomMode } from '@earnduel/contract';
import { AccountShell, Avatar, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { FieldShell, TextField, inputClass } from '@/components/ui/field';
import { Notice, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch';
import { api, data, messageOf, sentence } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAppDispatch } from '@/store';
import { rest, useCheckCalloutQuery, useMeQuery, useSearchPeopleQuery } from '@/store/api';
import { fromLocalInput, localInputAhead } from '@/lib/when';

export function NewCallout() {
  return (
    <SignedIn next="/x/new" ready>
      {() => (
        <AccountShell
          wide
          kicker="Callout"
          title="Call someone out"
          lead="A duel on paper money, in public. They answer, and the room is made when they accept."
        >
          <Form />
        </AccountShell>
      )}
    </SignedIn>
  );
}

const HANDLE = /^[a-z0-9_]{3,20}$/;

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  /* the person picked: from ?to= (a profile's Call out button), or from the suggestions as they type */
  const [to, setTo] = useState((params.get('to') ?? '').toLowerCase().replace(/^@/, ''));
  const [roundMin, setRoundMin] = useState<number>(10);
  const [level, setLevel] = useState<RoomMode>('easy');
  const [mode, setMode] = useState<'now' | 'at'>('now');
  const [broadcast, setBroadcast] = useState(false);
  /* broadcasting is by invitation: the switch is offered only to someone an admin let (the server checks again) */
  const canBroadcast = !!useMeQuery().data?.can.broadcast;
  const [time, setTime] = useState(localInputAhead(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const at = fromLocalInput(time);
  const handle = to.trim().toLowerCase().replace(/^@/, '');
  /* the same rules as sending, asked when a person is picked; Send waits for a yes */
  const check = useCheckCalloutQuery(handle, { skip: !HANDLE.test(handle) });
  const ready = HANDLE.test(handle) && !!check.data?.ok && (mode === 'now' || at != null);

  async function send() {
    setError(null);
    setBusy(true);
    try {
      const out = await data(
        api.createCallout({
          body: {
            to: handle,
            roundMin,
            mode: level,
            when: mode === 'now' ? { mode: 'now' } : { mode: 'at', at: at! },
            ...(broadcast && canBroadcast ? { broadcast: true } : {}),
          },
        }),
        200,
      );
      router.push(`/x/${out.id}`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PersonPicker value={handle} onPick={setTo} check={check} />

      <div className="flex flex-col gap-2">
        <span className="ed-label-mono text-ink-300">Round</span>
        <Segmented
          label="Round length"
          value={String(roundMin)}
          onChange={(v) => setRoundMin(Number(v))}
          options={CALLOUT.roundMin.map((m) => ({ value: String(m), label: `${m} min` }))}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="ed-label-mono text-ink-300">Mode</span>
        <Segmented
          label="Mode"
          value={level}
          onChange={setLevel}
          options={[
            { value: 'easy', label: 'Easy', hint: 'No time rule' },
            { value: 'hard', label: 'Hard', hint: `A trade open ${HARD_OPEN_PCT}% of the time` },
          ]}
        />
        <p className="text-[13px] text-ink-300">
          {level === 'hard'
            ? `Each of you must have a trade open for at least ${HARD_OPEN_PCT}% of the round (after its first two minutes). Under that, you are out and cannot win.`
            : 'Trade when you like; the best profit after fees wins.'}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <span className="ed-label-mono text-ink-300">When</span>
        <Segmented
          label="When"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'now', label: 'Now', hint: 'As soon as they accept' },
            { value: 'at', label: 'At a time' },
          ]}
        />
        {mode === 'at' && (
          <TextField
            type="datetime-local"
            label="Time"
            value={time}
            min={localInputAhead(0.25)}
            hint="In your own time zone."
            onChange={(e) => setTime(e.target.value)}
          />
        )}
      </div>

      {canBroadcast && (
        <SwitchRow
          checked={broadcast}
          onChange={setBroadcast}
          label="Broadcast this battle"
          hint={
            broadcast
              ? 'A live public stream of both cameras on the watch page, and a recording kept on the server. They see this before they accept.'
              : 'Off: no live stream. Either of you can still record it on your own computer.'
          }
        />
      )}

      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-row-reverse flex-wrap items-center gap-3">
        <Button variant="primary" size="lg" loading={busy} disabled={!ready} onClick={() => void send()}>
          Send the callout
        </Button>
        <Button asChild variant="ghost" size="lg">
          <Link href="/home">Back</Link>
        </Button>
      </div>
    </div>
  );
}

/** Who: type a name or a handle and pick from the people found; then who they are, and whether they can be called out
 *  (the server's check). When following them would make it possible, the Follow button is right there. */
function PersonPicker({
  value,
  onPick,
  check,
}: {
  value: string;
  onPick: (handle: string) => void;
  check: ReturnType<typeof useCheckCalloutQuery>;
}) {
  const dispatch = useAppDispatch();
  const [text, setText] = useState(value ? '@' + value : '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [following, setFollowing] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const picked = !!value && text === '@' + value;
  const short = q.replace(/^@/, '').length < 2;
  const found = useSearchPeopleQuery(q, { skip: short || picked || !open });
  const people = (found.data ?? []).filter((p) => !p.self);
  const c = check.data;

  const pick = (handle: string) => {
    onPick(handle);
    setText('@' + handle);
    setOpen(false);
  };
  async function follow() {
    if (!c?.person) return;
    setFollowing(true);
    try {
      await data(api.follow({ params: { handle: c.person.handle }, body: {} }), 200);
      dispatch(rest.util.invalidateTags(['Profile']));
      await check.refetch();
    } catch (e) {
      toast.error('Not followed', messageOf(e));
    } finally {
      setFollowing(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <FieldShell
        id="callout-who"
        label="Who"
        hint="Someone you follow, who follows you, or who takes callouts from anyone."
      >
        <div className="relative">
          <input
            id="callout-who"
            className={inputClass}
            placeholder="A name or @handle"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            role="combobox"
            aria-expanded={open && people.length > 0}
            aria-controls="callout-who-list"
            value={text}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
              /* a typed handle is checked as it is; a picked one stays picked until the text changes */
              const h = e.target.value.trim().toLowerCase().replace(/^@/, '');
              onPick(/^[a-z0-9_]{3,20}$/.test(h) ? h : '');
            }}
          />
          {open && !picked && !short && people.length > 0 && (
            <ul
              id="callout-who-list"
              role="listbox"
              className="absolute inset-x-0 top-[calc(100%+6px)] z-[var(--ed-z-raised)] overflow-hidden rounded-xl border border-ink-700 bg-ink-900 p-1 shadow-2xl"
            >
              {people.map((p) => (
                <li key={p.handle} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(p.handle)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-ink-800 focus-visible:bg-ink-800 focus-visible:outline-none"
                  >
                    <Avatar name={p.displayName ?? p.handle} image={p.image} size={32} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[14px] font-semibold">{p.displayName ?? '@' + p.handle}</span>
                      <span className="truncate text-[12px] text-ink-500">@{p.handle}</span>
                    </span>
                    {p.following && <span className="text-[12px] text-ink-500">Following</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </FieldShell>

      {value &&
        (check.isFetching && !c ? (
          <Skeleton className="h-16 rounded-xl" />
        ) : c ? (
          <div
            className={cn(
              'flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3',
              c.ok ? 'border-ink-500 bg-ink-900' : 'border-ink-700 bg-ink-900/60',
            )}
            aria-live="polite"
          >
            {c.person && <Avatar name={c.person.displayName ?? c.person.handle} image={c.person.image} size={40} />}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              {c.person && (
                <span className="truncate font-semibold">
                  {c.person.displayName ?? '@' + c.person.handle}
                  {c.person.displayName && <span className="font-normal text-ink-500"> · @{c.person.handle}</span>}
                </span>
              )}
              <span className={cn('text-[13px]', c.ok ? 'text-long' : 'text-ink-300')}>
                {c.ok ? 'You can call them out.' : sentence(c.why ?? 'You cannot call them out.')}
              </span>
            </span>
            {c.follow && (
              <Button size="sm" loading={following} onClick={() => void follow()}>
                <UserPlus className="size-4" aria-hidden /> Follow
              </Button>
            )}
          </div>
        ) : null)}
    </div>
  );
}
