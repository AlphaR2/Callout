'use client';
// The host's console: the founder's producer (./producer) while an event is on or being set up; the result page for one
// that is over. Which of the two is the SERVER's saved state: a room that is already ended (or closed) when this page
// opens is the result, whenever and from wherever it is opened. An event that ends while the host is here stays in the
// producer (the champion on the program, the take to save) until the host leaves it, then lands on the result.
import { useState } from 'react';
import { useHostRoom } from './host-room';
import { Producer } from './producer/producer';
import { Result } from './result';

export function HostConsole() {
  const { room } = useHostRoom();
  const [overOnArrival] = useState(() => room.state === 'ended' || room.state === 'closed');
  const [left, setLeft] = useState(false);
  if (overOnArrival || left || room.state === 'closed') return <Result />;
  return <Producer onFinished={() => setLeft(true)} />;
}
