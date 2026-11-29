// Seam 5 (bouts) since 28 Nov 2026: a bout or a solo session is made and played on EarnDuel's own screens (its setup
// with the drum, passes, lobby with the door, console, the guest's seat check and desk, watch page, result), with his
// mechanics on the server (Edge, coins). His You keeps the list: this adapter fills it from the server (your invites, the
// bout you are in, your results) and moves you to EarnDuel's pages: New bout and Solo to the setup, Open lobby to your
// console or your pass, Accept to your pass (Decline leaves it). Nothing here decides anything; nothing plays a bout here.
import { boutView, type BoutView } from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { FRIENDS } from '@/callout/core/room';
import { ST } from '@/callout/core/state';
import { toast, WIDE } from '@/callout/core/ui';
import { phoneBouts } from './phone-bouts';
import { pairOf } from '@/callout/core/market';
import { SEAMS, type BoutPending, type BoutsSeam } from '@/callout/seams';
import type { BoutInvite, BoutRecord } from '@/callout/types/bouts';
import type { Room, RoomFriend } from '@/callout/types/core';

const POLL_MS = 5000;
/** while an invite is open or your bout is in its lobby: answers show within two seconds */
const QUICK_MS = 2000;
const mineSchema = z.object({ invites: z.array(boutView), active: z.array(boutView), past: z.array(boutView) });
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export interface BoutsDeps {
  api: string;
  fetch?: typeof fetch;
  /** open one of EarnDuel's pages (the setup, a console, a pass); defaults to the browser's own navigation */
  go?: (href: string) => void;
}

