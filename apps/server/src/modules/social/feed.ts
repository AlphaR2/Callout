// The feed: what the people you follow did lately, from what the server already holds (results, finished callouts, badges,
// new episodes of series you follow), newest first. A private profile contributes nothing, and nothing from someone who
// blocked you or whom you blocked. Kudos are "well played" on a finished result: never on an open position, never your own.
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import type { FeedItem, KudosState } from '@earnduel/contract';
import type { Db } from '../../db/client';
import {
  blocks,
  callouts,
  calloutPlayers,
  follows,
  kudos,
  profiles,
  results,
  seriesEpisodes,
  seriesFollows,
  series,
  rooms,
  userBadges,
  users,
} from '../../db/schema';
import { fail } from '../../core/errors';
import { badgeInfo } from '../scoring/rules';
import type { Notifier } from './notify';

const PAGE = 30;
const WINDOW = 21 * 86_400_000;
const money = (n: number) =>
  (n < 0 ? '−' : '+') +
  '$' +
  Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ordinal = (n: number) => {
  const v = n % 100;
  return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][v] ?? 'th');
};

export interface FeedDeps {
  db: Db;
  clock: () => number;
  notify: Notifier;
}

export function createFeedService(d: FeedDeps) {
  const { db, clock } = d;
  /* kudos are a small cost to the owner (a notification): limited per person per hour */
  const given = new Map<string, number[]>();

  async function publicWho(ids: string[]) {
    if (!ids.length) return new Map<string, { handle: string; displayName: string | null; image: string | null }>();
    const rows = await db
      .select({ id: profiles.userId, handle: profiles.handle, name: profiles.displayName, image: users.image })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(and(inArray(profiles.userId, ids), eq(profiles.privacy, 'public')));
    return new Map(
      rows.filter((r) => r.handle).map((r) => [r.id, { handle: r.handle!, displayName: r.name, image: r.image }]),
    );
  }
  async function kudosFor(rows: Array<{ room: string; owner: string }>, viewer: string) {
    const out = new Map<string, { count: number; gave: boolean }>();
    if (!rows.length) return out;
    const ks = await db
      .select()
      .from(kudos)
      .where(
        and(
          inArray(kudos.roomId, [...new Set(rows.map((r) => r.room))]),
          inArray(kudos.owner, [...new Set(rows.map((r) => r.owner))]),
        ),
      );
    for (const k of ks) {
      const key = k.roomId + ':' + k.owner;
      const cur = out.get(key) ?? { count: 0, gave: false };
      cur.count++;
      if (k.giver === viewer) cur.gave = true;
      out.set(key, cur);
    }
    return out;
  }
  async function stateOf(room: string, owner: string, viewer: string): Promise<KudosState> {
    const m = await kudosFor([{ room, owner }], viewer);
    return m.get(room + ':' + owner) ?? { count: 0, gave: false };
  }
  /** a result a person may give kudos on: finished, with other people, public, not theirs, not between blockers */
  async function target(viewer: string, room: string, handle: string) {
    const [p] = await db
      .select({ id: profiles.userId, privacy: profiles.privacy })
      .from(profiles)
      .where(eq(profiles.handle, handle.toLowerCase()));
    if (!p) fail(404, 'no_profile', 'no one has that handle');
    if (p!.id === viewer) fail(400, 'own_result', 'you cannot give kudos on your own result');
    if (p!.privacy === 'private') fail(403, 'private', 'this profile is private');
    const [r] = await db
      .select({ name: results.roomName, mode: results.mode, voided: results.voidedAt })
      .from(results)
      .where(and(eq(results.roomId, room), eq(results.userId, p!.id)));
    if (!r || r.voided != null || r.mode === 'solo') fail(404, 'no_result', 'that result is not there');
    const [b] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blocker, viewer), eq(blocks.blocked, p!.id)),
          and(eq(blocks.blocker, p!.id), eq(blocks.blocked, viewer)),
        ),
      );
    if (b!.n) fail(403, 'not_allowed', 'you cannot give kudos here');
    return { owner: p!.id, name: r!.name };
  }

  return {
    async feed(viewer: string, before?: number): Promise<{ items: FeedItem[]; next: number | null }> {
      const now = clock();
      const upto = before ?? now + 1;
      const since = now - WINDOW;
      const followed = (
        await db.select({ id: follows.followee }).from(follows).where(eq(follows.follower, viewer))
      ).map((f) => f.id);
      const hidden = new Set(
        (
          await db
            .select({ a: blocks.blocker, b: blocks.blocked })
            .from(blocks)
            .where(or(eq(blocks.blocker, viewer), eq(blocks.blocked, viewer)))
        ).flatMap((x) => [x.a, x.b]),
      );
      const ids = followed.filter((i) => !hidden.has(i));
      const who = await publicWho(ids);
      const items: FeedItem[] = [];
      const open = ids.filter((i) => who.has(i));

      if (open.length) {
        /* results with other people (a callout's result is told by its callout) */
        const rs = await db
          .select()
          .from(results)
          .where(
            and(
              inArray(results.userId, open),
              lt(results.at, upto),
              sql`${results.at} > ${since}`,
              sql`${results.voidedAt} is null`,
              ne(results.mode, 'solo'),
              ne(results.mode, 'callout'),
              sql`${results.players} >= 2`,
            ),
          )
          .orderBy(desc(results.at))
          .limit(PAGE);
        const ks = await kudosFor(
          rs.map((r) => ({ room: r.roomId, owner: r.userId })),
          viewer,
        );
        for (const r of rs) {
          const w = who.get(r.userId)!;
          const k = ks.get(r.roomId + ':' + r.userId) ?? { count: 0, gave: false };
          items.push({
            id: `result:${r.roomId}:${w.handle}`,
            kind: 'result',
            at: r.at,
            who: w,
            title: r.dq
              ? `was disqualified in ${r.roomName}`
              : r.finish === 1
                ? `won ${r.roomName}`
                : `finished ${ordinal(r.finish)} of ${r.players} in ${r.roomName}`,
            body: `${money(r.net)} · ${r.mode === 'match' ? 'a match' : 'a show'}`,
            href: `/w/${r.roomId}`,
            kudos: {
              room: r.roomId as never,
              handle: w.handle,
              count: k.count,
              gave: k.gave,
              can: r.userId !== viewer && !r.dq,
            },
          });
        }
        /* finished callouts, once each, told for the first person you follow in it */
        const cs = await db
          .select({ c: callouts, who: calloutPlayers.userId })
          .from(calloutPlayers)
          .innerJoin(callouts, eq(callouts.id, calloutPlayers.calloutId))
          .where(
            and(
              inArray(calloutPlayers.userId, open),
              eq(callouts.state, 'done'),
              lt(callouts.endedAt, upto),
              sql`${callouts.endedAt} > ${since}`,
            ),
          )
          .orderBy(desc(callouts.endedAt))
          .limit(PAGE);
        const seen = new Set<string>();
        for (const { c, who: u } of cs) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          const ps = await db.select().from(calloutPlayers).where(eq(calloutPlayers.calloutId, c.id));
          const all = await publicWho(ps.map((p) => p.userId));
          const handles = await db
            .select({ id: profiles.userId, handle: profiles.handle })
            .from(profiles)
            .where(
              inArray(
                profiles.userId,
                ps.map((p) => p.userId),
              ),
            );
          const h = new Map(handles.map((x) => [x.id, x.handle!]));
          const win = c.winner ? h.get(c.winner) : null;
          const others = ps
            .filter((p) => p.userId !== c.winner && p.state === 'played')
            .map((p) => '@' + h.get(p.userId));
          items.push({
            id: `callout:${c.id}`,
            kind: 'callout',
            at: c.endedAt ?? c.updatedAt,
            who: all.get(u) ?? who.get(u)!,
            title: win ? `@${win} won a callout` : 'played a callout',
            body: win && others.length ? `beat ${others.join(', ')} · ${c.roundMin} minutes` : `${c.roundMin} minutes`,
            href: `/x/${c.id}`,
            kudos: null,
          });
        }
        /* badges */
        const bs = await db
          .select()
          .from(userBadges)
          .where(
            and(
              inArray(userBadges.userId, open),
              lt(userBadges.at, upto),
              sql`${userBadges.at} > ${since}`,
              ne(userBadges.badge, 'first_contest'),
            ),
          )
          .orderBy(desc(userBadges.at))
          .limit(PAGE);
        for (const b of bs) {
          const w = who.get(b.userId)!;
          items.push({
            id: `badge:${b.userId}:${b.badge}`,
            kind: 'badge',
            at: b.at,
            who: w,
            title: `earned “${badgeInfo(b.badge).label}”`,
            body: badgeInfo(b.badge).blurb,
            href: `/u/${w.handle}`,
            kudos: null,
          });
        }
      }

      /* new episodes of series you follow */
      const eps = await db
        .select({
          at: seriesEpisodes.at,
          room: seriesEpisodes.roomId,
          name: rooms.id,
          sname: series.name,
          slug: series.slug,
          owner: series.owner,
          doc: rooms.doc,
        })
        .from(seriesFollows)
        .innerJoin(series, eq(series.id, seriesFollows.seriesId))
        .innerJoin(seriesEpisodes, eq(seriesEpisodes.seriesId, series.id))
        .innerJoin(rooms, eq(rooms.id, seriesEpisodes.roomId))
        .where(and(eq(seriesFollows.userId, viewer), lt(seriesEpisodes.at, upto), sql`${seriesEpisodes.at} > ${since}`))
        .orderBy(desc(seriesEpisodes.at))
        .limit(PAGE);
      const owners = await publicWho([...new Set(eps.map((e) => e.owner))]);
      for (const e of eps) {
        const w = owners.get(e.owner);
        if (!w) continue;
        items.push({
          id: `episode:${e.room}`,
          kind: 'episode',
          at: e.at,
          who: w,
          title: `New episode of ${e.sname}`,
          body: e.doc.name,
          href: `/s/${e.slug}`,
          kudos: null,
        });
      }

      items.sort((a, b) => b.at - a.at);
      const page = items.slice(0, PAGE);
      return { items: page, next: items.length > PAGE ? page.at(-1)!.at : null };
    },

    async give(viewer: string, room: string, handle: string): Promise<KudosState> {
      const t = await target(viewer, room, handle);
      const hour = (given.get(viewer) ?? []).filter((x) => x > clock() - 3600_000);
      if (hour.length >= 60) fail(429, 'slow_down', 'too many kudos this hour; try again later');
      const [row] = await db
        .insert(kudos)
        .values({ roomId: room, owner: t.owner, giver: viewer, at: clock() })
        .onConflictDoNothing()
        .returning({ g: kudos.giver });
      if (row) {
        hour.push(clock());
        given.set(viewer, hour);
        const st = await stateOf(room, t.owner, viewer);
        /* the owner hears about the first few, not every one */
        if (st.count <= 5) {
          const [g] = await db.select({ handle: profiles.handle }).from(profiles).where(eq(profiles.userId, viewer));
          await d.notify.tell([t.owner], {
            kind: 'kudos.new',
            title: `@${g?.handle ?? 'someone'} said well played`,
            body: t.name,
            href: `/w/${room}`,
          });
        }
      }
      return stateOf(room, t.owner, viewer);
    },
    async remove(viewer: string, room: string, handle: string): Promise<KudosState> {
      const [p] = await db
        .select({ id: profiles.userId })
        .from(profiles)
        .where(eq(profiles.handle, handle.toLowerCase()));
      if (!p) fail(404, 'no_profile', 'no one has that handle');
      await db.delete(kudos).where(and(eq(kudos.roomId, room), eq(kudos.owner, p!.id), eq(kudos.giver, viewer)));
      return stateOf(room, p!.id, viewer);
    },
  };
}
export type FeedService = ReturnType<typeof createFeedService>;
