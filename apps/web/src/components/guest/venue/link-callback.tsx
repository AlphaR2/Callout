'use client';
// The page a venue's /link popup comes back to. It hands the code to our server (which trades it for the player's anonymous id
// and makes their seat's account), tells the pass page that opened it, and closes. Nothing here is secret: the state in the
// address is single use and only our server can match it to a pass.
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Mark } from '@/components/ui/misc';
import { api, data, messageOf } from '@/lib/api';

/** tell the pass page that opened this window (it also asks for the account by itself, so a lost opener costs nothing) */
function tell(ok: boolean) {
  try {
    window.opener?.postMessage({ type: 'earnduel.link', ok }, window.location.origin);
  } catch {
    /* the opener is gone */
  }
}

type Phase = { s: 'working' } | { s: 'done' } | { s: 'failed'; why: string };

export function LinkCallback({
  venue,
  code,
  state,
  error,
}: {
  venue: string;
  code: string | null;
  state: string | null;
  error: string | null;
}) {
  const [phase, setPhase] = useState<Phase>(
    error
      ? { s: 'failed', why: 'The link was not approved.' }
      : !code || !state
        ? { s: 'failed', why: 'This address is missing what it needs.' }
        : { s: 'working' },
  );
  const sent = useRef(false);
  useEffect(() => {
    if (error || !code || !state || sent.current) return;
    sent.current = true;
    data(api.venueLinkComplete({ params: { venue }, body: { code, state } }), 200)
      .then(() => {
        setPhase({ s: 'done' });
        tell(true);
        setTimeout(() => window.close(), 1_200);
      })
      .catch((e) => {
        setPhase({ s: 'failed', why: messageOf(e) });
        tell(false);
      });
  }, [venue, code, state, error]);

  return (
    <main className="fixed inset-0 grid place-items-center bg-ink-950 px-6 text-center">
      <div className="flex max-w-sm flex-col items-center gap-4">
        <Mark size={48} />
        {phase.s === 'working' && <p className="text-ink-300">Linking your account…</p>}
        {phase.s === 'done' && (
          <>
            <h1 className="ed-heading-m">Linked</h1>
            <p className="text-ink-300">You can close this window. Your pass has moved on.</p>
          </>
        )}
        {phase.s === 'failed' && (
          <>
            <h1 className="ed-heading-m">It did not link</h1>
            <p className="text-ink-300">{phase.why}</p>
            <p className="text-[14px] text-ink-500">Close this window and try again from your pass.</p>
            <Button onClick={() => window.close()}>Close</Button>
          </>
        )}
      </div>
    </main>
  );
}
