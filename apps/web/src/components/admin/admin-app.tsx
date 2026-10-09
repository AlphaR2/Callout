'use client';
// The admin area: sign in, then five read-only views (overview, providers, rooms, performance, errors). It looks and never
// acts: no button here changes a room, a provider or a setting. Everything comes from the server's /v1/admin routes, which
// refuse anything but the operator's token.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Pill } from '@/components/ui/misc';
import { adminSession, useAdminToken } from '@/lib/admin-session';
import { cn } from '@/lib/cn';
import { AdminLogin } from './login';
import { ErrorsView, OverviewView, PerformanceView, ProvidersView, RoomsView, useOverview } from './views';

const TABS = ['Overview', 'Providers', 'Rooms', 'Performance', 'Errors'] as const;
type Tab = (typeof TABS)[number];

export function AdminApp() {
  const token = useAdminToken();
  if (!token) return <AdminLogin />;
  return <Shell token={token} />;
}

function Shell({ token }: { token: string }) {
  const [tab, setTab] = useState<Tab>('Overview');
  /* the overview is also the header's source: environment, release, and whether the server is up at all */
  const overview = useOverview(token);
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
        <Button size="sm" className="ml-auto" onClick={() => adminSession.clear()}>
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
        {tab === 'Providers' && <ProvidersView token={token} />}
        {tab === 'Rooms' && <RoomsView token={token} />}
        {tab === 'Performance' && (
          <PerformanceView token={token} heapLimitMb={overview.data?.process.heapLimitMb ?? null} />
        )}
        {tab === 'Errors' && <ErrorsView token={token} />}
      </main>
    </div>
  );
}
