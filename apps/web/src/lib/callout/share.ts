// Share links on our own pages (decided 28 Nov 2026), in place of his callout.app addresses. His share sheet asks
// (`SEAMS.share`); the server makes the link from its own records (POST /v1/shares: a trade of yours, a call, a finished
// bout of yours) and keeps the card; his sheet then opens with `<our address>/t|c|b/<id>`, which our public pages show
// (app/t, app/c, app/b). A demo call (preview) has nothing on the server, so it is not shared.
import { z } from 'zod';
import { ST } from '@/callout/core/state';
import { toast } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import type { Call, Position } from '@/callout/types/core';
import { sidOfCall } from './calls';

const made = z.object({ id: z.string(), path: z.string() });
const errorBody = z.object({ error: z.object({ message: z.string() }) });

/** the server's id for what his sheet shares, or null when it has none */
function refOf(kind: 'trade' | 'call' | 'bout', item: unknown): string | null {
  if (kind === 'trade') return 't' + (item as Position).id;
  if (kind === 'call') return sidOfCall(item as Call);
  const r = item as { sid?: string; t?: number };
  if (r.sid) return r.sid;
  /* his "Solo session saved" note shares the record it made; the server's copy has the same start time */
  const same = (ST.bouts as unknown as { sid?: string; t?: number }[]).find((b) => b.t === r.t && b.sid);
  return same?.sid ?? null;
}

export function connectShare(d: { api: string; fetch?: typeof fetch }) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  SEAMS.share = {
    make(kind, item, open) {
      const ref = refOf(kind, item);
      if (!ref)
        return toast(
          kind === 'bout'
            ? 'Saving your session. Share it from You › Bouts in a moment.'
            : 'A demo call cannot be shared',
        );
      void (async () => {
        try {
          const r = await doFetch(`${api}/v1/shares`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ kind, ref }),
          });
          const json = await r.json().catch(() => null);
          const M = r.ok ? made.safeParse(json) : null;
          if (M?.success) return open(window.location.host + M.data.path);
          const E = errorBody.safeParse(json);
          toast(r.status === 401 ? 'Sign in to share' : E.success ? E.data.error.message : 'No link yet. Try again.');
        } catch {
          toast('No link yet. Try again.');
        }
      })();
    },
    url: (link) => `${window.location.protocol}//${link}`,
  };
  return {
    ready: Promise.resolve(),
    stop() {
      SEAMS.share = null;
    },
  };
}
