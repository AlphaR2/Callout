// Test data for the people and scoring tests: users and finished rooms written straight into the database (a real
// show takes minutes to play; what these tests ask is what the server does with its result).
import type { Room } from '@earnduel/contract';
import { SEASON_EPOCH } from '../src/modules/scoring/rules';
import { profiles, rooms, users } from '../src/db/schema';
import { expect } from 'vitest';
import { mailService } from '../src/modules/mail/resend';
import { APP, makeApp, type Res } from './helpers';

export type A = Awaited<ReturnType<typeof makeApp>>;
export const T0 = SEASON_EPOCH + 3 * 24 * 3600_000; // a Thursday of season 1
/**
 * The server's clock for tests that read "this season" (the season board, a person's season points, the share card's
 * season tile). The seeded rooms are dated in Season 1; on the real clock "this season" moves on once Season 1 ends and
 * the rooms fall out of it. This clock starts a week after T0, still inside Season 1, and runs at real speed.
 */
export function season1Clock() {
  const from = Date.now();
  return () => T0 + 7 * 24 * 3600_000 + (Date.now() - from);
}
export const uid = (n: number) => `ed_${String(n).padStart(24, '0')}`;
export const rid = (n: number) => `rm_${String(n).padStart(12, '0')}`;

export async function seedUser(a: A, n: number, o: { privacy?: 'public' | 'private'; handle?: string | null } = {}) {
  const db = a.database.db;
  const id = uid(n);
  await db.insert(users).values({ id, name: `User ${n}`, email: `u${n}@example.com`, emailVerified: true });
  await db.insert(profiles).values({
    userId: id,
    handle: o.handle === undefined ? `trader${n}` : o.handle,
    displayName: `Trader ${n}`,
    privacy: o.privacy ?? 'public',
    adultAt: 1,
    termsAt: 1,
    createdAt: 1,
    updatedAt: 1,
  });
  return id;
}

/** an ended room. `order`: the seats from first to last in the final round, as [seat code, net]; `who`: seat → user id */
export async function seedRoom(
  a: A,
  n: number,
  order: Array<[string, number] | [string, number, number]>,
  who: Record<string, string | { sim: true }>,
  o: { endedAt?: number; state?: Room['state'] } = {},
) {
  const endedAt = o.endedAt ?? T0 + n * 3600_000;
  const room = {
    id: rid(n),
    name: `Night ${n}`,
    play: 'paper',
    size: 4,
    drum: { roundMin: 5, breakMin: 0, preshowMin: 0 },
    timing: { mode: 'now' },
    host: uid(900),
    state: o.state ?? 'ended',
    createdAt: endedAt - 3600_000,
    endedAt,
    seats: order.map(([code]) => {
      const w = who[code];
      return {
        code,
        name: code,
        role: 'player',
        state: 'out',
        ...(typeof w === 'string' ? { person: w } : w ? { sim: true } : {}),
      };
    }),
    passes: [],
    heats: [
      {
        id: 'ht_final',
        stage: 'final',
        name: 'Final',
        seats: order.map(([c]) => c),
        state: 'done',
        rounds: [
          {
            n: 1,
            name: 'Round 1',
            min: 5,
            state: 'done',
            from: endedAt - 600_000,
            to: endedAt,
            result: order.map(([seat, net, edge], i) => ({
              seat,
              rank: i + 1,
              net,
              /* a third value is the round's Edge (Paper contests are placed on it) */
              ...(edge !== undefined ? { edge, edgeOk: true } : {}),
            })),
          },
        ],
      },
    ],
  } as unknown as Room;
  await a.database.db
    .insert(rooms)
    .values({ id: room.id, doc: room, ver: 1, state: room.state, createdAt: room.createdAt, updatedAt: endedAt });
  return room.id;
}

/* ---- signed-in people, through the real sign-in (an emailed code read from the outbox) ---- */
const ORIGIN = { origin: APP };
/** an app whose emails land in an outbox the test reads */
export async function withMail(env: Record<string, string> = {}, o: Partial<Parameters<typeof makeApp>[0]> = {}) {
  const mail = mailService({ ED_MAIL_OUTBOX: true });
  const a = await makeApp({ env, mail, ...o });
  return { ...a, mail };
}
export const cookieOf = (r: Res) =>
  ([] as string[])
    .concat((r.headers['set-cookie'] as string | string[] | undefined) ?? [])
    .map((c) => c.split(';')[0]!)
    .filter((c) => !/=$/.test(c))
    .join('; ');

/** sign in by email code and choose a handle: the person's headers (their session) and their id */
export async function person(a: A & { mail: ReturnType<typeof mailService> }, email: string, handle: string) {
  await a.call('POST', '/v1/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }, null, ORIGIN);
  const otp = /\b(\d{6})\b/.exec(a.mail.outbox.filter((m) => m.to === email).at(-1)!.subject)![1]!;
  const r = await a.call('POST', '/v1/auth/sign-in/email-otp', { email, otp }, null, ORIGIN);
  const h = { ...ORIGIN, cookie: cookieOf(r) };
  const done = await a.call('PATCH', '/v1/me/profile', { handle, adult: true, terms: true }, null, h);
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  return { h, id: done.body.user.id as string, handle };
}
