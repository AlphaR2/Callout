'use client';
// V7's rail (ed-rail.js R231): the right column's contents behind four icons (Show, Watch, Seats, Charts, Director, and the
// Terminal when the host plays Paper), each with its status line, each opening a sheet: a centred modal on a desktop
// (800 px for the Director), a bottom sheet on a phone. The Show icon pulses amber while the doors are open.
import { CandlestickChart, Clapperboard, Link2, Radio, TrendingUp, Users, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type RailKey = 'show' | 'watch' | 'seats' | 'charts' | 'director';

export interface RailItem {
  k: RailKey | 'term';
  label: string;
  status: string;
  state?: 'doors' | 'bell' | 'live';
  badge?: 'live' | 'doors' | 'bell' | 'cam';
  on?: boolean;
}

const ICON = {
  show: Radio,
  watch: Link2,
  seats: Users,
  charts: CandlestickChart,
  director: Clapperboard,
  term: TrendingUp,
};

export function Rail({ items, onOpen }: { items: RailItem[]; onOpen(k: RailItem['k']): void }) {
  return (
    <nav className="pd-rail" aria-label="The console">
      {items.map((it) => {
        const Icon = ICON[it.k];
        return (
          <button
            key={it.k}
            className={cn('r7-btn', it.on && 'on')}
            data-state={it.state}
            aria-pressed={it.on}
            onClick={() => onOpen(it.k)}
          >
            <span className="r7-ic">
              <Icon className="size-5" aria-hidden />
              {it.badge && <span className="r7-badge" data-k={it.badge} aria-hidden />}
            </span>
            <span>{it.label}</span>
            <span className="r7-st">{it.status}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function RailSheet({
  open,
  onClose,
  k,
  title,
  sub,
  children,
}: {
  open: boolean;
  onClose(): void;
  k: RailKey;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="r7-scrim" />
        <Dialog.Content className="r7-sheet" data-k={k} aria-describedby={undefined}>
          <div className="r7-h">
            <div>
              <Dialog.Title asChild>
                <b>{title}</b>
              </Dialog.Title>
              <span>{sub}</span>
            </div>
            <Dialog.Close className="r7-x" aria-label="Close">
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="r7-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
