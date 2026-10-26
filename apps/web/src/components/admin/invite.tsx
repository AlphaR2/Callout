'use client';
// Accepting an invite to the admin area: the token is in the link's #fragment (a browser never sends that to a server, so it
// stays out of every log), and the person sets their passcode, typed twice. The link works once; then they sign in as usual.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ADMIN_PASSCODE_MIN } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextField } from '@/components/ui/field';
import { Mark, Notice } from '@/components/ui/misc';
import { ApiFailure } from '@/lib/api';
import { adminFetch } from '@/lib/admin-api';

/* the token, read once from the address's #fragment (then taken out of the address bar, so it is kept here); null while
   the page draws on the server */
let captured: string | null = null;
const readToken = () => (captured ??= new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
const noSubscribe = () => () => {};

export function AdminInvite() {
  const token = useSyncExternalStore(noSubscribe, readToken, () => null);
  const [passcode, setPasscode] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    /* take the token out of the address bar (and so out of the history) once it is read */
    if (token) history.replaceState(null, '', window.location.pathname);
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (passcode.length < ADMIN_PASSCODE_MIN) return setError(`Use at least ${ADMIN_PASSCODE_MIN} characters.`);
    if (passcode !== again) return setError('The two passcodes are not the same.');
    setBusy(true);
    try {
      const out = await adminFetch<{ email: string }>('invite/accept', { method: 'POST', body: { token, passcode } });
      setDone(out.email);
      setPasscode('');
      setAgain('');
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'Could not set the passcode.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <Mark size={32} />
        <Eyebrow>Admin</Eyebrow>
      </div>
      {done ? (
        <Notice tone="ok" title="Your passcode is set" action={<a href="/admin">Sign in</a>}>
          Sign in with {done} and the passcode you chose.
        </Notice>
      ) : token === null ? (
        <p className="text-ink-300">Reading the invite…</p>
      ) : !token ? (
        <Notice tone="error" title="This link has no invite in it">
          Open the link from the invite email exactly as it came, or ask for a new one.
        </Notice>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" autoComplete="off">
          <h1 className="ed-heading-m">Set your admin passcode</h1>
          <TextField
            label="Passcode"
            type="password"
            autoComplete="new-password"
            hint={`At least ${ADMIN_PASSCODE_MIN} characters. A sentence is easy to remember.`}
            required
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
          <TextField
            label="Passcode again"
            type="password"
            autoComplete="new-password"
            required
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            error={error}
          />
          <Button type="submit" variant="primary" loading={busy} block>
            Set passcode
          </Button>
        </form>
      )}
    </main>
  );
}
