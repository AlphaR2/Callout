// One profile for everyone in Callout (decided 27 Nov 2026): what shows under EarnDuel's own profile header
// (users/ and social/ keep the header, follow and block). From what the server already keeps: the Rating and season
// place (points), bout results (bouts), closed paper trades (desk), and the person's activity: calls posted and settled,
// trades closed, bouts played, badges earned.
//
// Privacy, EarnDuel's: a private profile shows only its header to anyone but its owner; a block either way shows
// nothing. A person's open positions are never shown (docs/RULES.md rule 2, third exception: closed trades only).
import { PROFILE_LISTS, type CalloutProfile } from '@earnduel/contract';
import { and, desc, eq, inArray, isNotNull, or } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { blocks, boutPlayers, bouts, calls, follows, paperTrades, profiles, userBadges } from '../../db/schema';
import { fail } from '../../core/errors';
import type { Points } from '../points/service';

export interface ProfileDeps {
  db: Db;
  points: Points;
}

/** a badge's name as a person reads it */
const BADGE_NAME: Record<string, string> = {
  analyst: 'the Analyst badge',
  verified: 'the Verified badge',
  verified_creator: 'the Verified creator badge',
  partner: 'the Partner badge',
};

const pctOf = (pnl: number | null, margin: number) => (pnl != null && margin > 0 ? (pnl / margin) * 100 : 0);
const round1 = (x: number) => Math.round(x * 10) / 10;
const ord = (n: number) =>
  n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function createProfile(d: ProfileDeps) {
  const { db } = d;

  async function calloutProfile(handle: string, viewer: string | null): Promise<CalloutProfile> {
    const [p] = await db
      .select({ userId: profiles.userId, handle: profiles.handle, privacy: profiles.privacy })
      .from(profiles)
      .where(eq(profiles.handle, handle.toLowerCase()));
    if (!p?.handle) fail(404, 'no_profile', 'No such person');
    const uid = p!.userId;
    const self = viewer === uid;
    const empty: CalloutProfile = {
      handle: p!.handle!,
      hidden: true,
      analyst: false,
      followsYou: false,
      rating: null,
      season: null,
      bouts: null,
      trades: [],
      activity: [],
    };
    if (viewer && !self) {
      const [b] = await db
        .select({ a: blocks.blocker })
        .from(blocks)
        .where(
          or(
            and(eq(blocks.blocker, viewer), eq(blocks.blocked, uid)),
            and(eq(blocks.blocker, uid), eq(blocks.blocked, viewer)),
          ),
        );
      if (b) fail(404, 'no_profile', 'No such person');
    }
    const followsYou =
      viewer && !self
        ? !!(
            await db
              .select({ f: follows.follower })
              .from(follows)
              .where(and(eq(follows.follower, uid), eq(follows.followee, viewer)))
          )[0]
        : false;
    if (p!.privacy === 'private' && !self) return { ...empty, followsYou };

    const badges = await db
      .select({ badge: userBadges.badge, at: userBadges.at })
      .from(userBadges)
      .where(eq(userBadges.userId, uid));
    const analyst = badges.some((b) => b.badge === 'analyst');

    /* Rating and the season: the boards' own numbers, this person's row */
    const rating = await d.points.ratingOf(uid);
    const board = await d.points.boards('season', 1, 0, uid);
    const season = { points: board.you?.points ?? 0, rank: board.you?.rank ?? null };

    /* bouts: the settled ones they sat in (seated, not invited or declined), newest first */
    const played = await db
      .select({
        title: bouts.title,
        solo: bouts.solo,
        place: boutPlayers.place,
        edge: boutPlayers.edge,
        at: bouts.settledAt,
        id: bouts.id,
      })
      .from(boutPlayers)
      .innerJoin(bouts, eq(bouts.id, boutPlayers.boutId))
      .where(and(eq(boutPlayers.userId, uid), eq(bouts.state, 'done'), isNotNull(bouts.settledAt)))
      .orderBy(desc(bouts.settledAt));
    const seatsOf = new Map<string, number>();
    if (played.length) {
      const all = await db
        .select({ b: boutPlayers.boutId, s: boutPlayers.seat })
        .from(boutPlayers)
        .where(
          inArray(
            boutPlayers.boutId,
            played.map((x) => x.id),
          ),
        );
      for (const r of all) if (r.s) seatsOf.set(r.b, (seatsOf.get(r.b) ?? 0) + 1);
    }
    const recent = played.slice(0, PROFILE_LISTS.bouts).map((x) => ({
      title: x.title,
      solo: x.solo,
      place: x.place,
      of: Math.max(1, seatsOf.get(x.id) ?? 1),
      edge: x.edge,
      at: x.at as number,
    }));

    /* closed paper trades only (never an open one) */
    const closed = await db
      .select()
      .from(paperTrades)
      .where(and(eq(paperTrades.userId, uid), isNotNull(paperTrades.closedAt)))
      .orderBy(desc(paperTrades.closedAt))
      .limit(PROFILE_LISTS.activity);
    const trades = closed
      .filter((t) => t.exit != null)
      .slice(0, PROFILE_LISTS.trades)
      .map((t) => ({
        sym: t.sym,
        side: t.side === 'short' ? ('short' as const) : ('long' as const),
        lev: t.lev,
        entry: t.entry,
        exit: t.exit as number,
        pct: round1(pctOf(t.pnl, t.margin)),
        why: t.why,
        closedAt: t.closedAt as number,
      }));

    /* their calls: posted, and settled */
    const theirCalls = analyst
      ? await db
          .select({
            sym: calls.sym,
            side: calls.side,
            status: calls.status,
            result: calls.result,
            edge: calls.edge,
            t0: calls.t0,
            closedAt: calls.closedAt,
          })
          .from(calls)
          .where(eq(calls.userId, uid))
          .orderBy(desc(calls.t0))
          .limit(PROFILE_LISTS.activity)
      : [];

    const SETTLED: Record<string, string> = {
      target: 'target hit',
      stopped: 'stopped',
      expired: 'expired',
      closed: 'closed early',
    };
    const activity: CalloutProfile['activity'] = [
      ...theirCalls.map((c) => ({
        kind: 'call' as const,
        at: c.t0,
        text: `Posted a call · ${c.sym} ${c.side}`,
        result: null,
      })),
      ...theirCalls
        .filter((c) => c.status !== 'open' && c.closedAt != null)
        .map((c) => ({
          kind: 'callSettled' as const,
          at: c.closedAt as number,
          text: `Call settled · ${c.sym} ${c.side} · ${SETTLED[c.status] ?? c.status}`,
          result: c.result,
        })),
      ...trades.map((t) => ({
        kind: 'trade' as const,
        at: t.closedAt,
        text: `Closed a trade · ${t.sym} ${t.side}`,
        result: t.pct,
      })),
      ...recent.map((b) => ({
        kind: 'bout' as const,
        at: b.at,
        text: b.solo
          ? `Played a solo session · ${b.title}`
          : `Played a bout · ${b.place ? `${ord(b.place)} of ${b.of}` : b.title}`,
        result: b.edge,
      })),
      ...badges
        .filter((b) => BADGE_NAME[b.badge])
        .map((b) => ({ kind: 'badge' as const, at: b.at, text: `Earned ${BADGE_NAME[b.badge]}`, result: null })),
    ]
      .sort((a, b) => b.at - a.at)
      .slice(0, PROFILE_LISTS.activity);

    return {
      handle: p!.handle!,
      hidden: false,
      analyst,
      followsYou,
      rating,
      season,
      bouts: { played: played.length, belts: played.filter((x) => x.place === 1 && !x.solo).length, recent },
      trades,
      activity,
    };
  }

  return { calloutProfile };
}
export type Profile = ReturnType<typeof createProfile>;
