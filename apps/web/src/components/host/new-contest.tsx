'use client';
// /new: a new contest is hosted by the signed-in person. Signed out, they sign in first (and choose a handle) and come
// back here; the half-typed draft is kept in the tab meanwhile.
import { SignedIn } from '@/components/account/shell';
import { RoomForm } from './room-form';

export function NewContest() {
  return (
    <SignedIn next="/new" ready>
      {() => <RoomForm />}
    </SignedIn>
  );
}
