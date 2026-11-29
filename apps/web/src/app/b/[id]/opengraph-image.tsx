// The preview image of a shared session link (lib/share-image.tsx).
import { shareImage, shareImageSize } from '@/lib/share-image';

export const alt = 'A shared session on Callout';
export const size = shareImageSize;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return shareImage((await params).id);
}
