// /r/<room>: the final result of a show as a plain page, for a person and for a prediction market's resolver to read. It is
// drawn on the server with no script: the same facts as GET /v1/results/rooms/:id (signed JSON), in the same words as the
// market's rule. Times are in UTC so the page says the same thing wherever it is read.
import type { Metadata } from 'next';
import { resultRule, type PublishedResult } from '@earnduel/contract';
import { API_URL } from '@/lib/api';

async function result(room: string): Promise<PublishedResult | null> {
  try {
    const r = await fetch(`${API_URL}/v1/results/rooms/${encodeURIComponent(room)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as PublishedResult) : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<'/r/[room]'>): Promise<Metadata> {
  const { room } = await params;
  const p = await result(room);
  return {
    title: p ? `Result · ${p.result.name}` : 'Result',
    alternates: { types: { 'application/json': `${API_URL}/v1/results/rooms/${room}` } },
  };
}

const utc = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace('T', ' ')
    .replace(/:\d\d\.\d+Z$/, ' UTC');
const money = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + '$' + Math.abs(n).toFixed(2);

export default async function Result({ params }: PageProps<'/r/[room]'>) {
  const { room } = await params;
  const p = await result(room);
  if (!p)
    return (
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-5 py-16 sm:px-8">
        <h1 className="font-display text-[28px] font-bold tracking-tight">No result yet</h1>
        <p className="text-[15px] text-ink-300">
          This show has not ended, or there is no such show. Its result appears here when it ends.
        </p>
      </main>
    );
  const r = p.result;
  const winner = r.rows.find((x) => x.seat === r.winner);
  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-12 sm:px-8">
      <header className="flex flex-col gap-2">
        <p className="ed-label-mono text-ink-500">Final result</p>
        <h1 className="font-display text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.025em]">
          {r.name}
        </h1>
        <p className="text-[15px] text-ink-300">
          {r.status === 'closed'
            ? 'This show closed before the bell. Nothing was played, so there is no winner.'
            : r.tie
              ? 'The top two finished level on realised profit. A tie has no winner.'
              : winner
                ? `Winner: ${winner.name} (${money(winner.net)} realised profit).`
                : r.rows.length && r.rows.every((x) => x.place == null)
                  ? 'Every trader was out under the Hard time rule, so there is no winner.'
                  : 'No winner.'}
        </p>
      </header>

      {r.rows.length > 0 && (
        <table className="w-full border-collapse text-left text-[15px]">
          <caption className="sr-only">Final standing</caption>
          <thead>
            <tr className="border-b border-ink-700 text-[12px] tracking-wide text-ink-500 uppercase">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Place
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Seat
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Realised profit
              </th>
              <th scope="col" className="py-2 font-semibold">
                Open time
              </th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.seat} className="border-b border-ink-800">
                <td className="py-2 pr-3 tabular-nums">{x.place ?? '—'}</td>
                <td className="py-2 pr-3 font-semibold">
                  {x.name} <span className="font-normal text-ink-500">{x.seat}</span>
                </td>
                <td className={`py-2 pr-3 tabular-nums ${x.net > 0 ? 'text-long' : x.net < 0 ? 'text-short' : ''}`}>
                  {money(x.net)}
                </td>
                <td className="py-2 text-ink-300">
                  {/* Hard: out of the ranking. A result from before modes: a mark that kept the place */}
                  {x.dq
                    ? `${r.mode === 'hard' ? 'Out' : 'Marked'}${x.openPct != null ? ` (open ${x.openPct}%)` : ''}`
                    : x.openPct != null
                      ? `${x.openPct}%`
                      : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <dl className="grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-500">Format</dt>
        <dd>
          {r.roundMin} minutes · Paper · {r.size} {r.size === 1 ? 'seat' : 'seats'}
        </dd>
        {r.scheduledStart && (
          <>
            <dt className="text-ink-500">Scheduled start</dt>
            <dd>
              <time dateTime={new Date(r.scheduledStart).toISOString()}>{utc(r.scheduledStart)}</time>
            </dd>
          </>
        )}
        {r.startedAt && (
          <>
            <dt className="text-ink-500">Bell</dt>
            <dd>
              <time dateTime={new Date(r.startedAt).toISOString()}>{utc(r.startedAt)}</time>
            </dd>
          </>
        )}
        <dt className="text-ink-500">Ended</dt>
        <dd>
          <time dateTime={new Date(r.endedAt).toISOString()}>{utc(r.endedAt)}</time>
        </dd>
        <dt className="text-ink-500">Published</dt>
        <dd>
          <time dateTime={new Date(p.publishedAt).toISOString()}>{utc(p.publishedAt)}</time>. This result is fixed once
          published.
        </dd>
      </dl>

      <section aria-labelledby="rule" className="flex flex-col gap-2 rounded-card border border-ink-700 p-4">
        <h2 id="rule" className="text-[15px] font-semibold">
          How the winner is decided
        </h2>
        <p className="text-[14px] text-ink-300">{resultRule(r.mode ?? 'easy')}</p>
        <p className="text-[13px] text-ink-500">
          The same result as signed data:{' '}
          <a className="underline" href={`${API_URL}/v1/results/rooms/${r.room}`}>
            {`${API_URL}/v1/results/rooms/${r.room}`}
          </a>
          {p.kid
            ? ` (signed with key ${p.kid}, published at ${API_URL}/v1/results/jwks.json)`
            : ' (unsigned on this server)'}
          .
        </p>
      </section>
    </main>
  );
}
