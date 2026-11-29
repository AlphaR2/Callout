'use client';
// The browser's side of an account: where to go after signing in, and the steps that follow a sign-in or sign-out.
// The session itself is an httpOnly cookie the server sets; the page never sees it. Whether someone is signed in is the
// `me` query (store/api.ts): 200 is a person, 401 is signed out.
import { api, authApi, data } from '@/lib/api';
import { useHost } from '@/lib/host';
import { rest } from '@/store/api';
import type { AppDispatch } from '@/store';

/** a place in this app to return to after signing in: a path on this site only, never another address */
export function safeNext(next: string | null | undefined, fallback = '/trade'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}

/** where Google sends the browser back to (the web app's own address) */
export const here = (path: string) => window.location.origin + path;

/** Ask Google for its sign-in page and go there. Google returns to the server, which sets the session and sends the
 *  browser on to `next` (a new account goes to /welcome first). */
export async function continueWithGoogle(next: string) {
  const out = await data(
    authApi.signInSocial({
      body: {
        provider: 'google',
        callbackURL: here(next),
        newUserCallbackURL: here('/welcome?next=' + encodeURIComponent(next)),
        errorCallbackURL: here('/signin?error=google&next=' + encodeURIComponent(next)),
        disableRedirect: true,
      },
    }),
    200,
  );
  if (!out.url) throw new Error('Google sign-in is not available right now.');
  window.location.assign(out.url);
}

/** After any sign-in: move the rooms this browser made before signing in to the account (once it has a handle), and
 *  swap in the new host tokens the server gives back. Rooms it cannot claim (another account's, a show in progress)
 *  stay as they are. */
export async function claimDeviceRooms() {
  const s = useHost.getState();
  if (!s.rooms.length) return 0;
  const out = await data(api.claimRooms({ body: { rooms: s.rooms.map((r) => ({ id: r.id, token: r.token })) } }), 200);
  for (const r of out.rooms) {
    const kept = s.rooms.find((x) => x.id === r.id);
    if (kept) s.remember({ ...kept, token: r.token });
  }
  return out.rooms.length;
}

/** what the account changed: every read that depends on who is signed in asks again */
export const refreshAccount = (dispatch: AppDispatch) => dispatch(rest.util.invalidateTags(['Me']));

export async function signOut(dispatch: AppDispatch, everywhere = false) {
  if (everywhere) await data(authApi.signOutEverywhere({ body: {} }), 200);
  else await data(authApi.signOut({ body: {} }), 200);
  /* the rooms this browser held were this person's: the next person to sign in here starts with none */
  useHost.setState({ rooms: [] });
  dispatch(rest.util.resetApiState());
}
