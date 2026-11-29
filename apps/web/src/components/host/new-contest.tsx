'use client';
// /new: a new contest is hosted by the signed-in person. Signed out, they sign in first (and choose a handle) and come
// back here; the half-typed draft is kept in the tab meanwhile.
import { useSearchParams } from 'next/navigation';
import { SignedIn } from '@/components/account/shell';
import { useMeQuery } from '@/store/api';
import { RoomForm } from './room-form';

export function NewContest() {
  /* a bout or a solo session (You › New bout, Solo) comes back here as one after signing in */
  const q = useSearchParams()?.toString();
  /* on a phone only where the server allows it (ED_PHONE_BOUTS, `can.phoneBouts`) */
  const phone = !!useMeQuery().data?.can.phoneBouts;
  return (
    <>
      <p className={`mx-auto max-w-md p-6 text-center text-sm md:hidden${phone ? ' !hidden' : ''}`}>
        Bouts and solo sessions are made on a computer for now. On your phone, trade and practise on Trade.
      </p>
      <div className={phone ? 'block' : 'hidden md:block'}>
        <SignedIn next={q ? `/new?${q}` : '/new'} ready>
          {() => <RoomForm />}
        </SignedIn>
      </div>
    </>
  );
}
