'use client';
// "Create a wallet" (or "Use your wallet", on a device that forgot it): a code to the account's own email, then the wallet
// Privy makes is registered to the account. Privy is signed in with the account's email only (the server matches it); nothing
// the browser says about the email or the address is believed. Shown only where the server has Privy on.
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { ApiFailure, api, data } from '@/lib/api';
import { useWallet } from '@/lib/solana/wallet';
import { useAppDispatch } from '@/store';
import { rest, useMyWalletQuery } from '@/store/api';

export function PrivyPanel({ onRegistered }: { onRegistered: (address: string) => void }) {
  const w = useWallet();
  const p = w.privy;
  const mine = useMyWalletQuery();
  const dispatch = useAppDispatch();
  const email = mine.data?.create?.email?.toLowerCase() ?? '';
  const registered = mine.data?.address ?? null;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = useRef<string | null>(null);

  const step = p?.step ?? 'starting';
  /* signed in to Privy as someone else (another account's email on this device): that session cannot serve this account */
  const wrong = step === 'in' && !!p?.email && !!email && p.email !== email;
  const mineNow = step === 'in' && !wrong;

  /* once Privy knows the right person: make the wallet if there is none, and register it (once) */
  async function link() {
    if (!p) return;
    setBusy(true);
    setError(null);
    try {
      const address = await p.ensureWallet();
      if (address !== registered || mine.data?.kind !== 'created') {
        const token = await p.accessToken();
        await data(api.linkPrivyWallet({ body: { token } }), 200);
        dispatch(rest.util.invalidateTags(['Wallet']));
      }
      onRegistered(address);
    } catch (e) {
      setError(
        e instanceof ApiFailure
          ? e.code === 'privy_email'
            ? 'A wallet must be made with your account’s email. Sign out of this one and use the code sent to ' +
              email +
              '.'
            : e.message
          : (p.error ?? 'The wallet could not be made. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  }
  const linked = useRef(link);
  useEffect(() => {
    linked.current = link;
  });
  useEffect(() => {
    if (step !== 'in') done.current = null;
    if (!mineNow || mine.isLoading || done.current === 'run') return;
    done.current = 'run';
    void linked.current();
  }, [mineNow, step, mine.isLoading]);

  if (!p || !email) return null;

  async function send() {
    setError(null);
    setCode('');
    try {
      await p!.sendCode(email);
    } catch {
      /* the panel shows Privy's own sentence */
    }
  }
  async function verify() {
    try {
      await p!.verifyCode(code);
      setCode('');
    } catch {
      /* the panel shows Privy's own sentence */
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ink-700 bg-ink-900/60 p-4">
      <p className="text-[14px] font-semibold">
        {registered && mine.data?.kind === 'created' ? 'Open your Callout wallet' : 'Make a wallet with your email'}
      </p>
      <p className="text-[13px] leading-relaxed text-ink-300">
        No app to install. A code goes to <b className="text-paper">{email}</b>; the wallet is made for you and stays
        yours: Callout never holds its key.
      </p>

      {wrong ? (
        <>
          <Notice tone="warn">This device is signed in to a wallet for another email ({p.email}).</Notice>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void p.logout()}>
              Sign out of it
            </Button>
          </div>
        </>
      ) : step === 'in' ? (
        <>
          {busy ? <p className="text-[14px] text-ink-300">Setting up your wallet…</p> : null}
          {error ? (
            <>
              <Notice tone="error">{error}</Notice>
              <div>
                <Button size="sm" variant="primary" loading={busy} onClick={() => void link()}>
                  Try again
                </Button>
              </div>
            </>
          ) : null}
        </>
      ) : step === 'code' || step === 'checking' ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <TextField
            label="The code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            hint={`Sent to ${email}. It can take a minute.`}
          />
          {p.error ? <Notice tone="error">{p.error}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" loading={step === 'checking'} disabled={code.length < 6}>
              Confirm
            </Button>
            <Button type="button" variant="ghost" onClick={() => void send()}>
              Send a new code
            </Button>
          </div>
        </form>
      ) : (
        <>
          {p.error ? <Notice tone="error">{p.error}</Notice> : null}
          <div>
            <Button
              variant="primary"
              loading={step === 'sending'}
              disabled={step === 'starting'}
              onClick={() => void send()}
            >
              {registered && mine.data?.kind === 'created' ? 'Send me a code' : 'Create my wallet'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
