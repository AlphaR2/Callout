import type { Metadata } from 'next';
import { LessonPage } from '@/components/ladder/learn';

export const metadata: Metadata = { title: 'Lesson', robots: { index: false, follow: true } };

export default function LessonRoute({ params }: PageProps<'/learn/[id]'>) {
  return params.then(({ id }) => <LessonPage id={id} />);
}
