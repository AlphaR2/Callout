import { permanentRedirect } from 'next/navigation';

/** A listed show's public page is the watch page (decided 29 Nov 2026); the old address keeps working. */
export default async function Show({ params }: PageProps<'/s/[room]'>) {
  const { room } = await params;
  permanentRedirect(`/w/${encodeURIComponent(room)}`);
}
