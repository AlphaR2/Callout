'use client';
// The admin area: sign in, then seven views (overview, providers, rooms, people, performance, errors, audit). Rooms carry the
// operator's actions (end a room, evict an engine, resend a pass email), each confirmed and each written to the audit list.
// Everything goes through this site's /api/admin proxy: the operator's token is an httpOnly cookie the page cannot read.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Pill } from '@/components/ui/misc';
import { adminFetch } from '@/lib/admin-api';
import { adminSession, useAdminSignedIn } from '@/lib/admin-session';
import { cn } from '@/lib/cn';
import { AdminLogin } from './login';
import { PeopleView } from './people';
import { AuditView, ErrorsView, OverviewView, PerformanceView, ProvidersView, RoomsView, useOverview } from './views';

const TABS = ['Overview', 'Providers', 'Rooms', 'People', 'Performance', 'Errors', 'Audit'] as const;
type Tab = (typeof TABS)[number];

export function AdminApp() {
  const signedIn = useAdminSignedIn();
  if (!signedIn) return <AdminLogin />;
  return <Shell />;
}

function Shell() {
  const [tab, setTab] = useState<Tab>('Overview');
  /* the overview is also the header's source: environment, release, and whether the server is up at all */
  const overview = useOverview();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-5 px-4 py-5">
      <header className="flex flex-wrap items-center gap-3">
        <Mark size={28} />
        <Eyebrow>Admin</Eyebrow>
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
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            /* ends the cookie on the proxy, then the tab's own "signed in" note */
            void adminFetch('logout', { method: 'POST', body: {} })
              .catch(() => undefined)
              .finally(() => adminSession.clear());
          }}
        >
          Sign out
        </Button>
      </header>
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto border-b border-ink-700">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => setTab(t)}
            className={cn(
              '-mb-px h-11 shrink-0 border-b-2 px-4 text-[15px] transition-colors',
              tab === t ? 'border-signal text-paper' : 'border-transparent text-ink-300 hover:text-paper',
            )}
          >
            {t}
          </button>
        ))}
      </nav>
      <main className="flex flex-col gap-5">
        {tab === 'Overview' && <OverviewView query={overview} />}
        {tab === 'Providers' && <ProvidersView />}
        {tab === 'Rooms' && <RoomsView />}
        {tab === 'People' && <PeopleView />}
        {tab === 'Performance' && <PerformanceView heapLimitMb={overview.data?.process.heapLimitMb ?? null} />}
        {tab === 'Errors' && <ErrorsView />}
        {tab === 'Audit' && <AuditView />}
      </main>
    </div>
  );
}
