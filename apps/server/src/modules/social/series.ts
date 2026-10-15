// A creator's series: a recurring show with a page, followers, and episodes (rooms the creator hosts). Announcing an
// episode tells the series' followers. Nothing about an episode is invented: its name, time and state are the room's, and
// the champion is the scoring engine's first place.
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { SeriesRow, SeriesView } from '@earnduel/contract';
import { SERIES } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { profiles, results, rooms, series, seriesEpisodes, seriesFollows, users } from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail } from '../../core/errors';
import type { Notifier } from './notify';

export interface SeriesDeps {
  db: Db;
  clock: () => number;
  notify: Notifier;
}
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export function createSeriesService(d: SeriesDeps) {
  const { db, clock } = d;
  async function bySlug(slug: string) {
    const [s] = await db.select().from(series).where(eq(series.slug, slug.toLowerCase()));
    if (!s) fail(404, 'no_series', 'no such series');
    return s!;
  }
  async function rows(list: Array<typeof series.$inferSelect>): Promise<SeriesRow[]> {
    if (!list.length) return [];
    const ids = list.map((s) => s.id);
    const [f, e, o] = await Promise.all([
      db
        .select({ id: seriesFollows.seriesId, n: sql<number>`count(*)::int` })
        .from(seriesFollows)
        .where(inArray(seriesFollows.seriesId, ids))
        .groupBy(seriesFollows.seriesId),
      db
        .select({ id: seriesEpisodes.seriesId, n: sql<number>`count(*)::int` })
        .from(seriesEpisodes)
        .where(inArray(seriesEpisodes.seriesId, ids))
        .groupBy(seriesEpisodes.seriesId),
      db
        .select({ id: profiles.userId, handle: profiles.handle })
        .from(profiles)
        .where(
          inArray(
            profiles.userId,
            list.map((s) => s.owner),
          ),
        ),
    ]);
    const F = new Map(f.map((x) => [x.id, x.n])),
      E = new Map(e.map((x) => [x.id, x.n])),
      O = new Map(o.map((x) => [x.id, x.handle ?? 'unknown']));
    return list.map((s) => ({
      slug: s.slug,
      name: s.name,
      owner: O.get(s.owner) ?? 'unknown',
      followers: F.get(s.id) ?? 0,
      episodes: E.get(s.id) ?? 0,
    }));
  }

  async function view(s: typeof series.$inferSelect, viewer?: string): Promise<SeriesView> {
    const [base] = await rows([s]);
    const [owner] = await db
      .select({ handle: profiles.handle, name: profiles.displayName, privacy: profiles.privacy, image: users.image })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(eq(profiles.userId, s.owner));
    const eps = await db
      .select({ e: seriesEpisodes, doc: rooms.doc, state: rooms.state })
      .from(seriesEpisodes)
      .innerJoin(rooms, eq(rooms.id, seriesEpisodes.roomId))
      .where(eq(seriesEpisodes.seriesId, s.id))
      .orderBy(desc(seriesEpisodes.at))
      .limit(30);
    const champs = eps.length
      ? await db
          .select({ room: results.roomId, handle: profiles.handle })
          .from(results)
          .innerJoin(profiles, eq(profiles.userId, results.userId))
          .where(
            and(
              inArray(
                results.roomId,
                eps.map((x) => x.e.roomId),
              ),
              eq(results.finish, 1),
              sql`${results.voidedAt} is null`,
              eq(profiles.privacy, 'public'),
            ),
          )
      : [];
    const C = new Map(champs.map((c) => [c.room, c.handle]));
    const follows = viewer
      ? (
          await db
            .select()
            .from(seriesFollows)
            .where(and(eq(seriesFollows.seriesId, s.id), eq(seriesFollows.userId, viewer)))
        ).length > 0
      : false;
    return {
      ...base!,
      description: s.description,
      ownerPerson: {
        handle: owner?.handle ?? 'unknown',
        displayName: owner?.privacy === 'public' ? (owner.name ?? null) : null,
        image: owner?.image ?? null,
      },
      createdAt: s.createdAt,
      episodeList: eps.map((x) => ({
        room: x.e.roomId as never,
        name: x.doc.name,
        at: x.doc.timing.mode === 'at' && x.doc.timing.at ? x.doc.timing.at : x.doc.createdAt,
        state: x.state as SeriesView['episodeList'][number]['state'],
        watch: `/w/${x.e.roomId}`,
        players: x.doc.seats.filter((st) => st.state !== 'empty').length,
        champion: C.get(x.e.roomId) ?? null,
      })),
      viewer: { signedIn: !!viewer, owner: viewer === s.owner, follows },
    };
  }

  return {
    view,
    bySlug,
    async create(me: string, o: { name: string; description?: string | undefined }): Promise<SeriesView> {
      const [owned] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(series)
        .where(eq(series.owner, me));
      if (owned!.n >= SERIES.maxOwned) fail(429, 'too_many', `you can run ${SERIES.maxOwned} series`);
      const name = o.name.replace(/\s+/g, ' ').trim();
      if (!/^[^<>\u0000-\u001f]{3,48}$/.test(name))
        fail(400, 'bad_name', 'a name of 3 to 48 characters with no markup');
      const desc = (o.description ?? '').replace(/\s+/g, ' ').trim();
      if (/[<>\u0000-\u001f]/.test(desc)) fail(400, 'bad_description', 'no markup in the description');
      const base = slugify(name);
      if (base.length < 2) fail(400, 'bad_name', 'use some letters or digits in the name');
      let slug = base;
      for (let i = 2; (await db.select({ id: series.id }).from(series).where(eq(series.slug, slug))).length; i++)
        slug = `${base.slice(0, 36)}-${i}`;
      await db
        .insert(series)
        .values({ id: newId('sr', 10), slug, owner: me, name, description: desc, createdAt: clock() });
      return view(await bySlug(slug), me);
    },
    async follow(me: string, slug: string): Promise<SeriesView> {
      const s = await bySlug(slug);
      await db.insert(seriesFollows).values({ seriesId: s.id, userId: me, at: clock() }).onConflictDoNothing();
      return view(s, me);
    },
    async unfollow(me: string, slug: string): Promise<SeriesView> {
      const s = await bySlug(slug);
      await db.delete(seriesFollows).where(and(eq(seriesFollows.seriesId, s.id), eq(seriesFollows.userId, me)));
      return view(s, me);
    },
    async mine(me: string): Promise<{ owned: SeriesRow[]; following: SeriesRow[] }> {
      const owned = await db.select().from(series).where(eq(series.owner, me)).orderBy(desc(series.createdAt));
      const fol = await db
        .select({ s: series })
        .from(seriesFollows)
        .innerJoin(series, eq(series.id, seriesFollows.seriesId))
        .where(eq(seriesFollows.userId, me))
        .orderBy(desc(seriesFollows.at));
      return { owned: await rows(owned), following: await rows(fol.map((x) => x.s)) };
    },
    /** The creator attaches a room they host (before it ends) as an episode; followers are told. */
    async addEpisode(me: string, slug: string, roomId: string): Promise<SeriesView> {
      const s = await bySlug(slug);
      if (s.owner !== me) fail(403, 'not_yours', 'only the creator can add episodes');
      const [r] = await db.select({ doc: rooms.doc, state: rooms.state }).from(rooms).where(eq(rooms.id, roomId));
      if (!r) fail(404, 'no_room', 'no such room');
      if (r!.doc.host !== me) fail(403, 'not_host', 'you can only add a room you host');
      if (['ended', 'closed'].includes(r!.state)) fail(409, 'over', 'that room is over');
      const [done] = await db
        .insert(seriesEpisodes)
        .values({ roomId, seriesId: s.id, at: clock() })
        .onConflictDoNothing()
        .returning({ r: seriesEpisodes.roomId });
      if (done) {
        const fans = (
          await db.select({ u: seriesFollows.userId }).from(seriesFollows).where(eq(seriesFollows.seriesId, s.id))
        )
          .map((x) => x.u)
          .filter((u) => u !== me);
        const when =
          r!.doc.timing.mode === 'at' && r!.doc.timing.at
            ? new Date(r!.doc.timing.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
            : 'starting soon';
        await d.notify.tell(fans.slice(0, 1000), {
          kind: 'series.episode',
          title: `New episode of ${s.name}`,
          body: `${r!.doc.name} · ${when}`,
          href: `/s/${s.slug}`,
        });
      }
      return view(s, me);
    },
  };
}
export type SeriesService = ReturnType<typeof createSeriesService>;
