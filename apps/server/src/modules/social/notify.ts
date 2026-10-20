// Notifications: said in the app (a row the person reads at /notifications) and, when they have asked for email about their
// activity, by email too. Each is written once, when the thing happens, with the words and the page it leads to.
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Notification } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { notifications, profiles, users } from '../../db/schema';
import { notifyEmail } from '../mail/notify-email';
import type { Email, SendResult } from '../mail/resend';

interface Log {
  error(obj: object, msg?: string): void;
}
export interface NotifyDeps {
  db: Db;
  clock: () => number;
  mail: { send(m: Email): Promise<SendResult> };
  appOrigin: string;
  log: Log;
}
export interface Say {
  kind: string;
  title: string;
  body?: string;
  /** a path on this site */
  href: string;
}

export function createNotifier(d: NotifyDeps) {
  const { db, clock } = d;
  return {
    /** Tell people. `email`: also by email, to those whose settings say so (their own events, never a broadcast). */
    async tell(userIds: string[], say: Say, o: { email?: boolean } = {}): Promise<void> {
      const ids = [...new Set(userIds)];
      if (!ids.length) return;
      const now = clock();
      const rows = await db
        .insert(notifications)
        .values(
          ids.map((userId) => ({
            userId,
            kind: say.kind,
            title: say.title,
            body: say.body ?? '',
            href: say.href,
            at: now,
          })),
        )
        .returning({ id: notifications.id, userId: notifications.userId });
      if (!o.email) return;
      const to = await db
        .select({ id: users.id, email: users.email, verified: users.emailVerified, notify: profiles.notify })
        .from(users)
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(inArray(users.id, ids));
      for (const u of to) {
        if (!u.verified || (u.notify as { activity?: boolean }).activity === false) continue;
        const row = rows.find((r) => r.userId === u.id);
        const mail = notifyEmail({
          title: say.title,
          body: say.body ?? '',
          link: d.appOrigin + say.href,
          settings: d.appOrigin + '/me/settings',
        });
        /* a failed email is only logged: the notification is already in the app */
        void d.mail
          .send({ to: u.email, ...mail, idempotencyKey: `n-${row?.id ?? say.kind}-${u.id}` })
          .catch((e) => d.log.error({ err: e, user: u.id }, 'notification email'));
      }
    },

    async list(userId: string, limit = 50): Promise<{ items: Notification[]; unread: number }> {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.at), desc(notifications.id))
        .limit(limit);
      return { items: rows.map(toView), unread: await this.unread(userId) };
    },
    async unread(userId: string): Promise<number> {
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return r!.n;
    },
    /** delete one of this person's notifications; false when it is not theirs */
    async remove(userId: string, id: number): Promise<boolean> {
      const gone = await db
        .delete(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.id, id)))
        .returning({ id: notifications.id });
      return gone.length > 0;
    },
    /** delete every notification this person has */
    async clear(userId: string): Promise<void> {
      await db.delete(notifications).where(eq(notifications.userId, userId));
    },
    async markRead(userId: string, ids?: number[]): Promise<number> {
      await db
        .update(notifications)
        .set({ readAt: clock() })
        .where(
          and(
            eq(notifications.userId, userId),
            isNull(notifications.readAt),
            ids?.length ? inArray(notifications.id, ids) : undefined,
          ),
        );
      return this.unread(userId);
    },
  };
}
export type Notifier = ReturnType<typeof createNotifier>;

const toView = (r: typeof notifications.$inferSelect): Notification => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  body: r.body,
  href: r.href,
  at: r.at,
  read: r.readAt != null,
});
