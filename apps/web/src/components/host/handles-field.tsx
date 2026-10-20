'use client';
// Several people on EarnDuel in one box: @handles separated by commas. The search suggests people for the handle being
// typed; picking one completes it. Under the box, one line a handle with what the server says about a pass for them.
import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar } from '@/components/account/shell';
import { FieldShell, inputClass } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { sentence } from '@/lib/api';
import { useCheckInviteQuery, useSearchPeopleQuery } from '@/store/api';

/** the handles typed so far, lowercase, without "@", each once */
export function handlesOf(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,\s]+/)) {
    const h = raw.trim().toLowerCase().replace(/^@/, '');
    if (/^[a-z0-9_]{3,20}$/.test(h) && !out.includes(h)) out.push(h);
  }
  return out;
}

/** at most `seats` finished handles; a half-typed one stays while a seat is still open */
export function withinSeats(text: string, seats: number): string {
  if (seats < 1) return '';
  const ended = /,\s*$/.test(text);
  const kept: string[] = [];
  const seen = new Set<string>();
  text.split(',').forEach((raw, i, all) => {
    const h = raw.trim().toLowerCase().replace(/^@/, '');
    const valid = /^[a-z0-9_]{3,20}$/.test(h);
    const last = i === all.length - 1 && !ended;
    if (!valid) {
      if (last) kept.push(raw);
      return;
    }
    if (seen.has(h) || seen.size >= seats) return;
    seen.add(h);
    kept.push(last ? raw.trimStart() : '@' + h);
  });
  let out = kept.join(', ');
  if (ended && seen.size < seats) out += ', ';
  return out;
}

export function HandlesField({
  id,
  room,
  token,
  value,
  seats,
  onChange,
  action,
}: {
  id: string;
  room: string;
  token: string;
  value: string;
  /** open seats: the box never holds more people than this */
  seats: number;
  onChange(text: string): void;
  /** sits on the same line as the box */
  action?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(t);
  }, [value]);
  const head = value.slice(0, value.lastIndexOf(',') + 1);
  const typing = value.slice(head.length).trim();
  const q = settled.slice(settled.lastIndexOf(',') + 1).trim();
  const short = q.replace(/^@/, '').length < 2 || q !== typing;
  const found = useSearchPeopleQuery(q, { skip: short || !open });
  const chosen = handlesOf(head);
  const people = (found.data ?? []).filter((p) => !p.self && !chosen.includes(p.handle));
  const listed = handlesOf(settled);

  const [held, setHeld] = useState(false);
  const pick = (handle: string) => {
    if (chosen.length >= seats) {
      setHeld(true);
      setOpen(false);
      return;
    }
    onChange(withinSeats(`${head ? head.trimEnd() + ' ' : ''}@${handle}, `, seats));
    setHeld(false);
    setOpen(false);
  };
  const remove = (handle: string) =>
    onChange(
      value
        .split(',')
        .filter((s) => s.trim().toLowerCase().replace(/^@/, '') !== handle)
        .join(',')
        .replace(/^\s*,\s*/, ''),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <FieldShell id={id} label="Their handles" className="min-w-0 flex-1">
          <div className="relative">
            <input
              id={id}
              className={inputClass}
              placeholder="@handle, @handle"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={open && !short && people.length > 0}
              aria-controls={`${id}-list`}
              aria-describedby={`${id}-msg`}
              value={value}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onChange={(e) => {
                const next = withinSeats(e.target.value, seats);
                setHeld(handlesOf(e.target.value).length > seats);
                onChange(next);
                setOpen(true);
              }}
            />
            {open && !short && people.length > 0 && (
              <ul
                id={`${id}-list`}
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
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </FieldShell>
        {action}
      </div>
      <p id={`${id}-msg`} className={cn('text-[14px]', held ? 'text-short' : 'text-ink-500')}>
        {held
          ? `This contest has ${seats} seat${seats === 1 ? '' : 's'} left.`
          : `Up to ${seats} ${seats === 1 ? 'person' : 'people'}, one seat each. Separate handles with commas.`}
      </p>
      {listed.length > 0 && (
        <ul className="flex flex-col gap-2" aria-live="polite" aria-label="Who gets an invite">
          {listed.map((h) => (
            <HandleRow key={h} room={room} token={token} handle={h} onRemove={() => remove(h)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function HandleRow({
  room,
  token,
  handle,
  onRemove,
}: {
  room: string;
  token: string;
  handle: string;
  onRemove(): void;
}) {
  const check = useCheckInviteQuery({ room, handle, token });
  const ck = check.data;
  if (!ck) return <Skeleton className="h-14 rounded-xl" />;
  const person = ck.person;
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-xl border px-3 py-2.5',
        ck.ok ? 'border-ink-500 bg-ink-900' : 'border-ink-700 bg-ink-900/60',
      )}
    >
      {person && <Avatar name={person.displayName ?? person.handle} image={person.image} size={36} />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-semibold">
          {person?.displayName ?? '@' + (person?.handle ?? handle)}
          {person?.displayName && <span className="font-normal text-ink-500"> · @{person.handle}</span>}
        </span>
        <span className={cn('text-[13px]', ck.ok ? 'text-long' : 'text-ink-300')}>
          {ck.ok
            ? 'Gets the invite under their bell, and by email if they take it.'
            : sentence(ck.why ?? 'They cannot have a pass to this room.')}
        </span>
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove @${handle}`}
        className="grid size-10 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-ink-800 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
