'use client';
// The admin console: sign in, then a sidebar of pages (Home, Operate, Safety, System, Team, Guide) and the page itself. What
// the signed-in role may do decides which buttons appear (the server decides again on every call). Where you are lives in the
// address (#people/ed_…), so reload, back and a copied link all land in the same place. Everything goes through this site's
// /api/admin proxy: the admin's token is an httpOnly cookie the page cannot read.
import {
  Activity,
  BarChart3,
  CalendarRange,
  Coins,
  Gauge,
  Image as ImageIcon,
  BookOpen,
  DoorOpen,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Trophy,
  Menu,
  ScrollText,
  ShieldAlert,
  Swords,
  Users,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Pill } from '@/components/ui/misc';
import { adminFetch } from '@/lib/admin-api';
import { adminSession, useAdminSignedIn } from '@/lib/admin-session';
import { cn } from '@/lib/cn';
import { rest, useAdminAttentionQuery, useAdminMeQuery } from '@/store/api';
import { useAppDispatch } from '@/store';
import { AdminsPage, MyAccount } from './admins';
import { go, useRoute } from './admin-route';
import { AuditPage } from './audit';
import { BattlesPage } from './battles';
import { BroadcastsPage } from './broadcasts';
import { BoutsPage } from './bouts';
import { CalloutsPage } from './callouts';
import { CardsPage } from './cards';
import { CoinsPage } from './coins';
import { GuidePage } from './guide';
import { EngagementPage } from './engagement';
import { GrowthPage } from './growth';
import { HealthPage } from './health';
import { HomePage } from './home';
import { PAGES, type PageId } from './help-content';
import { AdminLogin } from './login';
import { ModerationPage } from './moderation';
import { PeoplePage } from './people';
import { RoomsPage } from './rooms';
import { SeasonPage } from './season';
import { useOverview } from './health';

interface NavItem {
  id: PageId;
  icon: LucideIcon;
  /** shown only to super admins */
  superOnly?: boolean;
}
const NAV: Array<{ group: string; items: NavItem[] }> = [
  { group: 'Home', items: [{ id: 'home', icon: LayoutDashboard }] },
  { group: 'Marketing', items: [{ id: 'cards', icon: ImageIcon }] },
  {
    group: 'Growth',
    items: [
      { id: 'growth', icon: BarChart3 },
      { id: 'engagement', icon: Gauge },
    ],
  },
  {
    group: 'Operate',
    items: [
      { id: 'rooms', icon: DoorOpen },
      { id: 'battles', icon: Swords },
      { id: 'broadcasts', icon: Video },
      { id: 'callouts', icon: Megaphone },
      { id: 'bouts', icon: Trophy },
      { id: 'coins', icon: Coins },
      { id: 'season', icon: CalendarRange },
      { id: 'people', icon: Users },
    ],
  },
  { group: 'Safety', items: [{ id: 'moderation', icon: ShieldAlert }] },
  { group: 'System', items: [{ id: 'health', icon: Activity }] },
  {
    group: 'Team',
    items: [
      { id: 'audit', icon: ScrollText },
      { id: 'admins', icon: KeyRound, superOnly: true },
    ],
  },
  { group: 'Help', items: [{ id: 'guide', icon: BookOpen }] },
];

export function AdminApp() {
  const signedIn = useAdminSignedIn();
  const dispatch = useAppDispatch();
  /* signed out: forget everything fetched as that admin, so the next sign-in (maybe someone else, with another role) starts clean */
  useEffect(() => {
    if (!signedIn) dispatch(rest.util.resetApiState());
  }, [signedIn, dispatch]);
  if (!signedIn) return <AdminLogin />;
  return <Shell />;
}

