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

export function DeskSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy aria-label="Loading your desk">
      <Bar />
      <div className="grid flex-1 gap-4 p-3 md:grid-cols-[minmax(0,1fr)_360px] md:p-4 xl:grid-cols-[minmax(0,1fr)_360px_300px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-16" />
          <Skeleton className="h-[340px] lg:h-[420px]" />
          <Skeleton className="h-48" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-80" />
        </div>
        <div className="hidden flex-col gap-4 xl:flex">
          <Skeleton className="h-36" />
          <Skeleton className="aspect-video" />
        </div>
      </div>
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
