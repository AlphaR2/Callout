import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { PublicProfile } from '@earnduel/contract';
import { ProfileView } from '@/components/profile/profile-view';
import { API_URL } from '@/lib/api';

/** the profile as a stranger would see it: for the page's title and the picture a shared link shows */
async function look(handle: string): Promise<PublicProfile | null> {
  try {
    const r = await fetch(`${API_URL}/v1/users/${encodeURIComponent(handle)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as PublicProfile) : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<'/u/[handle]'>): Promise<Metadata> {
  const { handle } = await params;
  const p = await look(handle);
  /* only facts the server returned: a private profile gives its handle and nothing else */
  const title = p ? (p.displayName ? `${p.displayName} (@${p.handle})` : `@${p.handle}`) : `@${handle}`;
  const s = p?.standing;
  const facts = [
    s?.rating.onBoard && s.rating.score != null ? `Rating ${s.rating.score}` : null,
    s?.rating.rank ? `#${s.rating.rank} on the board` : null,
    s && s.record.contests > 0
      ? `${s.record.wins} win${s.record.wins === 1 ? '' : 's'} in ${s.record.contests} contests`
      : null,
  ].filter(Boolean);
  const description = facts.length ? facts.join(' · ') : 'Live paper-money trading contests on EarnDuel.';
  const image = `${API_URL}/v1/users/${encodeURIComponent(handle.toLowerCase())}/card.png`;
  return {
    title,
    description,
    robots: { index: false, follow: true },
    openGraph: { title, description, type: 'profile', images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default function UserPage({ params }: PageProps<'/u/[handle]'>) {
  return (
    <Suspense fallback={<main className="flex-1 bg-ink-950" />}>
      {params.then(({ handle }) => (
        <ProfileView handle={handle.toLowerCase()} />
      ))}
    </Suspense>
  );
}