function Shell() {
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const overview = useOverview();
  const me = useAdminMeQuery();
  const attention = useAdminAttentionQuery(undefined, { pollingInterval: 30_000 });
  /* a count beside a page: what waits there */
  const counts: Partial<Record<PageId, number>> = {};
  for (const i of attention.data?.items ?? [])
    if (i.count && i.severity !== 'info') counts[i.page] = (counts[i.page] ?? 0) + i.count;
  const isSuper = me.data?.role === 'super';
  const page = route.page === 'admins' && !isSuper ? 'home' : route.page;

  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-5">
      {NAV.map((g) => {
        const items = g.items.filter((i) => !i.superOnly || isSuper);
        if (!items.length) return null;
        return (
          <div key={g.group} className="flex flex-col gap-1">
            <span className="ed-label-mono px-3 text-ink-500">{g.group}</span>
            {items.map((i) => {
              const on = page === i.id;
              const n = counts[i.id];
              return (
                <button
                  key={i.id}
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => {
                    go(i.id);
                    setMenu(false);
                  }}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors',
                    on ? 'bg-ink-800 text-paper' : 'text-ink-300 hover:bg-ink-800/60 hover:text-paper',
                  )}
                >
                  <i.icon className={cn('size-[18px] shrink-0', on && 'text-signal')} aria-hidden />
                  <span className="flex-1">{PAGES[i.id].title}</span>
                  {n ? (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber/20 px-1.5 font-mono text-[11px] text-amber">
                      {n}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const identity = (
    <div className="flex flex-col gap-3">
      {me.data && (
        <button
          type="button"
          onClick={() => setAccount(true)}
          className="rounded-lg px-3 py-2 text-left transition-colors hover:bg-ink-800"
        >
          <span className="block truncate text-[14px] text-paper">{me.data.email}</span>
          <span className="block text-[12px] text-ink-500">
            {me.data.role === 'super' ? 'super admin' : me.data.role} · my account
          </span>
        </button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="justify-start"
        onClick={() => {
          /* ends the cookie on the proxy, then the tab's own "signed in" note */
          void adminFetch('logout', { method: 'POST', body: {} })
            .catch(() => undefined)
            .finally(() => adminSession.clear());
        }}
      >
        <LogOut className="size-4" aria-hidden /> Sign out
      </Button>
    </div>
  );

  const status = (
    <div className="flex flex-wrap items-center gap-1.5">
      {overview.data && (
        <>
          <Pill tone={overview.data.env === 'production' ? 'long' : 'amber'}>{overview.data.env}</Pill>
          {overview.data.release && <Pill>{overview.data.release.slice(0, 7)}</Pill>}
          <Pill tone={overview.data.live.engine === 'running' ? 'long' : 'amber'} dot>
            engine {overview.data.live.engine}
          </Pill>
        </>
      )}
      {overview.isError && (
        <Pill tone="short" dot>
          server not answering
        </Pill>
      )}
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      {/* the sidebar (a desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-ink-700 bg-ink-950 p-4 lg:flex">
        <div className="flex flex-col gap-3 px-1 pt-1">
          <div className="flex items-center gap-3">
            <Mark size={28} />
            <Eyebrow>Admin</Eyebrow>
          </div>
          {status}
        </div>
        {nav}
        <div className="mt-auto border-t border-ink-700 pt-3">{identity}</div>
      </aside>

      {/* the top bar and its menu (a phone) */}
      <header className="sticky top-0 z-[var(--ed-z-sticky)] flex items-center gap-3 border-b border-ink-700 bg-ink-950/95 px-4 py-3 backdrop-blur lg:hidden">
        <Mark size={24} />
        <span className="flex-1 font-semibold">{PAGES[page].title}</span>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={menu}
          aria-label={menu ? 'Close the menu' : 'Open the menu'}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </Button>
      </header>
      {menu && (
        <div className="flex flex-col gap-5 border-b border-ink-700 bg-ink-950 p-4 lg:hidden">
          {status}
          {nav}
          {identity}
        </div>
      )}

      <main className="mx-auto flex w-full max-w-[1180px] min-w-0 flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
        {page === 'home' && <HomePage />}
        {page === 'cards' && <CardsPage />}
        {page === 'growth' && <GrowthPage />}
        {page === 'engagement' && <EngagementPage />}
        {page === 'rooms' && <RoomsPage openId={route.id} />}
        {page === 'battles' && <BattlesPage />}
        {page === 'broadcasts' && <BroadcastsPage />}
        {page === 'callouts' && <CalloutsPage />}
        {page === 'bouts' && <BoutsPage />}
        {page === 'coins' && <CoinsPage />}
        {page === 'season' && <SeasonPage />}
        {page === 'people' && <PeoplePage openId={route.id} />}
        {page === 'moderation' && <ModerationPage />}
        {page === 'health' && <HealthPage />}
        {page === 'audit' && <AuditPage />}
        {page === 'admins' && isSuper && <AdminsPage />}
        {page === 'guide' && <GuidePage />}
      </main>
      <MyAccount open={account} onOpenChange={setAccount} />
    </div>
  );
}
