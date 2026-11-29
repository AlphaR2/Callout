// Share links (Callout, decided 28 Nov 2026: a shared link opens our own page, not callout.app). His share sheet shares a
// trade of yours, an analyst's call, or a finished bout or session of yours. The link's card is made here from our own
// records, never from what the browser says:
// - a trade: yours only, as it stands when shared (its profit then; a closed one, its result), a new link each time;
// - a call: any call (calls are public); its page reads the call fresh, so it shows how the call stands now;
// - a bout or a session: yours, once it is over, with your place and result; shared again, the same link.
// What a stranger sees of the person is what a public profile shows (social/people.ts: a private profile has no name).
import { randomBytes } from 'node:crypto';
import {
  SHARE_PATH,
  type BoutView,
  type CallView,
  type PaperAccount,
  type ShareCard,
  type ShareKind,
  type ShareView,
} from '@earnduel/contract';
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { shares } from '../../db/schema';
import { fail } from '../../core/errors';
import { publicPeople } from '../social/people';

export interface SharesDeps {
  db: Db;
  clock: () => number;
  /** this server's address: a picture is shown only when it is one of ours */
  base: string;
  /** the person's paper account (open trades, and the latest closed) */
  account: (userId: string) => Promise<PaperAccount>;
  /** a market's price now (null: not priced) */
  price: (sym: string) => number | null;
  /** a call (404 when there is none) */
  call: (id: string) => Promise<CallView>;
  /** the person's bouts (invites, running, past) */
  bouts: (userId: string) => Promise<{ past: BoutView[] }>;
}

const newShareId = () => randomBytes(9).toString('base64url');

export function createShares(d: SharesDeps) {
  const { db, clock } = d;

  async function who(userId: string) {
    const p = (await publicPeople(db, [userId])).get(userId);
    if (!p) fail(403, 'no_handle', 'Choose a handle first');
    return {
      handle: p!.handle,
      name: p!.displayName,
      photo: p!.image && p!.image.startsWith(d.base + '/v1/avatars/') ? p!.image : null,
    };
  }

  /** the card for what is shared, from our records */
  async function cardOf(userId: string, kind: ShareKind, ref: string): Promise<ShareCard> {
    if (kind === 'trade') {
      const a = await d.account(userId);
      const t = [...a.open, ...a.history].find((x) => x.id === ref);
      if (!t) fail(404, 'no_trade', 'Only your own trades can be shared');
      const closed = t!.closedAt != null;
      /* an open trade's profit now: its size times the move from its entry to the live price */
      const px = closed ? (t!.exit ?? t!.entry) : (d.price(t!.sym) ?? t!.entry);
      const pnl = closed ? (t!.pnl ?? 0) : t!.qty * (px - t!.entry) * (t!.side === 'long' ? 1 : -1);
      return {
        kind: 'trade',
        sym: t!.sym,
        side: t!.side,
        lev: t!.lev,
        entry: t!.entry,
        px,
        stop: t!.stop,
        take: t!.take,
        pnl: Math.round(pnl * 100) / 100,
        pct: t!.margin > 0 ? Math.round((pnl / t!.margin) * 10000) / 100 : 0,
        closed,
        openedAt: t!.openedAt,
      };
    }
    if (kind === 'call') {
      const c = await d.call(ref);
      return {
        kind: 'call',
        call: c.id,
        sym: c.sym,
        side: c.side,
        tf: c.tf,
        entry: c.entry,
        tp: c.tp,
        sl: c.sl,
        text: c.text,
        status: c.status,
        result: c.result,
        t0: c.t0,
      };
    }
    const b = (await d.bouts(userId)).past.find((x) => x.id === ref);
    if (!b || !b.you || b.state !== 'done') fail(404, 'no_bout', 'Only your own finished bouts can be shared');
    return {
      kind: 'bout',
      title: b!.title,
      solo: b!.solo,
      rounds: b!.rounds,
      roundMin: b!.roundMin,
      market: b!.market,
      place: b!.you!.place,
      of: b!.players.filter((p) => p.place != null).length || 1,
      pnl: b!.you!.pnl,
      edge: b!.you!.edge,
      at: b!.startAt,
    };
  }

  return {
    /** Make a share link for something of yours (or any call). */
    async make(userId: string, kind: ShareKind, ref: string): Promise<{ id: string; path: string }> {
      if (kind !== 'trade') {
        const [had] = await db
          .select({ id: shares.id })
          .from(shares)
          .where(and(eq(shares.userId, userId), eq(shares.kind, kind), eq(shares.ref, ref)))
          .orderBy(desc(shares.at))
          .limit(1);
        if (had) return { id: had.id, path: SHARE_PATH[kind] + had.id };
      }
      await who(userId);
      const card = await cardOf(userId, kind, ref);
      const id = newShareId();
      await db.insert(shares).values({ id, userId, kind, ref, card, at: clock() });
      return { id, path: SHARE_PATH[kind] + id };
    },

    /** A shared card for its public page. A call is read fresh; its analyst is the one shown. */
    async get(id: string): Promise<ShareView> {
      const [r] = await db.select().from(shares).where(eq(shares.id, id));
      if (!r) fail(404, 'no_share', 'This link does not open anything');
      if (r!.kind === 'call') {
        const c = await d.call(r!.ref).catch(() => null);
        if (!c) fail(404, 'no_share', 'This call is gone');
        return {
          id,
          by: { handle: c!.by.handle, name: c!.by.name, photo: c!.by.photo },
          card: await cardOf(r!.userId, 'call', r!.ref),
          at: r!.at,
        };
      }
      return { id, by: await who(r!.userId), card: r!.card as ShareCard, at: r!.at };
    },
  };
}
export type SharesService = ReturnType<typeof createShares>;
