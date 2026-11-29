// The public page of a share link (decided 28 Nov 2026: a link shared from Callout opens our own page). No account
// needed: the card as the server made it (a trade or a session as it stood when shared, a call as it stands now), who
// shared it (what a public profile shows) and a way into Callout. Every number is the server's.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ShareCard, ShareView } from '@earnduel/contract';
import { headline, inApp, loadShare, pctTxt, px, usd } from '@/lib/share';

const STATUS: Record<string, string> = {
  open: 'Open',
  target: 'Hit its target',
  stopped: 'Stopped out',
  expired: 'Expired',
  closed: 'Closed by the analyst',
};

function Row({ k, v, tone }: { k: string; v: string; tone?: 'up' | 'dn' | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-ink-700 py-3 first:border-t-0">
      <span className="font-mono text-[11px] tracking-[0.12em] text-ink-300 uppercase">{k}</span>
      <span
        className={
          'font-mono text-[15px] ' + (tone === 'up' ? 'text-long' : tone === 'dn' ? 'text-short' : 'text-paper')
        }
      >
        {v}
      </span>
    </div>
  );
}

const toneOf = (v: number | null) => (v == null ? null : v >= 0 ? 'up' : 'dn');
const dateOf = (t: number) =>
  new Date(t).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';

function Body({ c, s }: { c: ShareCard; s: ShareView }) {
  if (c.kind === 'trade')
    return (
      <>
        <Row k="Side" v={`${c.side} ${c.sym} · ${c.lev}×`} />
        <Row k="Entry" v={px(c.entry)} />
        <Row k={c.closed ? 'Exit' : 'Price when shared'} v={px(c.px)} />
        {c.take ? <Row k="Take" v={px(c.take)} /> : null}
        {c.stop ? <Row k="Stop" v={px(c.stop)} /> : null}
        <Row k={c.closed ? 'Result' : 'Open result'} v={`${usd(c.pnl)} · ${pctTxt(c.pct)}`} tone={toneOf(c.pnl)} />
        <p className="pt-3 text-[13px] text-ink-300">
          {c.closed ? 'Closed trade' : 'As it stood when shared'}, {dateOf(s.at)}.
        </p>
      </>
    );
  if (c.kind === 'call')
    return (
      <>
        {c.text ? <p className="pb-3 text-[17px] leading-snug text-paper">“{c.text}”</p> : null}
        <Row k="Side" v={`${c.side} ${c.sym} · ${c.tf}`} />
        <Row k="Entry" v={px(c.entry)} />
        <Row k="Take" v={px(c.tp)} />
        <Row k="Stop" v={px(c.sl)} />
        <Row
          k="Now"
          v={(STATUS[c.status] ?? c.status) + (c.result != null ? ` · ${pctTxt(c.result)}` : '')}
          tone={toneOf(c.result)}
        />
        <p className="pt-3 text-[13px] text-ink-300">Called {dateOf(c.t0)}. Hear it on Callout.</p>
      </>
    );
  return (
    <>
      <Row
        k={c.solo ? 'Session' : 'Bout'}
        v={`${c.rounds} round${c.rounds > 1 ? 's' : ''} of ${c.roundMin} min${c.market ? ` · ${c.market}` : ''}`}
      />
      {c.solo ? null : <Row k="Place" v={c.place != null ? `#${c.place} of ${c.of}` : '—'} />}
      <Row k="Result" v={c.pnl != null ? usd(c.pnl) : '—'} tone={toneOf(c.pnl)} />
      <Row k="Edge" v={c.edge != null ? (c.edge > 0 ? '+' : '') + c.edge : '—'} />
      <p className="pt-3 text-[13px] text-ink-300">Played {dateOf(c.at)}.</p>
    </>
  );
}

export async function SharePage({ id }: { id: string }) {
  const s = await loadShare(id);
  if (!s) notFound();
  const c = s.card;
  const ini = (s.by.name || s.by.handle).slice(0, 2).toUpperCase();
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <Link href="/" className="font-display text-[15px] text-paper">
        Callout
      </Link>
      <article className="rounded-2xl bg-ink-900 p-5 shadow-[inset_0_0_0_1px_var(--ed-ink-700)]">
        <header className="mb-4 flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-800 font-mono text-[13px] text-volt shadow-[inset_0_0_0_2px_var(--ed-brand-volt)]">
            {s.by.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- our own avatar (the server checks the address)
              <img src={s.by.photo} alt="" className="size-full object-cover" />
            ) : (
              ini
            )}
          </span>
          <span className="min-w-0">
            <b className="block truncate text-[15px] text-paper">{s.by.name ?? '@' + s.by.handle}</b>
            <small className="block font-mono text-[12px] text-ink-300">@{s.by.handle}</small>
          </span>
        </header>
        <h1 className="mb-3 font-display text-[22px] leading-tight text-paper">{headline(s)}</h1>
        <Body c={c} s={s} />
      </article>
      <Link
        href={inApp(c)}
        className="flex h-12 items-center justify-center rounded-xl bg-volt font-semibold text-ink-950"
      >
        {c.kind === 'call' ? 'Hear the call on Callout' : 'Open Callout'}
      </Link>
      <p className="text-center font-mono text-[11px] tracking-[0.08em] text-ink-500 uppercase">
        Paper money · live prices · not advice
      </p>
    </main>
  );
}
