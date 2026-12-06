'use client';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { Toast as T } from 'radix-ui';
import { create } from 'zustand';
import { cn } from '@/lib/cn';

type Kind = 'ok' | 'info' | 'error';
interface Item {
  id: number;
  kind: Kind;
  title: string;
  body?: string;
}
interface ToastStore {
  items: Item[];
  push(i: Omit<Item, 'id'>): void;
  drop(id: number): void;
}
let next = 1;
/** how long a toast stays: errors a little longer, so there is time to read them */
const LIFE: Record<Kind, number> = { ok: 4000, info: 4000, error: 7000 };
const useToasts = create<ToastStore>((set, get) => ({
  items: [],
  push: (i) => {
    const id = next++;
    set((s) => ({ items: [...s.items.slice(-3), { ...i, id }] }));
    /* our own timer: Radix pauses its timer while the window is not focused or the pointer is over the toasts, which
       left toasts up indefinitely (with several windows open, as in testing) */
    setTimeout(() => get().drop(id), LIFE[i.kind]);
  },
  drop: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
}));

/** Tell the person something happened. Toasts sit at the top right, never over the controls at the bottom. */
export const toast = {
  ok: (title: string, body?: string) => useToasts.getState().push({ kind: 'ok', title, ...(body ? { body } : {}) }),
  info: (title: string, body?: string) => useToasts.getState().push({ kind: 'info', title, ...(body ? { body } : {}) }),
  error: (title: string, body?: string) =>
    useToasts.getState().push({ kind: 'error', title, ...(body ? { body } : {}) }),
};

const ICON = { ok: CheckCircle2, info: Info, error: TriangleAlert };
const TONE = { ok: 'text-long', info: 'text-paper', error: 'text-short' };

export function Toaster() {
  const { items, drop } = useToasts();
  return (
    <T.Provider swipeDirection="up" duration={5000}>
      {items.map((i) => {
        const Icon = ICON[i.kind];
        return (
          <T.Root
            key={i.id}
            duration={LIFE[i.kind]}
            type={i.kind === 'error' ? 'foreground' : 'background'}
            onOpenChange={(o) => !o && drop(i.id)}
            className="ed-toast flex items-center gap-2.5 rounded-lg border border-ink-700 bg-ink-800 px-3 py-2 shadow-lg"
          >
            <Icon className={cn('size-4 shrink-0', TONE[i.kind])} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-0">
              <T.Title className="text-[13px] font-semibold text-paper leading-snug">{i.title}</T.Title>
              {i.body && (
                <T.Description className="text-[12px] text-ink-300 line-clamp-2 leading-snug">{i.body}</T.Description>
              )}
            </div>
            {/* a phone swipes it away (and it leaves by itself): no close button taking room */}
            <T.Close aria-label="Dismiss" className="text-ink-500 hover:text-paper max-sm:hidden">
              <X className="size-4" aria-hidden />
            </T.Close>
          </T.Root>
        );
      })}
      <T.Viewport className="fixed top-3 right-3 z-[var(--ed-z-toast)] flex w-[min(420px,calc(100vw-1.5rem))] flex-col gap-2 outline-none max-sm:top-[max(0.5rem,env(safe-area-inset-top))] max-sm:right-3 max-sm:left-3 max-sm:w-auto" />
    </T.Provider>
  );
}
