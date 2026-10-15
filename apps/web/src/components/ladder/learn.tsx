'use client';
// /learn: short lessons, each ending with one question. /learn/<id>: a lesson. Open to read for anyone; answering needs an
// account (the right answer finishes the lesson for you, all of them earn the Graduate badge). The answer key never reaches
// the page: the server says whether a choice was right, and why.
import { BookOpen, Check, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AccountChip } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { api, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAppDispatch } from '@/store';
import { rest, useLessonQuery, useLessonsQuery, useMeQuery } from '@/store/api';

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <Mark size={28} />
          <span className="font-display text-[16px] font-bold tracking-tight">EarnDuel</span>
        </Link>
        <AccountChip />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-4 pb-16 sm:px-8">
        {children}
      </main>
    </div>
  );
}

export function Lessons() {
  const q = useLessonsQuery();
  return (
    <Frame>
      <div className="flex flex-col gap-3">
        <Eyebrow>Learn</Eyebrow>
        <h1 className="font-display text-[clamp(30px,6vw,44px)] leading-[1.05] font-bold tracking-[-0.02em]">
          Short lessons
        </h1>
        <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">
          How a contest ranks you, and the habits that help: stops, the drawdown lock, leverage, sizing. Two to three
          minutes each, one question at the end.
        </p>
      </div>
      {q.isLoading ? (
        <Skeleton className="h-48 rounded-card" />
      ) : !q.data ? (
        <Notice tone="error">The lessons did not load.</Notice>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[14px] text-ink-300">
            <GraduationCap className="size-4 text-signal" aria-hidden /> {q.data.done} of {q.data.total} finished
            {q.data.graduate && <Pill tone="long">Graduate</Pill>}
          </p>
          <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
            {q.data.lessons.map((l) => (
              <li key={l.id} className="border-b border-ink-800 last:border-b-0">
                <Link href={`/learn/${l.id}`} className="flex items-center gap-3 px-4 py-4 hover:bg-ink-800/60 sm:px-5">
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-xl border',
                      l.done ? 'border-long/50 text-long' : 'border-ink-700 text-ink-300',
                    )}
                    aria-hidden
                  >
                    {l.done ? <Check className="size-4" /> : <BookOpen className="size-4" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{l.title}</span>
                    <span className="text-[13px] text-ink-500">{l.summary}</span>
                  </span>
                  <span className="text-[13px] text-ink-500">{l.minutes} min</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Frame>
  );
}

export function LessonPage({ id }: { id: string }) {
  const q = useLessonQuery(id);
  const me = useMeQuery();
  const dispatch = useAppDispatch();
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<{ correct: boolean; explanation: string; graduate: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const l = q.data;
  return (
    <Frame>
      {q.isLoading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : !l ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-ink-700 p-6">
          <h1 className="font-display text-[28px] font-bold tracking-tight">No such lesson</h1>
          <Button asChild size="sm">
            <Link href="/learn">All lessons</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <Eyebrow tone="muted">
              <Link href="/learn" className="hover:underline">
                Lessons
              </Link>{' '}
              · {l.minutes} min {l.done && '· finished'}
            </Eyebrow>
            <h1 className="font-display text-[clamp(28px,5vw,40px)] leading-[1.08] font-bold tracking-[-0.02em]">
              {l.title}
            </h1>
          </div>
          <div className="flex flex-col gap-4 text-[17px] leading-relaxed text-ink-300">
            {l.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <section
            aria-label="Question"
            className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
          >
            <Eyebrow as="h2">One question</Eyebrow>
            <p className="font-semibold">{l.quiz.question}</p>
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Choose an answer</legend>
              {l.quiz.options.map((o, i) => (
                <label
                  key={i}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-ink-700 px-4 py-3 has-[:checked]:border-signal"
                >
                  <input type="radio" name="answer" checked={choice === i} onChange={() => setChoice(i)} />
                  {o}
                </label>
              ))}
            </fieldset>
            {result && (
              <Notice tone={result.correct ? 'ok' : 'warn'} title={result.correct ? 'Right' : 'Not quite'}>
                {result.explanation}
                {result.graduate && ' You finished every lesson: the Graduate badge is yours.'}
              </Notice>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {!me.data ? (
              <Button asChild variant="primary">
                <Link href={'/signin?next=' + encodeURIComponent('/learn/' + id)}>Sign in to answer</Link>
              </Button>
            ) : (
              <div>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={choice == null}
                  onClick={() => {
                    setBusy(true);
                    setError(null);
                    void data(api.answerLesson({ params: { id }, body: { choice: choice! } }), 200)
                      .then((r) => {
                        setResult(r);
                        dispatch(rest.util.invalidateTags(['Learn', 'Me']));
                      })
                      .catch((e) => setError(messageOf(e)))
                      .finally(() => setBusy(false));
                  }}
                >
                  Check
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </Frame>
  );
}
