// Live chat on our server (decided 28 Nov 2026: the chat opens now; the predictions under a show stay parked with Panta).
// Every real room's show has one: a show you watch in Live (lib/callout/live.ts) and the bout you are seated in
// (lib/callout/bouts.ts) both attach their room here and hand over its `chat` frames. When a room's show first appears,
// its latest 50 lines are read (without the people you block); after that each line arrives on the room's socket, yours
// included: nothing is added here until the server has taken it. Lines go into his chat (`chatPush`), your own as `you`.
// Validated with the contract's schema before anything reaches his objects. Nothing here decides anything.
import { chatLine, type ChatLine } from '@earnduel/contract';
import { z } from 'zod';
import { chatPush } from '@/callout/core/predictions';
import { toast } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import type { ChatShow } from '@/callout/types/predictions';

interface Room {
  /** the room's show in his app, once it exists */
  show: () => ChatShow | null;
  /** server ids already in his chat */
  seen: Set<string>;
  /** history read (or being read): frames wait in `queue` until it is in */
  loading: boolean;
  loaded: boolean;
  queue: ChatLine[];
  /** looks again for the show until it exists (your bout's show is made by his engine a moment after the room) */
  retry: ReturnType<typeof setInterval> | null;
}

const ROOMS = new Map<string, Room>();
const lines = z.object({ lines: z.array(chatLine) });
let api = '';
let doFetch: typeof fetch = (...a) => fetch(...a);

/** a line into his chat: your own as `you` (his own-line look), each once */
function put(r: Room, sh: ChatShow, l: ChatLine) {
  if (r.seen.has(l.id)) return;
  r.seen.add(l.id);
  const me = SEAMS.me?.handle;
  chatPush(sh, { h: l.h && me && l.h.toLowerCase() === me.toLowerCase() ? 'you' : l.h, txt: l.txt });
}

async function load(id: string, r: Room) {
  const sh = r.show();
  if (!sh || r.loading || r.loaded) return;
  r.loading = true;
  try {
    const res = await doFetch(`${api}/v1/rooms/${encodeURIComponent(id)}/chat`, {
      credentials: 'include',
      cache: 'no-store',
    });
    const R = res.ok ? lines.safeParse(await res.json().catch(() => null)) : null;
    if (R?.success) for (const l of R.data.lines) put(r, sh, l);
  } catch {
    /* unreachable: the live lines still come */
  }
  r.loading = false;
  r.loaded = true;
  if (r.retry) clearInterval(r.retry);
  r.retry = null;
  for (const l of r.queue.splice(0)) put(r, sh, l);
}

/** A real room's show exists (or will): its chat is read, and its frames go into it. Returns the detach. */
export function chatAttach(id: string, show: () => ChatShow | null): () => void {
  const r: Room = ROOMS.get(id) ?? { show, seen: new Set(), loading: false, loaded: false, queue: [], retry: null };
  r.show = show;
  ROOMS.set(id, r);
  void load(id, r);
  if (!r.loaded && !r.retry) r.retry = setInterval(() => (r.show() ? void load(id, r) : undefined), 1000);
  return () => chatDetach(id);
}

export function chatDetach(id: string): void {
  const r = ROOMS.get(id);
  if (r?.retry) clearInterval(r.retry);
  ROOMS.delete(id);
}

/** A `chat` frame from a room's socket. */
export function chatTake(id: string, data: unknown): void {
  const r = ROOMS.get(id);
  const L = chatLine.safeParse(data);
  if (!r || !L.success) return;
  const sh = r.show();
  if (!sh || !r.loaded) {
    r.queue.push(L.data);
    if (r.queue.length > 100) r.queue.shift();
    void load(id, r);
    return;
  }
  put(r, sh, L.data);
}

/** the room a show of his belongs to */
function roomOf(sh: ChatShow): string | null {
  for (const [id, r] of ROOMS) if (r.show() === sh) return id;
  return null;
}

const errorBody = z.object({ error: z.object({ message: z.string() }) });

export function connectChat(d: { api: string; fetch?: typeof fetch }) {
  api = d.api.replace(/\/$/, '');
  doFetch = d.fetch ?? fetch.bind(globalThis);
  SEAMS.chat = {
    send(sh, text) {
      const id = roomOf(sh);
      if (!id) return toast('This chat is not open yet');
      void (async () => {
        try {
          const r = await doFetch(`${api}/v1/rooms/${encodeURIComponent(id)}/chat`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text }),
          });
          if (r.ok) return;
          const E = errorBody.safeParse(await r.json().catch(() => null));
          toast(r.status === 401 ? 'Sign in to chat' : E.success ? E.data.error.message : 'Not sent. Try again.');
        } catch {
          toast('Not sent. Try again.');
        }
      })();
    },
  };
  return {
    ready: Promise.resolve(),
    stop() {
      SEAMS.chat = null;
      for (const id of [...ROOMS.keys()]) chatDetach(id);
    },
  };
}
