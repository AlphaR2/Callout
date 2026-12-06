'use client';
// Settings inside the Callout app (Daniel, 29 Nov 2026): his rail (or tab bar on a phone) stays, and the page sits in the
// content area beside it, with a way back to You. His app runs underneath on You (lib/callout/routes.ts knows
// `/me/settings`), so tapping Trade or Live leaves the page the usual way. No EarnDuel header here.
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { WIDE } from '@/callout/core/ui';
import { useUI } from '@/callout/react/hooks';

/** how much of the screen his rail (wide) or tab bar (phone) takes: measured, so the page never covers it */
function useChrome(): { wide: boolean; size: number } {
  useUI();
  const wide = WIDE();
  const [size, setSize] = useState(wide ? 84 : 64);
  useEffect(() => {
    const measure = () => {
      const t = document.getElementById('tabs');
      if (t) setSize(Math.round(wide ? t.getBoundingClientRect().width : t.getBoundingClientRect().height));
    };
    measure();
    const id = setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(id);
      window.removeEventListener('resize', measure);
    };
  }, [wide]);
  return { wide, size };
}

export function SettingsFrame({ title, children }: { title: string; children: ReactNode }) {
  const { wide, size } = useChrome();
  return (
    <section
      id="settingsPage"
      aria-label={title}
      /* above the callout app (its views and scrim stop at 44) but under a modal (50): at 60 it hid every dialog opened from Settings */
      className="fixed top-0 right-0 z-[48] overflow-y-auto bg-ink-950 text-paper"
      style={wide ? { left: size, bottom: 0 } : { left: 0, bottom: size }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 pt-6 pb-16 sm:pt-10">
        <div className="flex items-center gap-4">
          <Link
            href="/you"
            aria-label="Home"
            className="grid size-10 place-items-center rounded-[10px] border border-ink-700 text-ink-300 outline-none hover:text-paper focus-visible:ring-2 focus-visible:ring-signal"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <h1 className="font-display text-[clamp(26px,4.5vw,34px)] leading-[1.05] font-bold tracking-[-0.02em]">
            {title}
          </h1>
        </div>
        {children}
      </div>
    </section>
  );
}
