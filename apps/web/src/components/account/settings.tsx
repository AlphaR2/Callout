'use client';
// Settings, in three tabs: Profile (picture, name, handle, bio, links), Privacy (who sees the profile, who can call you
// out, the one email), Account (how you sign in, signing out everywhere, your data: download it, or delete the account).
// Every change is the server's: the page sends it and shows the answer. The tab is in the address (#privacy), so a link
// can open it.
import { ChevronRight, Download, ImagePlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import type { Me, ProfileEdit, SocialLinks } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Card, Notice, Pill } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { here, refreshAccount, signOut } from '@/lib/account';
import { ApiFailure, api, authApi, data, messageOf } from '@/lib/api';
import { shrinkPicture } from '@/lib/avatar';
import { useHost } from '@/lib/host';
import { useAppDispatch } from '@/store';
import { rest } from '@/store/api';
import { WalletSection } from '@/components/wallet/wallet-card';
import { Avatar, SignedIn } from './shell';
import { SettingsFrame } from './settings-frame';
import { Tick } from './welcome';

const NETWORKS: Array<{ key: keyof SocialLinks; label: string }> = [
  { key: 'x', label: 'X' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'telegram', label: 'Telegram' },
];

export function Settings() {
  return <SignedIn next="/me/settings">{(me) => <Body me={me} />}</SignedIn>;
}

/** a card in a tab. `title` only when the tab holds more than one card (else the tab already names it) */
function Section({
  title,
  label,
  children,
  lead,
}: {
  title?: string;
  label: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6" label={label}>
      {(title || lead) && (
        <div className="flex flex-col gap-1">
          {title && <Eyebrow as="h2">{title}</Eyebrow>}
          {lead && <p className="text-[14px] leading-relaxed text-ink-300">{lead}</p>}
        </div>
      )}
      {children}
    </Card>
  );
}

type Tab = 'profile' | 'privacy' | 'account';
const TABS: Tab[] = ['profile', 'privacy', 'account'];

function Body({ me }: { me: Me }) {
  /* the tab named in the address (#privacy). This renders only in the browser (after the account loads), so the address
     is there to read on the first render */
  const [tab, setTab] = useState<Tab>(() => {
    const h = window.location.hash.slice(1) as Tab;
    return TABS.includes(h) ? h : 'profile';
  });
  const pick = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', t === 'profile' ? window.location.pathname : '#' + t);
  };
  return (
    <SettingsFrame title="Settings">
      <Segmented
        label="Settings"
        value={tab}
        onChange={pick}
        options={[
          { value: 'profile', label: 'Profile' },
          { value: 'privacy', label: 'Privacy' },
          { value: 'account', label: 'Account' },
        ]}
      />
      {tab === 'profile' && <ProfileSection me={me} />}
      {tab === 'privacy' && <PrivacySection me={me} />}
      {tab === 'account' && (
        <>
          <SignInSection me={me} />
          <WalletSection />
          <DataSection me={me} />
        </>
      )}
    </SettingsFrame>
  );
}

/** a choice's name, above it */
function Label({ children }: { children: ReactNode }) {
  return <span className="ed-label-mono text-ink-300">{children}</span>;
}

/** send a change; the account is read again from the answer */
function useSave() {
  const dispatch = useAppDispatch();
  return async (body: ProfileEdit) => {
    const out = await data(api.updateProfile({ body }), 200);
    refreshAccount(dispatch);
    return out;
  };
}

function ProfileSection({ me }: { me: Me }) {
  const save = useSave();
  const p = me.profile;
  const [name, setName] = useState(p.displayName);
  const [handle, setHandle] = useState(p.handle ?? '');
  const [bio, setBio] = useState(p.bio);
  const [links, setLinks] = useState<SocialLinks>(p.links);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ handle?: string; other?: string }>({});
  const dirty =
    name !== p.displayName ||
    handle !== (p.handle ?? '') ||
    bio !== p.bio ||
    JSON.stringify(links) !== JSON.stringify(p.links);

  async function submit() {
    setErrors({});
    setBusy(true);
    try {
      const clean = Object.fromEntries(
        Object.entries(links)
          .map(([k, v]) => [k, (v ?? '').trim()])
          .filter(([, v]) => v),
      ) as SocialLinks;
      await save({
        displayName: name.trim(),
        ...(handle && handle !== p.handle ? { handle } : {}),
        bio: bio.trim(),
        links: clean,
      });
      toast.ok('Profile saved');
    } catch (e) {
      if (e instanceof ApiFailure && /handle/.test(e.code)) setErrors({ handle: e.message });
      else setErrors({ other: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section label="Profile" lead="What other traders see: on the board, the broadcast, and your profile.">
      <PictureEditor me={me} name={name || p.displayName} />
      <TextField label="Name" maxLength={48} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField
        label="Handle"
        aside={handle ? '@' + handle : undefined}
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        value={handle}
        error={errors.handle}
        hint="3 to 20 lower-case letters, digits or _."
        onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/^@/, ''))}
      />
      <TextAreaField
        label="Bio"
        aside={`${bio.length}/160`}
        maxLength={160}
        rows={3}
        value={bio}
        onChange={(e) => setBio(e.target.value)}
      />
      <details className="group rounded-xl border border-ink-700" open={Object.values(p.links).some(Boolean)}>
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-semibold [&::-webkit-details-marker]:hidden">
          Social links
          <span className="flex items-center gap-2 text-[13px] font-normal text-ink-500">
            optional, shown on your profile
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          </span>
        </summary>
        <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
          {NETWORKS.map((n) => (
            <TextField
              key={n.key}
              label={n.label}
              aside="user name"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={40}
              placeholder="@name"
              value={links[n.key] ?? ''}
              onChange={(e) => setLinks((l) => ({ ...l, [n.key]: e.target.value.trim() }))}
            />
          ))}
        </div>
      </details>
      {errors.other && <Notice tone="error">{errors.other}</Notice>}
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void submit()} loading={busy} disabled={!dirty || !name.trim()}>
          Save profile
        </Button>
      </div>
    </Section>
  );
}

