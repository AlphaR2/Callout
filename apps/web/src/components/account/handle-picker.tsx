'use client';
// A box for one person on EarnDuel: type a name or an @handle, pick from what the search finds, or keep a handle typed
// in full. It gives back the handle (lowercase, without "@"), or "" while there is none. The server decides the rest.
import { useEffect, useState } from 'react';
import { FieldShell, inputClass } from '@/components/ui/field';
import { useSearchPeopleQuery } from '@/store/api';
import { Avatar } from './shell';

export function HandlePicker({
  id,
  label,
  hint,
  value,
  onPick,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onPick: (handle: string) => void;
}) {
  const [text, setText] = useState(value ? '@' + value : '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const picked = !!value && text === '@' + value;
  const short = q.replace(/^@/, '').length < 2;
  const found = useSearchPeopleQuery(q, { skip: short || picked || !open });
  const people = (found.data ?? []).filter((p) => !p.self);

  const pick = (handle: string) => {
    onPick(handle);
    setText('@' + handle);
    setOpen(false);
  };

  return (
    <FieldShell id={id} label={label} {...(hint ? { hint } : {})}>
      <div className="relative">
        <input
          id={id}
          className={inputClass}
          placeholder="A name or @handle"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          role="combobox"
          aria-expanded={open && people.length > 0}
          aria-controls={`${id}-list`}
          value={text}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            const h = e.target.value.trim().toLowerCase().replace(/^@/, '');
            onPick(/^[a-z0-9_]{3,20}$/.test(h) ? h : '');
          }}
        />
        {open && !picked && !short && people.length > 0 && (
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
  );
}
