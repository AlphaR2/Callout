// The loading screens each route shows while its code and first data arrive: the shape of the page that is coming, so
// nothing jumps when it lands (the console, the trader's desk, the watch page, a form).
import { Skeleton } from './misc';

function Bar() {
  return (
    <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3 sm:px-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-8 rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-9 w-28" />
    </div>
  );
}

export function PageSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy aria-label={label}>
      <Bar />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-10 w-80 max-w-full" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

/** The desk's body, in the order a phone shows it: the timer and realised card, the market's price, the chart, the order
 *  ticket, then the tabs; a computer puts the timer and ticket in a column beside the chart. */
export function DeskBodySkeleton() {
  return (
    <div
      className="grid flex-1 gap-4 md:grid-cols-[minmax(0,1fr)_380px] md:items-start"
      aria-busy
      aria-label="Loading your desk"
    >
      <div className="flex flex-col gap-4 md:order-2">
        <Skeleton className="h-36 rounded-card" />
        <Skeleton className="hidden h-80 rounded-card md:block" />
      </div>
      <div className="flex flex-col gap-4 md:order-1">
        <Skeleton className="h-16 rounded-card" />
        <Skeleton className="h-[300px] rounded-card lg:h-[420px]" />
        <Skeleton className="h-80 rounded-card md:hidden" />
        <Skeleton className="h-40 rounded-card" />
      </div>
    </div>
  );
}

export function DeskSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy aria-label="Loading your desk">
      <Bar />
      <div className="flex flex-1 flex-col p-3 md:p-4">
        <DeskBodySkeleton />
      </div>
    </div>
  );
}

/** The host's console while it loads: the stage picture, the show's status and the bell, and the round menu button
 *  where it will sit on a phone. */
export function ConsoleLoading({ label = 'Loading the room' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy aria-label={label}>
      <Bar />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="aspect-video w-full rounded-card" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-14 rounded-card" />
        </div>
      </div>
      <Skeleton className="fixed right-2 bottom-24 size-12 rounded-full lg:hidden" />
    </div>
  );
}

export function WatchSkeleton() {
  return (
    <div
      className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-4 py-6"
      aria-busy
      aria-label="Loading the show"
    >
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-12 w-96 max-w-full" />
      <Skeleton className="aspect-video w-full rounded-card" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}
