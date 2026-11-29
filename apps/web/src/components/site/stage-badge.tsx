'use client';
// A small "Staging" mark on every page when our server says it is a staging copy (ED_STAGING, `/v1/health` `stage`),
// so nobody mistakes a test for the real app (decided 28 Nov 2026). Nothing shows in production or locally. It never
// takes a click: the pages under it keep working.
import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/api';

export function StageBadge() {
  const [staging, setStaging] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`${API_URL}/v1/health`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h: { stage?: string } | null) => {
        if (live && h?.stage === 'staging') setStaging(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!staging) return null;
  return (
    <div
      aria-label="Staging copy"
      className="pointer-events-none fixed top-2 left-1/2 z-[var(--ed-z-critical)] -translate-x-1/2 rounded-full bg-signal px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.12em] text-ink-950 uppercase shadow-[0_4px_14px_rgba(0,0,0,.45)]"
    >
      Staging
    </div>
  );
}
