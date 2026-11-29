'use client';
// The button in the sign-in email lands here: /signin/link#e=<email>&c=<code>. The code is in the #fragment, which the
// browser never sends to a server; the page reads it, takes it out of the address bar, and signs in with it.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { authApi, data, messageOf } from '@/lib/api';
import { AccountShell } from './shell';
import { useAfterSignIn } from './sign-in';
import { useHydrated } from '@/lib/hydrated';

/** what the link carries (read once, on the first render in the browser) */
function readLink(): { email: string; otp: string } | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.hash.slice(1));
  const email = q.get('e') ?? '';
  const otp = (q.get('c') ?? '').replace(/\D/g, '');
  return email && otp.length === 6 ? { email, otp } : null;
}

export function SignInLink() {
  const after = useAfterSignIn();
  const [link] = useState(readLink);
  const [problem, setProblem] = useState<string | null>(() =>
    link ? null : 'This sign-in link is not complete. Type the code from the email instead.',
  );
  const once = useRef(false);
  /* the server's render cannot see the #fragment: until the page is in the browser it only says it is signing in */
  const hydrated = useHydrated();
  const shown = hydrated ? problem : null;

  useEffect(() => {
    if (once.current || !link) return;
    once.current = true;
    history.replaceState(null, '', window.location.pathname);
    const { email, otp } = link;
    data(authApi.signInWithCode({ body: { email, otp } }), 200)
      .then(() => after('/trade'))
      .catch((e) =>
        setProblem(
          (e as { status?: number }).status === 429
            ? messageOf(e)
            : 'This link has expired or was already used. Ask for a new code.',
        ),
      );
  }, [after, link]);

  return (
    <AccountShell
      chip={false}
      kicker="Sign in"
      title={shown ? 'That link did not work' : 'Signing you in…'}
      lead={shown}
    >
      {shown && (
        <Button asChild variant="primary" size="lg" block>
          <Link href="/signin">Back to sign-in</Link>
        </Button>
      )}
    </AccountShell>
  );
}
