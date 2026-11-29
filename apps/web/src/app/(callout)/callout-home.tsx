'use client';
// The founder's Callout app on our server, drawn by the layout every Callout route shares (app/(callout)/layout.tsx).
// Every adapter connects first (lib/callout/start.ts), then his app mounts and his provider starts his engine. Until
// then, his shell as quiet blocks; if the server does not answer in time, his app draws anyway and fills in as the
// answers arrive. Once his engine runs, the address and his screen follow each other (lib/callout/routes.ts).
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import '@/callout/styles/fonts.css';
import '@/callout/styles/callout.css';
import './loading.css';
import './rail.css';
import './states.css';
import './polish.css';
import { on } from '@/callout/core/bus';
import { isStarted } from '@/callout/core/start';
import { CalloutApp } from '@/callout/shared/CalloutApp';
import { Logo } from '@/callout/ui/Icon';
import { API_URL } from '@/lib/api';
import { connectCallout, type CalloutConnection } from '@/lib/callout/start';
import { onBoutGuide, onFindPeople, onProfileUnfinished } from '@/lib/callout/me';
import { BoutGuideModal } from '@/components/show/bout-rules';
import { applyPath, pathOf, screenOf } from '@/lib/callout/routes';
import { FindPeopleDialog } from '@/components/account/find-people';
import { AccountMenu } from './account-menu';

/** his events that can change where his app is (the screen, the market, the show, the You list, a sheet, a bout) */
const MOVES = ['view', 'trade', 'show', 'you', 'ui', 'boards', 'bout'] as const;

/**
 * The address and his screen, kept together. The address leads when it changes (a link, back, forward, typing it);
 * his app leads when you move inside it, and the address follows: a new screen is a new history entry, a move within
 * one (another market, another list) replaces it. Each side acts only on a difference, so they cannot loop.
 */
function useRouteSync(started: boolean) {
  const pathname = usePathname();
  const router = useRouter();
  /* the address leads */
  useEffect(() => {
    if (!started || pathname === pathOf()) return;
    applyPath(pathname, window.location.search);
  }, [started, pathname]);
  /* his app leads */
  useEffect(() => {
    if (!started) return;
    let queued = false;
    const follow = () => {
      if (queued) return;
      queued = true;
      /* after the event's other listeners: his state settles first (one move can emit several events) */
      queueMicrotask(() => {
        queued = false;
        const p = pathOf();
        const here = window.location.pathname;
        if (p === here) return;
        if (screenOf(p) === screenOf(here)) router.replace(p, { scroll: false });
        else router.push(p, { scroll: false });
      });
    };
    const offs = MOVES.map((e) => on(e, follow));
    return () => offs.forEach((off) => off());
  }, [started, router]);
}

/* one connection per page load: his engine starts once, and a remount (React's dev double effect) keeps it */
let connecting: Promise<CalloutConnection> | null = null;

export function CalloutHome() {
  const [ready, setReady] = useState(false);
  /* his engine has started (his provider starts it as his app mounts): the address can take it somewhere */
  const [started, setStarted] = useState(false);
  useRouteSync(started);
  const router = useRouter();
  /* EarnDuel's Find people search, opened from his Settings sheet and New bout (lib/callout/me.ts) */
  const [finding, setFinding] = useState(false);
  useEffect(() => onFindPeople(() => setFinding(true)), []);
  /* signed in but the first step is not done (a Google sign-in lands here): name, handle, 18+ and terms first, then back */
  useEffect(
    () =>
      onProfileUnfinished(() => {
        const to = window.location.pathname + window.location.search;
        router.replace('/welcome?next=' + encodeURIComponent(to));
      }),
    [router],
  );
  /* the bout and Edge guide, opened from his You (the Bouts tab) */
  const [guiding, setGuiding] = useState(false);
  useEffect(() => onBoutGuide(() => setGuiding(true)), []);
  useEffect(() => {
    let live = true;
    (connecting ??= connectCallout(API_URL)).then(() => {
      if (!live) return;
      setReady(true);
      /* his provider starts his engine as his app mounts: wait for it (at most five seconds) */
      let tries = 0;
      const t = setInterval(() => {
        if (!isStarted() && ++tries < 100) return;
        clearInterval(t);
        if (live && isStarted()) setStarted(true);
      }, 50);
    });
    return () => {
      live = false;
    };
  }, []);
  return (
    <main style={{ position: 'fixed', inset: 0, width: '100vw', height: '100dvh', background: '#0B0C0E' }}>
      <FindPeopleDialog open={finding} onOpenChange={setFinding} />
      <BoutGuideModal open={guiding} onOpenChange={setGuiding} />
      {started ? <AccountMenu /> : null}
      {ready ? (
        <CalloutApp />
      ) : (
        /* his shell as quiet blocks while the server answers (loading.css) */
        <div className="co-load" role="status" aria-label="Loading Callout">
          <nav className="co-load__rail" aria-hidden>
            <span className="co-load__mark">
              <Logo size={40} />
            </span>
            <span className="co-load__tab co-load__b" />
            <span className="co-load__tab co-load__b" />
            <span className="co-load__tab co-load__b" />
          </nav>
          <div className="co-load__head" aria-hidden>
            <span className="co-load__b" style={{ width: 120, height: 28 }} />
            <span className="co-load__b" style={{ width: 96, height: 22 }} />
          </div>
          <div className="co-load__chart co-load__b" aria-hidden />
          <aside className="co-load__side" aria-hidden>
            <span className="co-load__b" style={{ height: 160 }} />
            <span className="co-load__b" style={{ height: 44 }} />
            <span className="co-load__b" style={{ height: 120 }} />
            <span className="co-load__b" style={{ height: 52, marginTop: 'auto' }} />
          </aside>
        </div>
      )}
    </main>
  );
}
