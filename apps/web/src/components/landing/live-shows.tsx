'use client';
// Upcoming duels on the landing page: one full-width card of duel tiles for guests to look through. Nothing is shown when there
// are none: no placeholder numbers, no invented fixtures.
import { DuelCarousel } from '@/components/duels/upcoming-duels';

export function LiveShows() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
      <DuelCarousel audience="guest" id="live-title" />
    </div>
  );
}
