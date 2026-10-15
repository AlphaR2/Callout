// Lessons: the list, one lesson to read, and answering its question. A right answer finishes the lesson for that person; all
// of them earn the Graduate badge (a system badge, kept when the scores are rebuilt). The answer key never leaves the server.
import { eq } from 'drizzle-orm';
import type { Lesson, LessonSummary } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { lessonProgress, profiles, userBadges } from '../../db/schema';
import { fail } from '../../core/errors';
import { badgeInfo } from '../scoring/rules';
import type { Notifier } from '../social/notify';
import { LESSONS, byId } from './lessons';

export interface LearnDeps {
  db: Db;
  clock: () => number;
  notify: Notifier;
}

export function createLearnService(d: LearnDeps) {
  const { db, clock } = d;
  const done = async (userId?: string) =>
    new Set(
      userId
        ? (
            await db.select({ l: lessonProgress.lesson }).from(lessonProgress).where(eq(lessonProgress.userId, userId))
          ).map((x) => x.l)
        : [],
    );
  const summary = (l: (typeof LESSONS)[number], got: Set<string>): LessonSummary => ({
    id: l.id,
    title: l.title,
    minutes: l.minutes,
    summary: l.summary,
    done: got.has(l.id),
  });
  return {
    async list(userId?: string) {
      const got = await done(userId);
      return {
        lessons: LESSONS.map((l) => summary(l, got)),
        done: LESSONS.filter((l) => got.has(l.id)).length,
        total: LESSONS.length,
        graduate: LESSONS.every((l) => got.has(l.id)),
      };
    },
    async one(id: string, userId?: string): Promise<Lesson> {
      const l = byId(id);
      if (!l) fail(404, 'no_lesson', 'no such lesson');
      return {
        ...summary(l!, await done(userId)),
        body: l!.body,
        quiz: { question: l!.quiz.question, options: l!.quiz.options },
      };
    },
    async answer(userId: string, id: string, choice: number) {
      const l = byId(id);
      if (!l) fail(404, 'no_lesson', 'no such lesson');
      if (choice >= l!.quiz.options.length) fail(400, 'bad_choice', 'pick one of the answers');
      const correct = choice === l!.quiz.answer;
      let graduate = false;
      if (correct) {
        await db.insert(lessonProgress).values({ userId, lesson: id, at: clock() }).onConflictDoNothing();
        const got = await done(userId);
        graduate = LESSONS.every((x) => got.has(x.id));
        if (graduate) {
          const [made] = await db
            .insert(userBadges)
            .values({ userId, badge: 'graduate', source: 'system', roomId: null, at: clock() })
            .onConflictDoNothing()
            .returning({ b: userBadges.badge });
          if (made) {
            const [p] = await db.select({ handle: profiles.handle }).from(profiles).where(eq(profiles.userId, userId));
            await d.notify.tell([userId], {
              kind: 'badge.new',
              title: `You earned “${badgeInfo('graduate').label}”`,
              body: badgeInfo('graduate').blurb,
              href: `/u/${p?.handle ?? ''}`,
            });
          }
        }
      }
      return { correct, explanation: l!.quiz.explanation, done: correct || (await done(userId)).has(id), graduate };
    },
  };
}
export type LearnService = ReturnType<typeof createLearnService>;
