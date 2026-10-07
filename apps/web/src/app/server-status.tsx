'use client';
import { useEffect, useState } from 'react';
import { API_URL, api } from '@/lib/api';

type Health = Awaited<ReturnType<typeof api.health>>;

/** What the backend says about itself, read through the shared contract. */
export function ServerStatus() {
  const [health, setHealth] = useState<Health | 'down' | null>(null);
  useEffect(() => {
    let live = true;
    api.health().then(
      (h) => live && setHealth(h),
      () => live && setHealth('down'),
    );
    return () => {
      live = false;
    };
  }, []);

  const rows: Array<[string, string]> =
    health && health !== 'down' && health.status === 200
      ? [
          ['Database', health.body.store === 'postgres' ? 'Postgres' : 'PGlite (local)'],
          ['Jobs', health.body.jobs],
          ['Video', health.body.realtime ? 'LiveKit ready' : 'not set up'],
          ['Email', health.body.mail],
          ['Hosting', health.body.hostCode ? 'host code required' : 'open (local)'],
        ]
      : [];

  return (
    <section aria-labelledby="server-heading" className="rounded-card border border-ink-700 bg-ink-900 p-6">
      <h2 id="server-heading" className="ed-label-mono text-ink-300">
        Server
      </h2>
      <p className="mt-2 ed-data-m break-all text-ink-300">{API_URL}</p>
      {health === null && <p className="mt-4 ed-body-m text-ink-300">Checking…</p>}
      {(health === 'down' || (health && health !== 'down' && health.status !== 200)) && (
        <p role="status" className="mt-4 ed-body-m text-short">
          The server is not answering. Start it with <code className="ed-num">pnpm --filter @earnduel/server dev</code>.
        </p>
      )}
      {rows.length > 0 && (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="ed-label-mono text-ink-500">Status</dt>
          <dd className="ed-body-m text-long">Online</dd>
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="ed-label-mono text-ink-500">{k}</dt>
              <dd className="ed-body-m text-paper">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