export function connectBouts(d: BoutsDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const go = d.go ?? ((href: string) => window.location.assign(href));
  /* his invites have number ids */
  const nums = new Map<string, number>(),
    byNum = new Map<number, BoutView>();
  const numOf = (id: string) => {
    let n = nums.get(id);
    if (n == null) nums.set(id, (n = nums.size + 1));
    return n;
  };
  let active: BoutView | null = null;
  let pend: BoutPending | null = null;
  let loaded = false;
  let stopped = false;
  const setPend = (p: BoutPending | null) => {
    pend = p;
    emit('bout');
  };

  async function call<T>(method: string, path: string, body: unknown, parse: z.ZodType<T>): Promise<T | null> {
    try {
      const r = await doFetch(api + path, {
        method,
        credentials: 'include',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const json: unknown = await r.json().catch(() => null);
      if (r.ok) return parse.parse(json);
      const e = apiError.safeParse(json);
      if (r.status !== 401) toast(e.success ? e.data.error.message : 'Something went wrong: try again');
      return null;
    } catch {
      toast('No connection: try again');
      return null;
    }
  }

  const friendOf = (p: BoutView['players'][number]) => ({ h: p.handle, n: p.name ?? p.handle });
  /** the field in words: a solo session, or how many seats */
  const fieldOf = (b: BoutView) => (b.solo ? 'Solo session' : `A field of ${b.seats}`);

  /** the server's bouts into his You: the invites, the bout you are in (his Now row), your results */
  function apply(m: z.infer<typeof mineSchema>) {
    byNum.clear();
    ST.invites = m.invites.map((b): BoutInvite => {
      const host = b.players.find((p) => p.host)!;
      const id = numOf(b.id);
      byNum.set(id, b);
      return {
        id,
        f: friendOf(host),
        with: b.players.filter((p) => !p.host && p.handle !== b.you?.handle && p.state !== 'declined').map(friendOf),
        market: b.market,
        rounds: b.rounds,
        msg: `${fieldOf(b)} · rounds of ${b.roundMin} min${b.stake ? ` · ${b.stake} coins` : ''}`,
        t: b.createdAt,
      };
    });
    ST.bouts = m.past
      .filter((b) => b.state === 'done' && b.you)
      .map(
        (b): BoutRecord =>
          ({
            title: b.title,
            solo: b.solo,
            len: b.roundMin * 60,
            priv: true,
            market: b.market,
            rank: b.you!.place ?? b.players.length,
            n: b.players.filter((p) => p.place != null).length,
            pl: b.you!.pnl ?? 0,
            score: b.you!.edge ?? 0,
            edge: b.you!.edge,
            edgeScored: true,
            rounds: b.rounds,
            belt: b.you!.place === 1 && !b.solo,
            t: b.startAt,
            friends: b.players.filter((p) => p.handle !== b.you!.handle).map(friendOf),
            coins: b.you!.coins ?? 0,
            /* the server's id: sharing it makes our own link (lib/callout/share.ts) */
            sid: b.id,
          }) as unknown as BoutRecord,
      );
    const a = m.active[0] ?? null;
    active = a;
    /* his Now row: your bout's title and where it stands; it is played on EarnDuel's desk, never on his Trade screen
       (no `remote` room, so his private show and bout account stay off) */
    if (!a) {
      if (ST.room) {
        ST.room = null;
        emit('room');
      }
    } else {
      ST.room = {
        pair: (a.market && pairOf(a.market)) || ST.pair,
        friends: a.players
          .filter((p) => !p.host && p.handle !== a.you?.handle && (p.state === 'joined' || p.state === 'invited'))
          .map((p): RoomFriend => ({ f: friendOf(p), st: p.state === 'joined' ? 'joined' : 'sent' })),
        msg: a.msg,
        t0: a.startAt,
        status: a.state === 'lobby' ? 'lobby' : 'live',
        solo: a.solo,
        len: a.roundMin * 60,
        startAt: a.startAt,
        rounds: a.rounds,
        market: a.market,
        open: false,
        host: a.you?.host ? null : friendOf(a.players.find((p) => p.host)!),
        title: a.solo ? 'Your solo session' : a.title,
        sid: a.id,
      } as unknown as Room;
      emit('room');
    }
    emit('bout');
  }

  async function refresh() {
    const m = await call('GET', '/v1/me/bouts', undefined, mineSchema);
    if (stopped || !m) return;
    apply(m);
    if (!loaded) {
      loaded = true;
      emit('room');
    }
  }

  const seam: BoutsSeam = {
    setup: (solo, rematch) => {
      /* bouts and solo sessions are made on a computer for now; a phone trades and practises on Trade */
      if (!WIDE() && !phoneBouts())
        return toast('Start a bout on a computer. On your phone, trade and practise on Trade.');
      go(solo ? '/new?bout=1&field=1' : '/new?bout=1' + (rematch ? `&rematch=${encodeURIComponent(rematch)}` : ''));
    },
    enter() {
      const to = active?.links.console ?? active?.links.pass;
      if (to) go(to);
      else toast('Your bout is not open any more');
    },
    reply(id, accept) {
      const pass = byNum.get(id)?.links.pass;
      if (!pass || pend) return;
      setPend({ k: 'reply', id, accept });
      /* Accept: your pass, where you take your seat, check your camera and wait at the door (EarnDuel's flow) */
      if (accept) {
        go(pass);
        return;
      }
      /* Decline: leave the pass; the host sees the seat free */
      void call('POST', `/v1/invites/${encodeURIComponent(pass.split('/').pop()!)}/leave`, {}, z.unknown())
        .then(async (v) => {
          if (v !== null) toast('Invite declined');
          await refresh();
        })
        .finally(() => setPend(null));
    },
    pending: () => pend,
    loaded: () => loaded,
  };

  SEAMS.bouts = seam;
  /* his demo friends are in his list from the start (core/room.ts): never with a server (a bout's people are invited
     by @handle on EarnDuel's Passes step) */
  FRIENDS.splice(0, FRIENDS.length);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const loop = () => {
    if (stopped) return;
    const quick = (active && active.state === 'lobby') || ST.invites.length > 0;
    timer = setTimeout(() => void refresh().finally(loop), quick ? QUICK_MS : POLL_MS);
  };
  const ready = refresh();
  void ready.finally(loop);
  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (SEAMS.bouts === seam) SEAMS.bouts = null;
    },
  };
}
