// The server's notifications in his bell (decided 28 Nov 2026: everything the server tells a person reaches them in
// Callout). His engine already notes what it sees happen: bout invites and results, settled calls, fired alerts. The rest
// is only on the server (someone followed you, a bout was called off and why, a host's pass, Panta's results), so it is
// posted here as his notes, newest last, each with an Open button that goes where the server points.
// Unread ones come in at start-up; new ones every 20 seconds. Opening the notifications sheet marks them read on the
// server. Validated with the contract's schema before anything reaches his thread. Nothing here decides anything.
import { notification } from '@earnduel/contract';
import { z } from 'zod';
import { on } from '@/callout/core/bus';
import { note } from '@/callout/core/thread';
import { esc } from '@/callout/core/format';
import { applyPath } from './routes';

/** what his engine notes on its own (an echo here would show it twice) */
/* bout.answer: the bouts adapter says it at once in your lobby (lib/callout/bouts.ts) */
const HIS = new Set(['alert', 'call.settled', 'bout.invite', 'bout.over', 'bout.answer']);
/** the screens his app has (an Open button to one moves inside the app; anything else is a page of ours) */
const IN_APP = new Set(['trade', 'live', 'you', 'bouts', 'leaderboard', 'u']);
const POLL_MS = 20_000;
const list = z.object({ items: z.array(notification), unread: z.number().int() });

export interface NotesDeps {
  api: string;
  fetch?: typeof fetch;
  /** a page outside his app (default: the browser goes there) */
  go?: (href: string) => void;
}

/** Where a notification's Open button goes: a screen of his app, or a page of ours. */
export function openHref(href: string, go: (href: string) => void): void {
  const u = new URL(href, 'https://x.invalid');
  const top = u.pathname.split('/')[1] ?? '';
  if (IN_APP.has(top)) applyPath(u.pathname, u.search);
  else go(href);
}

export function connectNotes(d: NotesDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const go = d.go ?? ((href: string) => window.location.assign(href));
  /** ids already in his thread (this page's life) */
  const shown = new Set<number>();
  /** ids posted but not yet marked read on the server */
  const unread = new Set<number>();
  let first = true;
  let stopped = false;

  async function refresh(): Promise<void> {
    let r: Response;
    try {
      r = await doFetch(`${api}/v1/me/notifications`, { credentials: 'include', cache: 'no-store' });
    } catch {
      return;
    }
    if (!r.ok || stopped) return;
    const R = list.safeParse(await r.json().catch(() => null));
    if (!R.success) return;
    /* at start-up only what is unread; afterwards anything new, oldest first so the newest ends on top */
    const fresh = R.data.items.filter((n) => !shown.has(n.id) && !HIS.has(n.kind) && (!first || !n.read)).reverse();
    for (const n of R.data.items) if (first) shown.add(n.id);
    first = false;
    for (const n of fresh) {
      shown.add(n.id);
      if (!n.read) unread.add(n.id);
      note(n.title, n.body ? esc(n.body) : '', n.kind.endsWith('cancelled') ? 'dn' : '', [
        { label: 'Open', primary: true, fn: () => openHref(n.href, go) },
      ]);
    }
  }

  /** the notifications sheet was opened: what it shows is read */
  async function markRead(): Promise<void> {
    if (!unread.size) return;
    const ids = [...unread].slice(0, 100);
    ids.forEach((id) => unread.delete(id));
    await doFetch(`${api}/v1/me/notifications/read`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids }),
    }).catch(() => undefined);
  }

  const off = on('sheet', (id) => {
    if (id === 'shNotes') void markRead();
  });
  const ready = refresh();
  const timer = setInterval(() => void refresh(), POLL_MS);
  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      clearInterval(timer);
      off();
    },
  };
}
