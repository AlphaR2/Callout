// /r/<room>: the final result of a show as a plain page, for a person and for a prediction market's resolver to read. It is
// drawn on the server with no script: the same facts as GET /v1/results/rooms/:id (signed JSON), in the same words as the
// market's rule. Times are in UTC so the page says the same thing wherever it is read.
import type { Metadata } from 'next';
import { boutView, resultRule, type BoutView, type PublishedResult } from '@earnduel/contract';
import { API_URL } from '@/lib/api';

async function result(room: string): Promise<PublishedResult | null> {
  try {
    const r = await fetch(`${API_URL}/v1/results/rooms/${encodeURIComponent(room)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as PublishedResult) : null;
  } catch {
    return null;
  }
}

/** a Callout bout's own result (28 Nov 2026): placed by the stage reached, then Edge; never a realised-profit winner */
async function boutOf(room: string): Promise<(BoutView & { rang: boolean }) | null> {
  try {
    const r = await fetch(`${API_URL}/v1/rooms/${encodeURIComponent(room)}`, { next: { revalidate: 30 } });
    if (!r.ok) return null;
    const rm = ((await r.json()) as { room: { origin?: { kind?: string; id?: string }; bellAt?: number | null } }).room;
    const o = rm.origin;
    if (o?.kind !== 'bout' || !o.id) return null;
    const b = await fetch(`${API_URL}/v1/bouts/${encodeURIComponent(o.id)}`, { next: { revalidate: 30 } });
    /* rang: the bell rang, so a bout called off now was stopped part-way (no placing), not before it started */
    return b.ok ? { ...boutView.parse(await b.json()), rang: rm.bellAt != null } : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<'/r/[room]'>): Promise<Metadata> {
  const { room } = await params;
  const p = await result(room);
  const b = p ? null : await boutOf(room);
  return {
    title: p ? `Result · ${p.result.name}` : b ? `Result · ${b.title}` : 'Result',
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
  /* a Callout bout is placed on Edge: its own result comes first, never the realised-profit winner */
  const b = await boutOf(room);
  if (b && b.state === 'done') return <BoutResult b={b} />;
  const p = await result(room);
  if (!p) {
    if (b && b.state === 'cancelled')
      return (
        <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-5 py-16 sm:px-8">
          <h1 className="font-display text-[28px] font-bold tracking-tight">
            {b.title} was {b.rang ? 'stopped' : 'called off'}
          </h1>
          <p className="text-[15px] text-ink-300">
            {b.rang
              ? `It was stopped before its last bell${b.ended === 'host' ? ' by its host' : ''}, so nobody is placed and there is no result.${b.stake > 0 ? (b.ended === 'host' ? ' Everyone else who stayed got their stake back; the host lost theirs.' : ' Stakes were returned to everyone who stayed.') : ''}`
              : 'It closed before the bell. Nothing was played or staked.'}
          </p>
        </main>
      );
  }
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
  const byEdge = r.rankedOn === 'edge' || r.rankedOn === 'bout';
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
              ? `The top two finished level on ${byEdge ? 'Edge and realised profit' : 'realised profit'}. A tie has no winner.`
              : winner
                ? `Winner: ${winner.name} (${byEdge && winner.edge != null ? `Edge ${edgeOf(winner.edge)}, ` : ''}${money(winner.net)} realised profit).`
                : r.rows.length && r.rows.every((x) => x.place == null)
                  ? 'Every trader was out under the Hard time rule, so there is no winner.'
                  : 'No winner.'}
        </p>
      </header>

      {r.rows.length > 0 && (
        <PhoneCards
          label="Final standing"
          rows={r.rows.map((x) => ({
            key: x.seat,
            place: x.place ?? null,
            name: x.name,
            sub: x.seat,
            facts: [
              ...(byEdge ? [{ k: 'Edge', v: edgeOf(x.edge ?? null) }] : []),
              { k: 'Realised profit', v: money(x.net), tone: x.net },
              {
                k: 'Open time',
                v: x.dq
                  ? `${r.mode === 'hard' ? 'Out' : 'Marked'}${x.openPct != null ? ` (open ${x.openPct}%)` : ''}`
                  : x.openPct != null
                    ? `${x.openPct}%`
                    : '—',
              },
            ],
          }))}
        />
      )}
      {r.rows.length > 0 && (
        <div className="max-sm:hidden">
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
                {byEdge && (
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Edge
                  </th>
                )}
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Realised profit
                </th>
                <th scope="col" className="hidden py-2 font-semibold sm:table-cell">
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
                  {byEdge && <td className="py-2 pr-3 tabular-nums">{edgeOf(x.edge ?? null)}</td>}
                  <td className={`py-2 pr-3 tabular-nums ${x.net > 0 ? 'text-long' : x.net < 0 ? 'text-short' : ''}`}>
                    {money(x.net)}
                  </td>
                  <td className="hidden py-2 text-ink-300 sm:table-cell">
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
        </div>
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
        <p className="text-[14px] text-ink-300">{resultRule(r.mode ?? 'easy', r.rankedOn ?? 'profit')}</p>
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

const edgeOf = (e: number | null) => (e == null ? '—' : (e > 0 ? '+' : '') + e);
const coinsOf = (c: number | null) =>
  c == null ? '—' : (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c).toLocaleString('en-US');

/** A bout's final result: the places the server gave (stage reached, then Edge), each player's Edge, realised profit and
 *  coins, and how the places and coins are decided. Drawn on the server from GET /v1/bouts/:id. */
function BoutResult({ b }: { b: BoutView }) {
  const rows = b.players.filter((x) => x.place != null).sort((x, y) => x.place! - y.place!);
  const first = rows[0];
  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-12 sm:px-8">
      <header className="flex flex-col gap-2">
        <p className="ed-label-mono text-ink-500">{b.solo ? 'Solo session' : 'Final result'}</p>
        <h1 className="font-display text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.025em]">
          {b.title}
        </h1>
        <p className="text-[15px] text-ink-300">
          {b.solo
            ? first
              ? `@${first.handle} finished with Edge ${edgeOf(first.edge)} and ${money(first.pnl ?? 0)} realised profit.`
              : 'The session is over.'
            : first
              ? `@${first.handle} takes the belt${first.edge != null ? ` (Edge ${edgeOf(first.edge)})` : ''}.`
              : 'The bout is over.'}
        </p>
      </header>

      {rows.length > 0 && (
        <PhoneCards
          label="Final places"
          rows={rows.map((x) => ({
            key: x.handle,
            place: x.place,
            name: `@${x.handle}`,
            sub: x.seat ?? null,
            facts: [
              { k: 'Edge', v: edgeOf(x.edge) },
              { k: 'Realised profit', v: money(x.pnl ?? 0), tone: x.pnl ?? 0 },
              { k: 'Season points', v: x.sp == null ? '—' : x.scored === false ? 'practice' : '+' + x.sp },
              ...(!b.solo ? [{ k: 'Coins', v: coinsOf(x.coins), tone: x.coins ?? 0 }] : []),
            ],
          }))}
        />
      )}
      {rows.length > 0 && (
        <div className="max-sm:hidden">
          <table className="w-full border-collapse text-left text-[15px]">
            <caption className="sr-only">Final places</caption>
            <thead>
              <tr className="border-b border-ink-700 text-[12px] tracking-wide text-ink-500 uppercase">
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Place
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Player
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Edge
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Realised profit
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Season points
                </th>
                {!b.solo && (
                  <th scope="col" className="py-2 font-semibold">
                    Coins
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.handle} className="border-b border-ink-800">
                  <td className="py-2 pr-3 tabular-nums">{x.place}</td>
                  <td className="py-2 pr-3 font-semibold">
                    @{x.handle} {x.seat && <span className="font-normal text-ink-500">{x.seat}</span>}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{edgeOf(x.edge)}</td>
                  <td
                    className={`py-2 pr-3 tabular-nums ${(x.pnl ?? 0) > 0 ? 'text-long' : (x.pnl ?? 0) < 0 ? 'text-short' : ''}`}
                  >
                    {money(x.pnl ?? 0)}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">
                    {x.sp == null ? '—' : x.scored === false ? 'practice' : '+' + x.sp}
                  </td>
                  {!b.solo && (
                    <td
                      className={`py-2 tabular-nums ${(x.coins ?? 0) > 0 ? 'text-long' : (x.coins ?? 0) < 0 ? 'text-short' : ''}`}
                    >
                      {coinsOf(x.coins)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dl className="grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-500">Format</dt>
        <dd>
          {b.rounds} {b.rounds === 1 ? 'heat' : 'heats'} of {b.roundMin} minutes · Paper · {b.seats}{' '}
          {b.seats === 1 ? 'seat' : 'seats'}
        </dd>
        {!b.solo && b.stake > 0 && (
          <>
            <dt className="text-ink-500">Stake</dt>
            <dd>{b.stake.toLocaleString('en-US')} coins each</dd>
          </>
        )}
      </dl>

      <section aria-labelledby="rule" className="flex flex-col gap-2 rounded-card border border-ink-700 p-4">
        <h2 id="rule" className="text-[15px] font-semibold">
          How the places are decided
        </h2>
        <p className="text-[14px] text-ink-300">
          Every heat is ranked on Edge: your result for the size and the time you held, not just the profit. The top two
          of a heat go through. The final places come from the stage each player reached (the final, then the
          semi-finals, then the heats), then the place in that heat. Someone put out by the guardrail or who left places
          last.
          {
            ' Season points: a solo session pays 0 to 10 by Edge; a bout pays by place, plus 5. Only your first three bouts of a UTC day score; later ones are practice.'
          }
          {!b.solo &&
            b.stake > 0 &&
            ' Each stake comes back moved by your Edge, and the pool pays the top three 60, 30 and 10 per cent. Players linked to the same address, or the same group too often in a day, play for no prize.'}
        </p>
      </section>
    </main>
  );
}

/** A phone's result: one card per place, its figures in a row of facts (the table is for wider screens). */
function PhoneCards({
  label,
  rows,
}: {
  label: string;
  rows: Array<{
    key: string;
    place: number | null;
    name: string;
    sub: string | null;
    facts: Array<{ k: string; v: string; tone?: number }>;
  }>;
}) {
  return (
    <ol className="flex flex-col gap-2 sm:hidden" aria-label={label}>
      {rows.map((x) => (
        <li key={x.key} className="rounded-2xl border border-ink-700 bg-ink-900 p-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[15px] font-bold tabular-nums">{x.place ?? '—'}</span>
            <b className="min-w-0 truncate text-[15px]">{x.name}</b>
            {x.sub && <span className="text-[13px] text-ink-500">{x.sub}</span>}
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {x.facts.map((f) => (
              <div key={f.k} className="flex flex-col">
                <dt className="text-[11px] tracking-wide text-ink-500 uppercase">{f.k}</dt>
                <dd
                  className={`text-[15px] tabular-nums ${f.tone == null ? '' : f.tone > 0 ? 'text-long' : f.tone < 0 ? 'text-short' : ''}`}
                >
                  {f.v}
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}
