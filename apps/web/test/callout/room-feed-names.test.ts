// A real room's seat names reach his show without a second "@": the server's name for an account is its "@handle", and his
// show writes the "@" itself ("@@BOUT_HOST'S SCREEN" on the Live stage, 29 Nov 2026).
import { expect, test } from 'vitest';
import { roomRemote } from '@/lib/callout/room-feed';

test('an account seat is its handle with no @; its initials ignore the @', () => {
  const f = {
    standings: { rows: [{ seat: 'C-01', name: '@bout_host', net: 0, open: 0, out: false }] },
    you: null,
    faces: null,
  };
  const seat = roomRemote(f as unknown as Parameters<typeof roomRemote>[0]).seats()[0]!;
  expect(seat.name).toBe('bout_host');
  expect(seat.ini).toBe('BH');
});
