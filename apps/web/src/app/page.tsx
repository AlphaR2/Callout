import { ServerStatus } from './server-status';

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-6 py-16">
      <header className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mark.svg" alt="" width={48} height={48} />
        <span className="font-display text-2xl font-semibold tracking-tight">EARNDUEL</span>
      </header>
      <div className="flex flex-col gap-4">
        <h1 className="ed-display-l">Live trading contests</h1>
        <p className="ed-body-m text-ink-300">
          The new EarnDuel is being built here: a Next.js client and one backend server that runs the show. The host
          console, guest desk and watch page arrive milestone by milestone.
        </p>
      </div>
      <ServerStatus />
    </main>
  );
}
