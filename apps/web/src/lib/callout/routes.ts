// Callout's URLs (decided 27 Nov 2026: "proper routes, everywhere"). The founder's app is one screen that switches its
// view in memory, so everything lived at /home and back, forward and shared links did nothing. Every screen now has its
// own Next.js route (app/(callout)/…), and this file is the map between the two, both ways:
//
//   /trade                    Trade, on the market you were on      /live            Live, the first show
//   /trade/BTC                Trade, on BTC                         /live/<show>     Live, on that show
//   /trade/BTC/calls          the calls reel on BTC                 /you             You (positions)
//   /you/calls, /you/history, /you/library, /you/bouts               a list on You
//   /bouts/new, /bouts/solo   setting up a bout or a solo session   /bouts/lobby     your bout's room
//   /leaderboard[/season|/rising]  the boards                       /u/<handle>      a person's profile
//
// `pathOf` reads where his app is; `applyPath` takes his app there. Both only act on a difference, so neither loops.
// Sheets other than the boards are not addresses (they are dialogs); `?sheet=notes|settings|wallet` opens one.
import { BS, openBoutSetup } from '@/callout/core/bouts';
import { SEAMS } from '@/callout/seams';
import { openWallet } from '@/callout/core/coins';
import { pairOf } from '@/callout/core/market';
import { REEL, mediaShow } from '@/callout/core/media';
import { BOARDS_UI, openBoards } from '@/callout/core/season';
import { WATCH } from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { TRADE, openAnalyst, setTrade } from '@/callout/core/trade';
import { UI, closeSheets, go } from '@/callout/core/ui';
import { YOU, openNotes, openSettings, setYouTab, type YouTab } from '@/callout/core/you';
import type { BoardTab } from '@/callout/types/edge';
import type { Show } from '@/callout/types/show';

const TAB_URL: Record<YouTab, string> = {
  pos: 'positions',
  calls: 'calls',
  hist: 'history',
  lib: 'library',
  bouts: 'bouts',
  coins: 'coins',
};
const URL_TAB = Object.fromEntries(Object.entries(TAB_URL).map(([k, v]) => [v, k])) as Record<string, YouTab>;
const BOARDS: BoardTab[] = ['skill', 'season', 'rising'];
const enc = encodeURIComponent;

/** a show's address: a real room by its id, one of his shows by its key */
const slugOf = (sh: Show) => (sh.cfg.key.startsWith('room:') ? sh.cfg.key.slice(5) : sh.cfg.key);

/** Where his app is now, as a path. */
export function pathOf(): string {
  /* Settings sits beside his rail with his app on You underneath (components/account/settings-frame.tsx) */
  if (UI.view === 'you' && typeof window !== 'undefined' && window.location.pathname === '/me/settings')
    return '/me/settings';
  if (UI.sheet === 'shBoards') return BOARDS_UI.tab === 'skill' ? '/leaderboard' : `/leaderboard/${BOARDS_UI.tab}`;
  switch (UI.view) {
    case 'trade':
      return `/trade/${enc(ST.pair.s)}`;
    case 'calls':
      return `/trade/${enc((REEL.SCOPE ?? ST.pair).s)}/calls`;
    case 'live': {
      const sh = WATCH.cur();
      return sh ? `/live/${enc(slugOf(sh))}` : '/live';
    }
    case 'you':
      return YOU.tab === 'pos' ? '/you' : `/you/${TAB_URL[YOU.tab]}`;
    case 'analyst':
      return TRADE.anKey ? `/u/${enc(TRADE.anKey)}` : '/trade';
    case 'bout':
      return BS ? (BS.solo ? '/bouts/solo' : '/bouts/new') : '/bouts/lobby';
  }
}

/** The first part of a path: a change in it is a new screen (pushed), a change after it is a move within one (replaced). */
export const screenOf = (path: string) => path.split('/')[1] ?? '';

/** Take his app to a path (and `?sheet=`), changing only what differs. */
export function applyPath(path: string, search = ''): void {
  const [top = '', a, b] = path.split('/').filter(Boolean).map(decodeURIComponent);
  switch (top) {
    case 'trade': {
      const p = a ? pairOf(a.toUpperCase()) : null;
      if (p && p !== ST.pair) setTrade(p, ST.tf);
      if (b === 'calls') {
        if (UI.view !== 'calls') mediaShow(p ?? ST.pair);
      } else if (UI.view !== 'trade') go('trade');
      break;
    }
    case 'live': {
      if (UI.view !== 'live') go('live');
      if (a) {
        const sh = WATCH.shows.find((s) => slugOf(s) === a);
        if (sh && sh !== WATCH.cur()) sh.showMe();
      }
      break;
    }
    case 'you': {
      const tab = (a && URL_TAB[a]) || 'pos';
      if (YOU.tab !== tab) setYouTab(tab);
      if (UI.view !== 'you') go('you');
      break;
    }
    case 'bouts':
      if (a === 'new' && (UI.view !== 'bout' || !BS || BS.solo)) openBoutSetup();
      else if (a === 'solo' && (UI.view !== 'bout' || !BS || !BS.solo)) openBoutSetup('solo');
      /* our server: a bout's lobby is EarnDuel's (your console, or your pass), never his simulated one (28 Nov 2026) */
      else if (a === 'lobby' && SEAMS.bouts) {
        if (ST.room) SEAMS.bouts.enter();
      } else if (a === 'lobby' && ST.room && ST.room.status === 'lobby' && UI.view !== 'bout') go('bout');
      break;
    case 'leaderboard': {
      const tab = BOARDS.includes(a as BoardTab) ? (a as BoardTab) : 'skill';
      if (UI.sheet !== 'shBoards' || BOARDS_UI.tab !== tab) openBoards(tab);
      break;
    }
    case 'me':
      if (a === 'settings' && UI.view !== 'you') go('you');
      break;
    case 'u':
      if (a && (UI.view !== 'analyst' || TRADE.anKey !== a.toLowerCase())) openAnalyst(a);
      break;
  }
  /* a board address left for another: the boards sheet closes */
  if (top !== 'leaderboard' && UI.sheet === 'shBoards') closeSheets();
  const sheet = new URLSearchParams(search).get('sheet');
  if (sheet === 'notes') openNotes();
  else if (sheet === 'settings') openSettings();
  else if (sheet === 'wallet') openWallet();
}
