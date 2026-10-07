import type { Metadata } from 'next';
import { RoomForm } from '@/components/host/room-form';

export const metadata: Metadata = { title: 'New contest' };

export default function NewContestPage() {
  return <RoomForm />;
}
