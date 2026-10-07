// An address that names nothing here: a pass that was cancelled, a room that ended long ago, or a mistyped link.
import Link from 'next/link';
import { Mark } from '@/components/ui/misc';

export default function NotFound() {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <Mark size={40} />
      <h1 className="font-display text-[28px] leading-tight font-bold">Nothing is here</h1>
      <p className="text-[15px] text-ink-300">
        This link does not open anything. If it came with a pass, ask the host for a new one.
      </p>
      <Link href="/" className="inline-flex h-10 items-center rounded-xl bg-volt px-4 font-semibold text-ink-950">
        Start screen
      </Link>
    </main>
  );
}
