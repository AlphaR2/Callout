// The terms and the privacy notice, in plain words. They say what the product does today; the full texts follow legal
// review, and each page says so.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark } from '@/components/ui/misc';

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <Mark size={28} />
          <span className="font-display text-[16px] font-bold">EarnDuel</span>
        </Link>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-5 pt-4 pb-16 sm:px-8">
        <Eyebrow>A plain summary · the full text follows legal review</Eyebrow>
        <h1 className="font-display text-[36px] leading-tight font-bold tracking-tight">{title}</h1>
        <div className="flex flex-col gap-4 text-[16px] leading-relaxed text-ink-300 [&_h2]:mt-4 [&_h2]:font-semibold [&_h2]:text-paper [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </main>
    </div>
  );
}
