'use client';
// The admin sign-in: the operator's email and passcode. The server says nothing about which half was wrong, and locks the
// address after five failures; this page only shows what it was told.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark } from '@/components/ui/misc';
import { ApiFailure } from '@/lib/api';
import { adminFetch } from '@/lib/admin-api';
import { adminSession } from '@/lib/admin-session';

export function AdminLogin() {
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      /* the proxy puts the token in an httpOnly cookie and tells us only when the session ends */
      adminSession.set((await adminFetch<{ exp: number }>('login', { method: 'POST', body: { email, passcode } })).exp);
      setPasscode('');
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'Could not sign in.');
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
      <form onSubmit={submit} className="flex flex-col gap-4" autoComplete="off">
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Passcode"
          type="password"
          name="passcode"
          autoComplete="current-password"
          required
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          error={error}
        />
        <Button type="submit" variant="primary" loading={busy} block>
          Sign in
        </Button>
      </form>
    </main>
  );
}
