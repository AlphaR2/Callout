// You, in the founder's app (added by the main app; his build has no account). His You header always shows "YU" and his
// Settings sheet has no account actions, because his prototype had no one signed in. This fills `SEAMS.me` from our
// server, EarnDuel's way: your name and photo for his header, and the account actions his Settings sheet lists with our
// server (your profile, finding people to follow, your contests, signing out). Decided 27 Nov 2026
// (docs/CALLOUT-UI-CHECKLIST.md, section 6).
import { setPhoneBouts } from './phone-bouts';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { AN } from '@/callout/core/calls';
import { SEAMS } from '@/callout/seams';

const meSchema = z.object({
  user: z.object({
    name: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
  }),
  profile: z
    .object({
      handle: z.string().nullable().optional(),
      displayName: z.string().nullable().optional(),
      ready: z.boolean().optional(),
    })
    .nullable(),
  can: z.object({ phoneBouts: z.boolean().optional() }).optional(),
});

export interface MeDeps {
  api: string;
  fetch?: typeof fetch;
  /** where the browser goes (tests pass a recorder) */
  go?: (href: string) => void;
}

/* the Find people search is ours (components/account/find-people.tsx), opened by the Callout layout */
const finders = new Set<() => void>();
/* the account menu is ours (app/(callout)/account-menu.tsx); his You header opens it on the phone */
const menus = new Set<() => void>();
/** the Callout layout's account menu listens here */
export function onAccountMenu(fn: () => void): () => void {
  menus.add(fn);
  return () => menus.delete(fn);
}
/* the bout and Edge guide is ours (components/show/bout-rules.tsx), opened by the Callout layout */
const guides = new Set<() => void>();
export function onBoutGuide(fn: () => void): () => void {
  guides.add(fn);
  return () => guides.delete(fn);
}
/* a signed-in person who has not finished the first step (a name, a handle, 18+, the terms) is sent to it by the Callout
   layout, whichever way they signed in (Google included) */
const unfinished = new Set<() => void>();
export function onProfileUnfinished(fn: () => void): () => void {
  unfinished.add(fn);
  return () => unfinished.delete(fn);
}
/** /home's page listens here to open our Find people search */
export function onFindPeople(fn: () => void): () => void {
  finders.add(fn);
  return () => finders.delete(fn);
}

export function connectMe(d: MeDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const go = d.go ?? ((href: string) => window.location.assign(href));
  let stopped = false;

  SEAMS.me = {
    name: '',
    email: '',
    handle: null,
    photo: null,
    menu: () => {
      for (const f of menus) f();
    },
    profile: () => go('/me/settings'),
    /* the wallet card lives in Settings → Account (components/wallet/wallet-card.tsx) */
    wallet: () => go('/me/settings#account'),
    findPeople: () => {
      for (const f of finders) f();
    },
    guide: () => {
      for (const f of guides) f();
    },
    contests: () => go('/you/bouts'),
    async signOut() {
      await doFetch(`${api}/v1/auth/sign-out`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }).catch(() => undefined);
      go('/');
    },
  };

  const ready = (async () => {
    try {
      const r = await doFetch(`${api}/v1/me`, { credentials: 'include' });
      if (!r.ok || stopped) return;
      const m = meSchema.safeParse(await r.json());
      if (!m.success || !SEAMS.me) return;
      const p = m.data.profile;
      SEAMS.me.name = p?.displayName || m.data.user.name || p?.handle || '';
      SEAMS.me.handle = p?.handle ?? null;
      SEAMS.me.email = m.data.user.email ?? '';
      /* only a picture this server keeps (the page's image policy allows our server, not Google's) */
      const img = m.data.user.image ?? null;
      SEAMS.me.photo = img && img.startsWith(`${api}/v1/avatars/`) ? img : null;
      /* his "you" analyst (your own calls on the read, the reel and the analyst page) is named "You": your name */
      if (SEAMS.me.name && AN.you) AN.you.name = SEAMS.me.name;
      setPhoneBouts(!!m.data.can?.phoneBouts);
      if (p && p.ready === false) unfinished.forEach((fn) => fn());
      emit('you');
      emit('calls');
    } catch {
      /* his header keeps your initials until the next load */
    }
  })();

  return {
    ready,
    stop() {
      stopped = true;
      SEAMS.me = null;
      setPhoneBouts(false);
    },
  };
}
