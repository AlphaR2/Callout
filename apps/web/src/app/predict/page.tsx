import type { Metadata } from 'next';
import { Predictions } from '@/components/markets/predictions';

export const metadata: Metadata = { title: 'Predictions' };

export default function PredictPage() {
  return <Predictions />;
}
