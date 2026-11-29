import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SharePage } from '@/components/share/share-page';
import { headline, loadShare } from '@/lib/share';

// A shared trade (a Callout share link; components/share/share-page.tsx). Public: no account needed.
export async function generateMetadata({ params }: PageProps<'/t/[id]'>): Promise<Metadata> {
  const s = await loadShare((await params).id);
  const title = s ? headline(s) : 'A shared trade';
  return { title, openGraph: { title }, twitter: { card: 'summary_large_image', title } };
}

export default function Page({ params }: PageProps<'/t/[id]'>) {
  return (
    <Suspense fallback={null}>
      {params.then(({ id }) => (
        <SharePage id={id} />
      ))}
    </Suspense>
  );
}
