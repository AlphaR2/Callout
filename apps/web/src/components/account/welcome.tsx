'use client';
// The first sign-in's one step: a name, a handle (the address of their profile, /u/<handle>), 18 or over, and the terms.
// Then the rooms this device made before are moved to the account, and on to where they were going.
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Me } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { claimDeviceRooms, refreshAccount, safeNext } from '@/lib/account';
import { claimReferral } from '@/lib/referral';
import { ApiFailure, api, data, messageOf } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { useHandleFreeQuery } from '@/store/api';
import { AccountShell, SignedIn } from './shell';

/** a first guess at a handle from a name or an address: lower-case letters, digits and _ */
const suggest = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);

export function Welcome({ next }: { next: string | null }) {
  const to = safeNext(next);
  return (
    <SignedIn next={'/welcome?next=' + encodeURIComponent(to)}>{(me) => <WelcomeForm me={me} next={to} />}</SignedIn>
  );
}

function WelcomeForm({ me, next }: { me: Me; next: string }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [name, setName] = useState(me.profile.displayName);
  const [handle, setHandle] = useState(
    me.profile.handle ?? suggest(me.profile.displayName || me.user.email.split('@')[0]!),
  );
  const [adult, setAdult] = useState(me.profile.adult);
  const [terms, setTerms] = useState(me.profile.terms);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [handleError, setHandleError] = useState<string | null>(null);

  /* already done (a second tab, the back button): straight on */
  useEffect(() => {
    if (me.profile.ready) router.replace(next);
  }, [me.profile.ready, next, router]);

  /* is the handle free? asked a moment after typing stops */
  const [asked, setAsked] = useState(handle);
  useEffect(() => {
    const t = setTimeout(() => setAsked(handle), 350);
    return () => clearTimeout(t);
  }, [handle]);
  const free = useHandleFreeQuery(asked, { skip: asked.length < 3 || asked === me.profile.handle });
  const handleHint =
    asked !== handle || free.isFetching
      ? 'Checking…'
      : asked === me.profile.handle
        ? 'Yours.'
        : free.data
          ? free.data.free
            ? 'Free.'
            : free.data.why
          : '3 to 20 lower-case letters, digits or _.';
  const taken = asked === handle && free.data && !free.data.free && asked !== me.profile.handle;

  async function save() {
    setProblem(null);
    if (!name.trim()) return setProblem('Type the name people will see.');
    if (!adult || !terms) return setProblem('Tick both boxes to go on.');
    setBusy(true);
    try {
      await data(
        api.updateProfile({
          body: {
            displayName: name.trim(),
            handle,
            ...(me.profile.adult ? {} : { adult: true }),
            ...(me.profile.terms ? {} : { terms: true }),
          },
        }),
        200,
      );
      refreshAccount(dispatch);
      await claimDeviceRooms().catch(() => 0);
      await claimReferral();
      router.replace(next);
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiFailure && (e.code === 'handle_taken' || e.code === 'bad_handle' || e.code === 'bad_request'))
        setHandleError(e.message);
      else setProblem(messageOf(e));
    }
  }

  return (
    <AccountShell
      kicker="One step"
      title="Choose your handle"
      lead="Your handle is how other traders find you. You can change it later in settings."
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TextField
          label="Your name"
          hint="Shown on the board, the broadcast and your profile."
          maxLength={48}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Handle"
          aside={handle ? `@${handle}` : undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
          value={handle}
          error={handleError ?? (taken ? free.data!.why : null)}
          hint={handleHint}
          onChange={(e) => {
            setHandle(suggest(e.target.value.replace(/^@/, '')));
            setHandleError(null);
          }}
        />
        <Tick checked={adult} onChange={setAdult}>
          I am 18 or over.
        </Tick>
        <Tick checked={terms} onChange={setTerms}>
          I agree to the{' '}
          <a href="/terms" target="_blank" className="underline">
            terms
          </a>{' '}
          and have read the{' '}
          <a href="/privacy" target="_blank" className="underline">
            privacy notice
          </a>
          . EarnDuel is paper money: no deposits, nothing at stake.
        </Tick>
        {problem && <Notice tone="error">{problem}</Notice>}
        <Button type="submit" variant="primary" size="lg" block loading={busy} disabled={!!taken}>
          Continue
        </Button>
      </form>
    </AccountShell>
  );
}

export function Tick({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-ink-300">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-ink-500 bg-ink-900 text-ink-950 peer-checked:border-volt peer-checked:bg-volt peer-focus-visible:ring-2 peer-focus-visible:ring-signal"
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      <span>{children}</span>
    </label>
  );
}
