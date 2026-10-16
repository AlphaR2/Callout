import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { CalloutView } from '@earnduel/contract';
import { CalloutPage } from '@/components/callouts/callout-page';
import { API_URL } from '@/lib/api';

/** the callout as a stranger sees it: for the title and the picture a shared link shows */
async function look(id: string): Promise<CalloutView | null> {
  try {
    const r = await fetch(`${API_URL}/v1/callouts/${encodeURIComponent(id)}`, { next: { revalidate: 30 } });
    return r.ok ? ((await r.json()) as CalloutView) : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<'/x/[callout]'>): Promise<Metadata> {
  const { callout } = await params;
  const c = await look(callout);
  const chal = c?.players.find((p) => p.challenger);
  const others = c?.players.filter((p) => !p.challenger).map((p) => '@' + p.handle) ?? [];
  const title =
    c?.state === 'done' && c.result?.winner
      ? `@${c.result.winner} won the duel`
      : chal
        ? `@${chal.handle} called out ${others.join(', ')}`
        : 'A callout on EarnDuel';
  const description = c ? `${c.roundMin} minutes, paper money.` : 'Live paper-money trading contests on EarnDuel.';
  const image = `${API_URL}/v1/callouts/${encodeURIComponent(callout)}/card.png`;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default function CalloutRoute({ params }: PageProps<'/x/[callout]'>) {
  return (
    <Suspense fallback={<main className="flex-1 bg-ink-950" />}>
      {params.then(({ callout }) => (
        <CalloutPage id={callout} />
      ))}
    </Suspense>
  );
}
