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
  const me = useMeQuery();
  const phone = !!me.data?.can.phoneBouts;
  /* the notice only once the server has answered no: while the answer is on its way (or signed out, which goes to sign-in)
     the page goes straight on */
  const refused = !!me.data && !phone;
  return (
    <>
      <p className={`mx-auto max-w-md p-6 text-center text-sm md:hidden${refused ? '' : ' !hidden'}`}>
        Bouts and solo sessions are made on a computer for now. On your phone, trade and practise on Trade.
      </p>
      <div className={refused ? 'hidden md:block' : 'block'}>
        <SignedIn next={q ? `/new?${q}` : '/new'} ready>
          {() => <RoomForm />}
        </SignedIn>
      </div>
    </>
  );
}
