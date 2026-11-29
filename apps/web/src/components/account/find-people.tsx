'use client';
// Find people: the header's search. A box that looks people up as you type (by handle, or by name for public profiles),
// and each result opens that person's profile, where you follow them or call them out. Opened from the header's button,
// or with "/" anywhere a text field is not being typed in.
import { Search, X } from 'lucide-react';
import Link from 'next/link';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { useSearchPeopleQuery } from '@/store/api';
import { Avatar } from './shell';

export function FindPeople() {
  const [open, setOpen] = useState(false);
  /* "/" opens it, the way most sites' search does, unless someone is typing somewhere */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="flex h-9 items-center gap-2 rounded-lg border border-ink-700 px-2.5 text-[14px] text-ink-300 outline-none hover:border-ink-500 hover:text-paper focus-visible:ring-2 focus-visible:ring-signal sm:pr-3"
        aria-label="Find people"
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden md:inline">Find people</span>
      </Dialog.Trigger>
      <FinderPanel open={open} close={() => setOpen(false)} />
    </Dialog.Root>
  );
}

/** The search panel itself, inside a Dialog.Root. */
function FinderPanel({ open, close }: { open: boolean; close: () => void }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="ed-fade fixed inset-0 z-[var(--ed-z-modal)] bg-ink-950/90 backdrop-blur-[6px]" />
      <Dialog.Content
        className="ed-fade fixed top-[12vh] left-1/2 z-[var(--ed-z-modal)] flex max-h-[76vh] w-[min(720px,calc(100vw-32px))] -translate-x-1/2 flex-col overflow-hidden rounded-card border border-ink-700 bg-ink-900 shadow-2xl focus:outline-none"
        aria-describedby={undefined}
      >
        <Dialog.Title className="sr-only">Find people</Dialog.Title>
        {open && <Finder close={close} />}
      </Dialog.Content>
    </Dialog.Portal>
  );
}

/** The same search opened from elsewhere (the Callout app's Settings and New bout), with no button of its own. */
export function FindPeopleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <FinderPanel open={open} close={() => onOpenChange(false)} />
    </Dialog.Root>
  );
}

function Finder({ close }: { close: () => void }) {
  const [text, setText] = useState('');
  /* asked a moment after typing stops */
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const short = q.replace(/^@/, '').length < 2;
  const r = useSearchPeopleQuery(q, { skip: short });
  const people = short ? [] : (r.data ?? []);
  return (
    <>
      <div className="flex items-center gap-3 border-b border-ink-700 px-4">
        <Search className="size-5 shrink-0 text-ink-500" aria-hidden />
        <input
          autoFocus
          aria-label="A name or a handle"
          placeholder="A name or @handle"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-paper placeholder:text-ink-500 focus:outline-none"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Dialog.Close
          className="grid size-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-800 hover:text-paper"
          aria-label="Close"
        >
          <X className="size-4" aria-hidden />
        </Dialog.Close>
      </div>
      <div className="min-h-24 overflow-y-auto p-2" aria-live="polite">
        {short ? (
          <p className="px-3 py-6 text-center text-[14px] text-ink-500">
            Type two letters or more of a name or a handle.
          </p>
        ) : r.isFetching && !r.data ? (
          <div className="flex flex-col gap-2 p-1" aria-busy>
            <Skeleton className="h-14 rounded-xl" />
            <Skeleton className="h-14 rounded-xl" />
          </div>
        ) : r.isError ? (
          <p className="px-3 py-6 text-center text-[14px] text-short">The search did not answer. Try again.</p>
        ) : people.length ? (
          <ul className="flex flex-col">
            {people.map((p) => (
              <li key={p.handle}>
                <Link
                  href={`/u/${p.handle}`}
                  onClick={close}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-ink-800 focus-visible:bg-ink-800"
                >
                  <Avatar name={p.displayName ?? p.handle} image={p.image} size={40} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{p.displayName ?? '@' + p.handle}</span>
                    <span className="truncate text-[13px] text-ink-500">
                      @{p.handle}
                      {p.private && ' · private profile'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'text-[13px] font-semibold',
                      p.self ? 'text-ink-500' : p.following ? 'text-ink-300' : 'text-paper',
                    )}
                  >
                    {p.self ? 'You' : p.following ? 'Following' : 'View'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-[14px] text-ink-500">Nobody by that name or handle.</p>
        )}
      </div>
    </>
  );
}
