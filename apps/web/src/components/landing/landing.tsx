// The landing page (/): what EarnDuel is, and the two ways in, Create an account and Sign in (one flow at /signin).
// A guest with a pass or watch link gets to their seat from here too. Signed-in people never see it: the front door
// (proxy.ts) sends them to /home. Everything said here is a fact about the product today: no made-up numbers, quotes
// or logos.
import {
  ArrowRight,
  Bell,
  Clapperboard,
  GraduationCap,
  LineChart,
  Medal,
  ShieldCheck,
  Swords,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { OpenLinkForm } from '@/components/account/open-link';
import { Button } from '@/components/ui/button';
import { Mark } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { DuelFrame } from './duel';
import { LiveShows } from './live-shows';
import './landing.css';

const WORDS = ['The room', 'Your seat', 'The bell', 'Ringside', 'Head-to-head', 'The board', 'The champion'];

export function Landing() {
  return (
    <div className="ld-backdrop relative flex min-h-dvh flex-col overflow-x-clip">
      <div className="ld-grid pointer-events-none absolute inset-x-0 top-0 h-[900px]" aria-hidden />
      <Nav />
      <main id="main" className="relative flex flex-col">
        <Hero />
        <Marquee />
        <LiveShows />
        <How />
        <Show />
        <Who />
        <Guests />
        <Finale />
      </main>
      <Footer />
    </div>
  );
}

/* ---------------- the header ---------------- */
function Nav() {
  return (
    <header className="sticky top-0 z-[var(--ed-z-chrome)] border-b border-transparent bg-ink-950/70 backdrop-blur-md supports-[backdrop-filter]:bg-ink-950/55">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-4 sm:px-8">
        <Link href="/" className="flex flex-1 items-center gap-2.5 rounded-lg" aria-label="EarnDuel, home">
          <Mark size={30} />
          <span className="font-display text-[17px] font-bold tracking-tight">EarnDuel</span>
        </Link>
        <nav aria-label="On this page" className="hidden items-center gap-1 md:flex">
          {[
            ['#how', 'How it works'],
            ['#show', 'The show'],
            ['#who', 'Who it’s for'],
            ['#guests', 'Have a pass?'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-lg px-3 py-2 text-[14px] text-ink-300 transition-colors hover:text-paper"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 md:ml-4">
          <Link
            href="/signin"
            className="hidden h-9 items-center rounded-lg px-3 text-[14px] font-semibold text-paper hover:bg-ink-900 sm:inline-flex"
          >
            Sign in
          </Link>
          <Button asChild variant="primary" size="sm">
            <Link href="/signin">Create an account</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

/* ---------------- the first screen ---------------- */
function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-14 pb-16 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-24 lg:pb-24"
    >
      <div className="flex flex-col items-start gap-7">
        {/* <span
          className="ld-in inline-flex items-center gap-2 rounded-pill border border-ink-700 bg-ink-900/70 py-1.5 pr-3.5 pl-2.5"
          style={{ ['--d' as string]: 0 }}
        >
          <span className="ld-live inline-block size-2 rounded-full bg-short" aria-hidden />
          <span className="ed-label-mono text-ink-300">Live trading contests · Paper money</span>
        </span> */}
        <h1
          id="hero-title"
          className="ld-in font-display text-[clamp(36px,5.2vw,64px)] leading-[0.98] font-bold tracking-[-0.035em]"
          style={{ ['--d' as string]: 1 }}
        >
          Trade <span className="whitespace-nowrap">head&#8209;to&#8209;head.</span>
          <br />
          <span className="ld-shine">On air.</span>
        </h1>
        <p
          className="ld-in max-w-[34rem] text-[18px] leading-relaxed text-ink-300 sm:text-[19px]"
          style={{ ['--d' as string]: 2 }}
        >
          EarnDuel turns trading into a live show. Host a room, hand out boarding passes, ring the bell. Everyone trades
          paper money on live markets, and the board decides who leaves as champion.
        </p>
        <div className="ld-in flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ ['--d' as string]: 3 }}>
          <Button asChild variant="primary" size="lg">
            <Link href="/signin">
              Create an account <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg">
            <Link href="/signin">Sign in</Link>
          </Button>
        </div>
        <a
          href="#guests"
          className="ld-in inline-flex items-center gap-2 text-[15px] text-ink-300 transition-colors hover:text-paper"
          style={{ ['--d' as string]: 4 }}
        >
          <Ticket className="size-4 text-ink-300" aria-hidden />
          Got a pass from a host?{' '}
          <span className="font-semibold text-paper underline underline-offset-2">Go to your seat</span>
        </a>
        <dl
          className="ld-in mt-2 grid w-full grid-cols-3 gap-px overflow-hidden rounded-card border border-ink-700 bg-ink-700"
          style={{ ['--d' as string]: 5 }}
        >
          {[
            ['1 to 16', 'traders a room'],
            ['Heats → final', 'for 8 and 16'],
            ['On air', 'and recorded'],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5 bg-ink-950/80 px-3 py-3 sm:px-4">
              <dt className="font-display text-[15px] font-bold text-paper sm:text-[17px]">{k}</dt>
              <dd className="text-[12px] text-ink-500 sm:text-[13px]">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="ld-in relative" style={{ ['--d' as string]: 3 }}>
        <div
          className="pointer-events-none absolute -inset-8 rounded-[40px] opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(50% 50% at 50% 50%, var(--ed-volt-a08), transparent 70%)' }}
          aria-hidden
        />
        <DuelFrame />
      </div>
    </section>
  );
}

/* ---------------- the words of the ring ---------------- */
function Marquee() {
  const run = [...WORDS, ...WORDS];
  return (
    <div className="ld-marquee overflow-hidden border-y border-ink-800 bg-ink-950/60 py-4" aria-hidden>
      <div className="ld-marquee-track flex w-max">
        {[run, run].map((r, k) => (
          <div key={k} className="flex shrink-0 items-center">
            {r.map((w, i) => (
              <span key={i} className="flex items-center">
                <span className="px-6 font-display text-[15px] font-bold tracking-[0.12em] text-ink-500 uppercase sm:text-[17px]">
                  {w}
                </span>
                <span className="size-1.5 rounded-full bg-volt/70" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- how it works ---------------- */
function Section({
  id,
  kicker,
  title,
  lead,
  children,
  className,
}: {
  id: string;
  kicker: string;
  title: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={id + '-title'} className={cn('scroll-mt-24', className)}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-5 py-20 sm:px-8 sm:py-28">
        <div className="flex max-w-2xl flex-col gap-4">
          <span className="ed-label-mono text-ink-300">{kicker}</span>
          <h2
            id={id + '-title'}
            className="font-display text-[clamp(28px,3.6vw,40px)] leading-[1.04] font-bold tracking-[-0.025em] text-balance"
          >
            {title}
          </h2>
          {lead && <p className="text-[17px] leading-relaxed text-ink-300">{lead}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

function How() {
  return (
    <Section
      id="how"
      kicker="How it works"
      title={
        <>
          Three steps to a <span className="text-volt">live show.</span>
        </>
      }
      lead="You run the room. EarnDuel runs the clock, the board, the broadcast and the recording."
    >
      <ol className="grid gap-4 md:grid-cols-3">
        <Step
          n="01"
          title="Make the room"
          body="Name it, pick the field, from a one-on-one duel to sixteen traders, and set the round length. Paper, Open Floor, or a partner venue."
          art={<RoomArt />}
        />
        <Step
          n="02"
          title="Send the passes"
          body="Every trader gets a boarding pass by link or email. Nothing to install, and guests never need an account."
          art={<PassArt />}
        />
        <Step
          n="03"
          title="Ring the bell"
          body="Open the doors, let your traders in, ring the bell. Rounds run on a live clock, and the board settles who goes through."
          art={<BellArt />}
        />
      </ol>
    </Section>
  );
}

function Step({ n, title, body, art }: { n: string; title: string; body: string; art: ReactNode }) {
  return (
    <li className="ld-card flex flex-col overflow-hidden rounded-[20px] border border-ink-700 bg-ink-900/70">
      <div className="relative grid h-44 place-items-center border-b border-ink-800 bg-ink-950/60">
        <span
          className="absolute top-4 left-5 font-display text-[44px] leading-none font-bold text-ink-800"
          aria-hidden
        >
          {n}
        </span>
        {art}
      </div>
      <div className="flex flex-col gap-2 p-6">
        <h3 className="text-[20px] font-semibold tracking-tight">{title}</h3>
        <p className="text-[15px] leading-relaxed text-ink-300">{body}</p>
      </div>
    </li>
  );
}

function RoomArt() {
  return (
    <div className="relative flex gap-2" aria-hidden>
      {[1, 2, 4, 8, 16].map((n, i) => (
        <span
          key={n}
          className={cn(
            'grid h-11 w-11 place-items-center rounded-xl border font-display text-[14px] font-bold',
            i === 2 ? 'border-volt bg-volt text-ink-950' : 'border-ink-700 bg-ink-900 text-ink-300',
          )}
        >
          {n}
        </span>
      ))}
    </div>
  );
}

function PassArt() {
  return (
    <div
      className="ld-ticket relative flex h-28 w-56 rotate-[-4deg] flex-col justify-between rounded-2xl p-4"
      aria-hidden
    >
      <span className="flex items-center justify-between">
        <span className="ed-label-mono text-volt">Boarding pass</span>
        <Mark size={18} />
      </span>
      <span className="ld-perf block h-px w-full" />
      <span className="flex items-end justify-between">
        <span className="flex flex-col gap-1.5">
          <span className="block h-2 w-20 rounded-full bg-ink-700" />
          <span className="block h-2 w-12 rounded-full bg-ink-700" />
        </span>
        <span className="ed-label-mono rounded-chip bg-volt px-2 py-1 text-ink-950">Admit one</span>
      </span>
    </div>
  );
}

function BellArt() {
  return (
    <div className="relative grid place-items-center" aria-hidden>
      <span className="absolute size-28 rounded-full border border-volt/20" />
      <span className="absolute size-20 rounded-full border border-volt/40" />
      <span className="ld-bell grid size-14 place-items-center rounded-full bg-volt text-ink-950 shadow-[0_0_40px_var(--ed-volt-a50)]">
        <Bell className="size-6" />
      </span>
    </div>
  );
}

/* ---------------- the show ---------------- */
function Show() {
  return (
    <Section
      id="show"
      kicker="Built for the show"
      title={
        <>
          A broadcast, <span className="text-ink-500">not a spreadsheet.</span>
        </>
      }
      className="border-t border-ink-800 bg-ink-950/40"
    >
      <div className="grid gap-4 md:grid-cols-6">
        <Tile
          className="md:col-span-4 md:row-span-2"
          icon={<Clapperboard className="size-5" />}
          title="Your contest goes out live"
          body="A stage with the standings, lower thirds and the bell, a director calling the big moments, and every trader’s camera. It is recorded for the replay."
          big
        />
        <Tile
          className="md:col-span-2"
          icon={<LineChart className="size-5" />}
          title="Live markets, paper money"
          body="Prices come from live markets. Nobody deposits anything."
        />
        <Tile
          className="md:col-span-2"
          icon={<ShieldCheck className="size-5" />}
          title="Fair by design"
          body="During a contest no trader sees another’s account. The server keeps the clock, the fills and the board."
        />
        <Tile
          className="md:col-span-2"
          icon={<Swords className="size-5" />}
          title="A 25% loss limit"
          body="Lose a quarter from your peak and you are out of the round. Discipline counts as much as profit."
        />
        <Tile
          className="md:col-span-2"
          icon={<Trophy className="size-5" />}
          title="Brackets that build"
          body="A duel, a four-way final, or heats into semi-finals into a final for sixteen."
        />
        <Tile
          className="md:col-span-2"
          icon={<Medal className="size-5" />}
          title="Every result, kept"
          body="Sign in and every room you host or play stays on your account, on any device."
        />
      </div>
    </Section>
  );
}

function Tile({
  icon,
  title,
  body,
  className,
  big = false,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  className?: string;
  big?: boolean;
}) {
  return (
    <div
      className={cn(
        'ld-card relative flex flex-col gap-3 overflow-hidden rounded-[20px] border border-ink-700 bg-ink-900/70 p-6',
        big && 'justify-end gap-4 p-7 sm:p-9',
        className,
      )}
    >
      {big && (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div
            className="absolute -top-24 -right-24 size-80 rounded-full blur-3xl"
            style={{ background: 'var(--ed-volt-a08)' }}
          />
          <div className="absolute top-7 left-7 flex items-center gap-2 rounded-pill border border-ink-700 bg-ink-950/80 px-3 py-1.5 sm:top-9 sm:left-9">
            <span className="ld-live size-2 rounded-full bg-short" />
            <span className="ed-label-mono text-paper">On air</span>
          </div>
        </div>
      )}
      {big && <StageArt />}
      <span className="relative grid size-10 place-items-center rounded-xl bg-volt/10 text-volt">{icon}</span>
      <h3
        className={cn(
          'relative font-semibold tracking-tight',
          big ? 'max-w-sm font-display text-[24px] leading-tight sm:text-[28px] md:max-w-[50%]' : 'text-[18px]',
        )}
      >
        {title}
      </h3>
      <p
        className={cn(
          'relative leading-relaxed text-ink-300',
          big ? 'max-w-md text-[16px] md:max-w-[50%]' : 'text-[15px]',
        )}
      >
        {body}
      </p>
    </div>
  );
}

/** The big tile's picture: the programme as viewers see it, a standings column and a lower third. Shapes only. */
function StageArt() {
  return (
    <div
      className="pointer-events-none relative mb-2 flex w-full max-w-md flex-col gap-2 self-end rounded-2xl border border-ink-700 bg-ink-950/80 p-4 md:absolute md:top-20 md:right-8 md:mb-0 md:w-[44%]"
      aria-hidden
    >
      <span className="ed-label-mono text-ink-500">Standings</span>
      {[
        ['bg-volt', 0.92],
        ['bg-signal', 0.74],
        ['bg-violet', 0.55],
        ['bg-amber', 0.38],
      ].map(([tone, w], i) => (
        <span key={i} className="flex items-center gap-3">
          <span className="w-4 font-display text-[12px] font-bold text-ink-500">{i + 1}</span>
          <span className={`size-2 rounded-full ${tone}`} />
          <span className="h-2 flex-1 overflow-hidden rounded-pill bg-ink-800">
            <span
              className={`ld-bar block h-full rounded-pill ${tone}`}
              style={{ width: `${Number(w) * 100}%`, animationDelay: `${i * 120}ms` }}
            />
          </span>
        </span>
      ))}
      <span className="mt-2 flex items-center gap-2 rounded-lg bg-volt px-3 py-2 text-ink-950">
        <Bell className="size-3.5" />
        <span className="ed-label-mono">The bell</span>
      </span>
    </div>
  );
}

/* ---------------- who it's for ---------------- */
function Who() {
  return (
    <Section id="who" kicker="Who it’s for" title="Bring your people. Ring the bell.">
      <div className="grid gap-4 md:grid-cols-3">
        <Persona
          icon={<Users className="size-5" />}
          title="Hosts and creators"
          body="Run a show for your community, with your sponsor on air. Make the room, send the passes, go live when everyone is in."
        />
        <Persona
          icon={<Swords className="size-5" />}
          title="Traders"
          body="Test your discipline against real people, in real time. Nothing at stake but your rank."
        />
        <Persona
          icon={<GraduationCap className="size-5" />}
          title="Communities and universities"
          body="A club night, a class contest, a trading society’s final. Everyone joins from a link."
        />
      </div>
    </Section>
  );
}

function Persona({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="ld-card flex flex-col gap-4 rounded-[20px] border border-ink-700 bg-gradient-to-b from-ink-900 to-ink-950 p-7">
      <span className="grid size-11 place-items-center rounded-xl border border-ink-700 text-ink-300">{icon}</span>
      <h3 className="text-[20px] font-semibold tracking-tight">{title}</h3>
      <p className="text-[15px] leading-relaxed text-ink-300">{body}</p>
    </div>
  );
}

/* ---------------- guests ---------------- */
function Guests() {
  return (
    <section id="guests" aria-labelledby="guests-title" className="scroll-mt-24">
      <div className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 sm:pb-28">
        <div className="grid items-center gap-8 rounded-[24px] border border-ink-700 bg-ink-900/60 p-7 sm:p-10 lg:grid-cols-[1fr_1.1fr]">
          <div className="flex flex-col gap-3">
            <span className="flex items-center gap-2">
              <Ticket className="size-4 text-ink-300" aria-hidden />
              <span className="ed-label-mono text-ink-300">For guests</span>
            </span>
            <h2
              id="guests-title"
              className="font-display text-[clamp(24px,3vw,32px)] leading-tight font-bold tracking-tight"
            >
              Got a pass or a watch link?
            </h2>
            <p className="text-[16px] leading-relaxed text-ink-300">
              Your pass is your seat. No account needed: paste it here, or open the link the host sent you.
            </p>
          </div>
          <OpenLinkForm />
        </div>
      </div>
    </section>
  );
}

/* ---------------- the last call ---------------- */
function Finale() {
  return (
    <section aria-labelledby="finale-title" className="px-5 pb-20 sm:px-8 sm:pb-28">
      <div className="ld-finale relative mx-auto flex w-full max-w-6xl flex-col items-center gap-7 overflow-hidden rounded-[28px] border border-ink-700 px-6 py-20 text-center sm:py-28">
        <span className="ld-bell grid size-16 place-items-center rounded-full bg-volt text-ink-950 shadow-[0_0_60px_var(--ed-volt-a50)]">
          <Bell className="size-7" aria-hidden />
        </span>
        <h2
          id="finale-title"
          className="font-display text-[clamp(32px,5vw,56px)] leading-[1] font-bold tracking-[-0.03em] text-balance"
        >
          Step into the ring.
        </h2>
        <p className="max-w-lg text-[17px] leading-relaxed text-ink-300">
          One account to host your shows and keep every result. Sign in with your email or Google.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="primary" size="lg">
            <Link href="/signin">
              Create an account <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg">
            <Link href="/signin">Sign in</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ---------------- the footer ---------------- */
function Footer() {
  return (
    <footer className="border-t border-ink-800">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3">
          <Mark size={26} />
          <span className="flex flex-col">
            <span className="font-display text-[15px] font-bold">EarnDuel</span>
            <span className="text-[13px] text-ink-500">Paper money. Nothing here is investment advice.</span>
          </span>
        </div>
        <nav aria-label="EarnDuel" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-300">
          <Link href="/signin" className="hover:text-paper">
            Sign in
          </Link>
          <Link href="/terms" className="hover:text-paper">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-paper">
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
