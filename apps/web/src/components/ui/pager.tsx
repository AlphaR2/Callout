'use client';
// One page control for every list that can grow: six rows, then Previous and Next. The count stays in the middle.
// A short list draws nothing. The leaderboard asks the server for its own page size and still uses this control.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export const PAGE_SIZE = 6;

export function pageWindow<T>(items: readonly T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  const start = current * size;
  return {
    page: current,
    pages,
    total: items.length,
    size,
    items: items.slice(start, start + size),
    from: items.length ? start + 1 : 0,
    to: Math.min(items.length, start + size),
  };
}

/** slice a list the page already has. `resetKey` returns to the first page when the list changes (a tab, a filter). */
export function usePage<T>(items: readonly T[], size = PAGE_SIZE, resetKey?: unknown) {
  const [state, setState] = useState({ key: resetKey, page: 0 });
  const page = state.key === resetKey ? state.page : 0;
  const window = pageWindow(items, page, size);
  const setPage = (next: number) => setState({ key: resetKey, page: Math.min(Math.max(0, next), window.pages - 1) });
  return {
    ...window,
    setPage,
    pager: {
      page: window.page,
      pages: window.pages,
      total: window.total,
      size: window.size,
      onPage: setPage,
    },
  };
}

export function Pager({
  page,
  pages,
  total,
  size = PAGE_SIZE,
  onPage,
  label = 'Pages',
}: {
  page: number;
  pages: number;
  total: number;
  size?: number;
  onPage: (page: number) => void;
  /** names the control for a screen reader, one per list */
  label?: string;
}) {
  if (total <= size || pages < 2) return null;
  const from = page * size + 1;
  const to = Math.min(total, (page + 1) * size);
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-2">
      <Button
        variant="secondary"
        size="sm"
        aria-label="Previous page"
        disabled={page <= 0}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      <span className="text-[13px] text-ink-500 tabular-nums">
        {from}–{to} of {total}
      </span>
      <Button
        variant="secondary"
        size="sm"
        aria-label="Next page"
        disabled={page >= pages - 1}
        onClick={() => onPage(page + 1)}
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="size-4" aria-hidden />
      </Button>
    </nav>
  );
}