/** the picture: upload one (shrunk here, checked and shrunk again by the server), or remove it (initials show instead) */
function PictureEditor({ me, name }: { me: Me; name: string }) {
  const dispatch = useAppDispatch();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      await data(api.uploadAvatar({ body: await shrinkPicture(file) }), 200);
      refreshAccount(dispatch);
      toast.ok('Picture saved');
    } catch (e) {
      toast.error('Picture not saved', messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  async function remove() {
    setBusy(true);
    try {
      await data(api.removeAvatar({ body: {} }), 200);
      refreshAccount(dispatch);
    } catch (e) {
      toast.error('Not removed', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={name} image={me.user.image} size={64} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a picture"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
            <ImagePlus className="size-4" aria-hidden /> {me.user.image ? 'Change picture' : 'Upload a picture'}
          </Button>
          {me.user.image && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove()}>
              Remove picture
            </Button>
          )}
        </div>
        <p className="text-[13px] text-ink-500">
          JPEG, PNG or WebP. It is cropped square from the middle.
          {me.user.image && !me.user.image.includes('/v1/avatars/') ? ' This one comes from Google.' : ''}
        </p>
      </div>
    </div>
  );
}

function PrivacySection({ me }: { me: Me }) {
  const save = useSave();
  const p = me.profile;
  const [busy, setBusy] = useState(false);
  const change = async (body: ProfileEdit) => {
    setBusy(true);
    try {
      await save(body);
    } catch (e) {
      toast.error('Not saved', messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section label="Privacy">
      <div className="flex flex-col gap-3" aria-busy={busy || undefined}>
        <Label>Who sees your profile</Label>
        <Segmented
          label="Who sees your profile"
          value={p.privacy}
          onChange={(v) => void change({ privacy: v })}
          options={[
            { value: 'public', label: 'Public' },
            { value: 'private', label: 'Private' },
          ]}
        />
        <p className="text-[14px] leading-relaxed text-ink-300">
          {p.privacy === 'public'
            ? 'Public: anyone can see your profile and your results.'
            : 'Private: others see only your handle and your picture. You still appear on boards under your handle.'}{' '}
          During a contest, your account is never shown to the other traders either way.
        </p>
      </div>
      <div className="flex flex-col gap-3 border-t border-ink-700 pt-5" aria-busy={busy || undefined}>
        <Label>Who can call you out</Label>
        <Segmented
          label="Who can call you out"
          value={p.callouts}
          onChange={(v) => void change({ callouts: v })}
          options={[
            { value: 'connections', label: 'People I follow or who follow me' },
            { value: 'anyone', label: 'Anyone' },
            { value: 'off', label: 'No one' },
          ]}
        />
        <p className="text-[14px] leading-relaxed text-ink-300">You can block anyone from their profile.</p>
      </div>
      <div className="flex flex-col gap-3 border-t border-ink-700 pt-5">
        <Label>Email</Label>
        <Tick checked={p.notify.activity} onChange={(v) => void change({ notify: { ...p.notify, activity: v } })}>
          Email me when someone calls me out or sends me a pass.
        </Tick>
        <p className="text-[13px] text-ink-500">Everything else shows under the bell. Sign-in codes always come.</p>
      </div>
    </Section>
  );
}

function SignInSection({ me }: { me: Me }) {
  const dispatch = useAppDispatch();
  const [step, setStep] = useState<'idle' | 'email' | 'code'>('idle');
  const [newEmail, setNewEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const google = me.signIns.includes('google');

  async function sendCode() {
    setProblem(null);
    setBusy(true);
    try {
      await data(authApi.requestEmailChange({ body: { newEmail: newEmail.trim().toLowerCase() } }), 200);
      setStep('code');
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    setProblem(null);
    setBusy(true);
    try {
      await data(
        authApi.changeEmail({ body: { newEmail: newEmail.trim().toLowerCase(), otp: code.replace(/\D/g, '') } }),
        200,
      );
      refreshAccount(dispatch);
      toast.ok('Email changed', 'Sign-in codes go to your new address from now on.');
      setStep('idle');
      setNewEmail('');
      setCode('');
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Signing in" label="Signing in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-semibold">Email code</span>
          <span className="text-[14px] text-ink-300">{me.user.email}</span>
        </div>
        {step === 'idle' && <Button onClick={() => setStep('email')}>Change email</Button>}
      </div>
      {step !== 'idle' && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void (step === 'email' ? sendCode() : confirm());
          }}
        >
          {step === 'email' ? (
            <TextField
              label="New email"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          ) : (
            <TextField
              label={`Code sent to ${newEmail}`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="font-mono tracking-[0.3em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          )}
          {problem && <Notice tone="error">{problem}</Notice>}
          <div className="flex flex-row-reverse gap-2 self-end">
            <Button type="submit" variant="primary" loading={busy}>
              {step === 'email' ? 'Send a code' : 'Change email'}
            </Button>
            <Button variant="ghost" onClick={() => setStep('idle')}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 pt-5">
        <div className="flex flex-col">
          <span className="font-semibold">Google</span>
          <span className="text-[14px] text-ink-300">
            {google ? 'Connected: sign in with Google too.' : 'Sign in with your Google account as well.'}
          </span>
        </div>
        {google ? (
          <Pill tone="long">Connected</Pill>
        ) : me.offers.google ? (
          <Button
            onClick={() =>
              void data(
                authApi.linkSocial({
                  body: {
                    provider: 'google',
                    callbackURL: here('/me/settings'),
                    errorCallbackURL: here('/me/settings'),
                  },
                }),
                200,
              )
                .then((o) => o.url && window.location.assign(o.url))
                .catch((e) => toast.error('Could not reach Google', messageOf(e)))
            }
          >
            Connect Google
          </Button>
        ) : (
          <Pill>Not available yet</Pill>
        )}
      </div>
      <SignOutEverywhere />
    </Section>
  );
}

/** every session of this account ends, on every device, this one too (signing out here alone is in the account menu) */
function SignOutEverywhere() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 pt-5">
      <div className="flex flex-col">
        <span className="font-semibold">Every device</span>
        <span className="text-[14px] text-ink-300">Signs you out on every device you used, this one too.</span>
      </div>
      <Button
        variant="danger"
        loading={busy}
        onClick={() => {
          setBusy(true);
          void signOut(dispatch, true)
            .then(() => router.replace('/'))
            .catch((e) => {
              toast.error('Could not sign out', messageOf(e));
              setBusy(false);
            });
        }}
      >
        Sign out everywhere
      </Button>
    </div>
  );
}

function DataSection({ me }: { me: Me }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<null | 'export' | 'delete'>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const want = me.profile.handle ?? me.user.email;
  const show = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setConfirm('');
      setProblem(null);
    }
  };

  async function download() {
    setBusy('export');
    try {
      const body = await data(api.exportMe(), 200);
      const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `earnduel-${me.profile.handle ?? 'account'}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      toast.error('Could not download your data', messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setProblem(null);
    setBusy('delete');
    try {
      await data(api.deleteMe({ body: { confirm } }), 200);
      useHost.setState({ rooms: [] });
      dispatch(rest.util.resetApiState());
      toast.info('Your account is deleted');
      router.replace('/');
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(null);
    }
  }

  return (
    <Section title="Your data" label="Your data">
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => void download()} loading={busy === 'export'}>
          <Download className="size-4" aria-hidden /> Download my data
        </Button>
        <Button variant="danger" onClick={() => show(true)}>
          <Trash2 className="size-4" aria-hidden /> Delete my account
        </Button>
      </div>
      <Modal
        open={open}
        onOpenChange={show}
        title="Delete your account?"
        description="Your profile, sign-ins and sessions are deleted, and you are signed out. Your results stay on the boards of the rooms you played, no longer tied to you. This cannot be undone."
        actions={
          <>
            <Button variant="ghost" onClick={() => show(false)}>
              Keep my account
            </Button>
            <Button
              variant="danger"
              loading={busy === 'delete'}
              disabled={confirm.trim().replace(/^@/, '').toLowerCase() !== want.toLowerCase()}
              onClick={() => void remove()}
            >
              Delete forever
            </Button>
          </>
        }
      >
        <TextField
          label={me.profile.handle ? 'Type your handle to confirm' : 'Type your email to confirm'}
          placeholder={want}
          autoCapitalize="none"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {problem && <Notice tone="error">{problem}</Notice>}
      </Modal>
    </Section>
  );
}
