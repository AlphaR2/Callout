'use client';
// The frame of every signed-in page, and of the public pages a visitor can open (a profile, a callout, the leaderboard):
// one header (the mark, the three places a person goes, the bell and the account menu), then one column.
import { Bell, CandlestickChart, LogOut, Settings, UserRound } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { Me } from '@earnduel/contract';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Skeleton } from '@/components/ui/misc';
import { signOut } from '@/lib/account';
import { authApi } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { cn } from '@/lib/cn';
import { useMeQuery, useNotificationsQuery, usePredictionsStatusQuery } from '@/store/api';
import { FindPeople } from './find-people';

export function AccountShell({
  kicker,
  title,
  lead,
  children,
  wide = false,
  chip = true,
}: {
  kicker?: ReactNode;
  title?: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** the account chip in the header (off on the sign-in pages themselves) */
  chip?: boolean;
}) {
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader chip={chip} />
      <main
        id="main"
        className={cn(
          'mx-auto flex w-full flex-1 flex-col gap-8 px-5 pt-6 pb-16 sm:pt-12',
          wide ? 'max-w-3xl' : 'max-w-md',
        )}
      >
        {(kicker || title || lead) && (
          <div className="ed-rise flex flex-col gap-3">
            {kicker && <Eyebrow>{kicker}</Eyebrow>}
            {title && (
              <h1 className="font-display text-[clamp(26px,4.5vw,34px)] leading-[1.05] font-bold tracking-[-0.02em] text-balance">
                {title}
              </h1>
            )}
            {lead && <p className="text-[16px] leading-relaxed text-ink-300">{lead}</p>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

/** the places a signed-in person goes, in the header (on a phone, a row under it) */
const NAV = [
  { href: '/home', label: 'Contests', on: (p: string) => p === '/home' || p === '/new' || p.startsWith('/host/') },
  { href: '/play', label: 'Play', on: (p: string) => p === '/play' || p.startsWith('/x/') },
  { href: '/leaderboard', label: 'Leaderboard', on: (p: string) => p === '/leaderboard' },
] as const;

/** The one header: the mark (home for a signed-in person, the landing page for a visitor), the three places, the bell
 *  and the account menu. `chip` off: the sign-in pages, which show the mark only. */
export function AppHeader({ chip = true }: { chip?: boolean }) {
  const me = useMeQuery();
  const path = usePathname() ?? '';
  const signedIn = chip && !!me.data;
  const link = (n: (typeof NAV)[number], small = false) => {
    const on = n.on(path);
    return (
      <Link
        key={n.href}
        href={n.href}
        aria-current={on ? 'page' : undefined}
        className={cn(
          'rounded-lg font-semibold transition-colors',
          small ? 'px-3 py-1.5 text-[13px]' : 'px-3 py-2 text-[14px]',
          on ? 'bg-ink-800 text-paper' : 'text-ink-300 hover:text-paper',
        )}
      >
        {n.label}
      </Link>
    );
  };
  return (
    <header className="sticky  top-0 z-[var(--ed-z-chrome)] border-b border-ink-800 bg-ink-950/80 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-5 py-3 sm:px-8">
        <Link
          href={signedIn ? '/home' : '/'}
          className="flex shrink-0 items-center gap-2.5 rounded-lg"
          aria-label={signedIn ? 'EarnDuel, your contests' : 'EarnDuel'}
        >
          <Mark size={28} />
          {/* the mark alone until there is room beside the menu and the account controls */}
          <span
            className={cn(
              'hidden font-display text-[16px] font-bold tracking-tight',
              signedIn ? 'xl:inline' : 'sm:inline',
            )}
          >
            EarnDuel
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {signedIn && (
            <nav aria-label="Main" className="mr-2 hidden items-center gap-1 sm:flex">
              {NAV.map((n) => link(n))}
            </nav>
          )}
          {signedIn && <FindPeople />}
          {chip && <AccountChip />}
        </div>
      </div>
      {signedIn && (
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-4 pb-2 sm:hidden">
          {NAV.map((n) => link(n, true))}
        </nav>
      )}
    </header>
  );
}

/** A person's picture: Google's, or their initials on the brand's dark tile. */
export function Avatar({ name, image, size = 40 }: { name: string; image?: string | null; size?: number }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?';
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-full border border-ink-700 object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full border border-ink-700 bg-ink-800 font-display font-bold text-ink-300"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials}
    </span>
  );
}

/** Signed in: the bell, and their picture opening a menu (their name and email, their profile, settings, sign out).
 *  Signed out: Sign in. */
export function AccountChip() {
  const me = useMeQuery();
  const predictions = usePredictionsStatusQuery();
  const dispatch = useAppDispatch();
  const router = useRouter();
  /* the bell's count: asked once a minute, only for a signed-in person */
  const bell = useNotificationsQuery(undefined, { pollingInterval: 60_000, skip: !me.data });
  if (me.isLoading) return <Skeleton className="h-9 w-24" />;
  if (!me.data)
    return (
      <Link
        href="/signin"
        className="inline-flex h-9 items-center rounded-lg border border-ink-700 px-3 text-[14px] font-semibold hover:border-ink-500"
      >
        Sign in
      </Link>
    );
  const p = me.data.profile;
  const item =
    'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800';
  const unread = bell.data?.unread ?? 0;
  return (
    <div className="flex items-center gap-1">
      <Link
        href="/notifications"
        className="relative grid size-9 place-items-center rounded-full text-ink-300 outline-none hover:bg-ink-900 hover:text-paper focus-visible:ring-2 focus-visible:ring-signal"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-paper px-1 text-[10px] leading-4 font-bold text-ink-950">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          className="flex items-center gap-2 rounded-pill py-1 pr-1 pl-3 outline-none hover:bg-ink-900 focus-visible:ring-2 focus-visible:ring-signal data-[state=open]:bg-ink-900"
          aria-label="Your account"
        >
          <span className="hidden text-[14px] text-ink-300 sm:inline">{p.handle ? '@' + p.handle : p.displayName}</span>
          <Avatar name={p.displayName} image={me.data.user.image} size={32} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            className="ed-fade z-[var(--ed-z-modal)] w-64 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
          >
            <div className="flex items-center gap-3 px-2.5 py-2.5">
              <Avatar name={p.displayName} image={me.data.user.image} size={36} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[14px] font-semibold">{p.displayName}</span>
                <span className="truncate text-[12px] text-ink-500">{me.data.user.email}</span>
              </span>
            </div>
            <DropdownMenu.Separator className="my-1 h-px bg-ink-700" />
            {p.handle && (
              <DropdownMenu.Item asChild>
                <Link href={`/u/${p.handle}`} className={item}>
                  <UserRound className="size-4 text-ink-300" aria-hidden /> Your profile
                </Link>
              </DropdownMenu.Item>
            )}
            {predictions.data?.enabled && predictions.data.allowedHere && (
              <DropdownMenu.Item asChild>
                <Link href="/predict" className={item}>
                  <CandlestickChart className="size-4 text-ink-300" aria-hidden /> Predictions
                </Link>
              </DropdownMenu.Item>
            )}
            <DropdownMenu.Item asChild>
              <Link href="/me/settings" className={item}>
                <Settings className="size-4 text-ink-300" aria-hidden /> Settings
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-ink-700" />
            <DropdownMenu.Item
              className={item}
              onSelect={() =>
                void signOut(dispatch)
                  .catch(() => undefined)
                  .then(() => router.replace('/'))
              }
            >
              <LogOut className="size-4 text-ink-300" aria-hidden /> Sign out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

/** Children see the signed-in person. Signed out: off to sign in, and back here after. `ready`: the handle, 18+ and the
 *  terms are done too (else off to /welcome first). */
export function SignedIn({
  next,
  ready = false,
  children,
}: {
  /** this page, to come back to */
  next: string;
  ready?: boolean;
  children: (me: Me) => ReactNode;
}) {
  const me = useMeQuery();
  const router = useRouter();
  const out = me.isError && (me.error as { status?: number } | undefined)?.status === 401;
  const unready = ready && me.data && !me.data.profile.ready;
  useEffect(() => {
    /* a cookie the server no longer knows (expired, signed out elsewhere) is cleared first, so the front door stops
       taking this browser for a signed-in one */
    if (out)
      void authApi
        .signOut({ body: {} })
        .catch(() => undefined)
        .then(() => router.replace('/signin?next=' + encodeURIComponent(next)));
    else if (unready) router.replace('/welcome?next=' + encodeURIComponent(next));
  }, [out, unready, next, router]);
  if (me.data && !unready) return <>{children(me.data)}</>;
  if (me.isError && !out)
    return (
      <AccountShell title="Something went wrong" lead={(me.error as { message?: string }).message ?? 'Try again.'}>
        <span />
      </AccountShell>
    );
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 py-16" aria-busy aria-label="Loading">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-28" />
    </div>
  );
}
