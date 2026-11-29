'use client';
// Sign in, or make an account: one screen. An email address (a 6-digit code is sent, with a button that signs in on the
// device that opens it), and Continue with Google below. A new address becomes an account on its first sign-in.
import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { claimDeviceRooms, continueWithGoogle, refreshAccount, safeNext } from '@/lib/account';
import { API_URL, ApiFailure, api, authApi, data, messageOf } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { useHealthQuery } from '@/store/api';
import { AccountShell } from './shell';

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const RESEND_AFTER_S = 30;

/** After a code or a link signs in: a new person chooses their handle first; everyone else claims this device's rooms
 *  and goes on to where they were going. */
export function useAfterSignIn() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  return async (next: string) => {
    refreshAccount(dispatch);
    const me = await data(api.me(), 200);
    if (!me.profile.ready) return router.replace('/welcome?next=' + encodeURIComponent(next));
    await claimDeviceRooms().catch(() => 0);
    router.replace(next);
  };
}

export function SignIn({ next: rawNext, error }: { next: string | null; error: string | null }) {
  const next = safeNext(rawNext);
  const health = useHealthQuery();
  const after = useAfterSignIn();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<null | 'send' | 'check' | 'google'>(null);
  const [problem, setProblem] = useState<string | null>(
    error === 'google' ? 'Google sign-in did not finish. Try again, or use your email.' : null,
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== 'code') return;
    codeRef.current?.focus();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);
  const wait = Math.max(0, RESEND_AFTER_S - Math.floor((now - sentAt) / 1000));

  const google = health.data?.signIn.google;
  const mail = health.data?.signIn.email;
  /* a local server keeps emails in memory (GET /dev/outbox) instead of sending them */
  const outbox = health.data?.mail === 'outbox';

  async function send() {
    setProblem(null);
    const v = email.trim().toLowerCase();
    if (!EMAIL.test(v)) return setFieldError('Type your email address, like name@example.com.');
    setBusy('send');
    try {
      await data(authApi.sendCode({ body: { email: v, type: 'sign-in' } }), 200);
      setEmail(v);
      setSentAt(Date.now());
      setNow(Date.now());
      setCode('');
      setStep('code');
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function check(value = code) {
    const otp = value.replace(/\D/g, '');
    if (otp.length !== 6) return setFieldError('The code is 6 digits.');
    setProblem(null);
    setBusy('check');
    try {
      await data(authApi.signInWithCode({ body: { email, otp } }), 200);
      await after(next);
    } catch (e) {
      setBusy(null);
      if (e instanceof ApiFailure && e.status >= 400 && e.status < 500 && e.status !== 429)
        setFieldError('That code is not right, or it has expired. Check the latest email, or send a new code.');
      else setProblem(messageOf(e));
    }
  }

  async function withGoogle() {
    setProblem(null);
    setBusy('google');
    try {
      await continueWithGoogle(next);
    } catch (e) {
      setBusy(null);
      setProblem(messageOf(e));
    }
  }

  if (step === 'code')
    return (
      <AccountShell
        chip={false}
        kicker="Sign in"
        title="Check your email"
        lead={
          <>
            We sent a 6-digit code to <b className="text-paper">{email}</b>. Type it here, or press the button in the
            email on this device.
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void check();
          }}
        >
          <TextField
            ref={codeRef}
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123456"
            className="font-mono text-[22px] tracking-[0.3em]"
            value={code}
            error={fieldError}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(v);
              setFieldError(null);
              if (v.length === 6) void check(v);
            }}
          />
          {problem && <Notice tone="error">{problem}</Notice>}
          <Button type="submit" variant="primary" size="lg" block loading={busy === 'check'}>
            Sign in
          </Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-ink-300 hover:text-paper"
            onClick={() => {
              setStep('email');
              setProblem(null);
              setFieldError(null);
            }}
          >
            <ArrowLeft className="size-4" aria-hidden /> Use a different email
          </button>
          <button
            type="button"
            className="font-semibold text-paper underline-offset-2 hover:underline disabled:text-ink-500"
            disabled={wait > 0 || busy !== null}
            onClick={() => void send()}
          >
            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </button>
        </div>
        {outbox ? (
          <Notice tone="info" title="This server does not send email">
            It keeps every email in its outbox instead (local runs).{' '}
            <a
              href={API_URL + '/dev/outbox'}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-paper underline"
            >
              Open the outbox
            </a>{' '}
            to read the code.
          </Notice>
        ) : (
          <p className="text-[13px] text-ink-500">No email after a minute? Look in spam, or go back and use Google.</p>
        )}
      </AccountShell>
    );

  return (
    <AccountShell
      chip={false}
      kicker="Sign in or create an account"
      title="Welcome to Callout"
      lead="Trade live markets, make graded calls, ask Zuby and call out your friends. Paper money: nothing to deposit."
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={email}
          error={fieldError}
          onChange={(e) => {
            setEmail(e.target.value);
            setFieldError(null);
          }}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={busy === 'send'}
          disabled={mail === false || (busy !== null && busy !== 'send')}
        >
          Continue with email
        </Button>
        {mail === false && <p className="text-[13px] text-ink-500">Email sign-in is not set up on this server.</p>}
      </form>

      <div className="flex items-center gap-3 text-[13px] text-ink-500" aria-hidden>
        <span className="h-px flex-1 bg-ink-700" /> or <span className="h-px flex-1 bg-ink-700" />
      </div>

      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          block
          onClick={() => void withGoogle()}
          loading={busy === 'google'}
          disabled={google === false || (busy !== null && busy !== 'google')}
        >
          <GoogleG /> Continue with Google
        </Button>
        {google === false && (
          <p className="text-[13px] text-ink-500">Google sign-in is not set up on this server yet.</p>
        )}
      </div>

      {problem && <Notice tone="error">{problem}</Notice>}

      <p className="text-[13px] leading-relaxed text-ink-500">
        New here? The same steps make your account. By continuing you agree to the{' '}
        <a href="/terms" className="text-ink-300 underline">
          terms
        </a>{' '}
        and the{' '}
        <a href="/privacy" className="text-ink-300 underline">
          privacy notice
        </a>
        .
      </p>
    </AccountShell>
  );
}

/** Google's "G", in its own colours (Google's brand rules ask for it as is, so these are not tokens). */
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
