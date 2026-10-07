// The facts a pass prints, all from the room and the pass (never a made-up time, round or place).
// Times are the room's own, in the host's time zone and labelled with it; a room with no place is Online.
import type { Pass, Room } from '@earnduel/contract';

export const validTz = (tz: unknown): tz is string => {
  if (typeof tz !== 'string' || !/^[A-Za-z_+\-/0-9]{1,64}$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** The first round of this field, as the server's bracket plays it (tables of four): one final up to four players,
 *  heats from eight. */
const FIRST: Record<number, [string, string]> = {
  1: ['SOLO SESSION', 'SO'],
  2: ['THE FINAL', 'FN'],
  4: ['THE FINAL', 'FN'],
  8: ['HEAT', 'HT'],
  16: ['HEAT', 'HT'],
};
const pad = (n: number, k = 2) => String(n).padStart(k, '0');

export type PassRoom = Pick<Room, 'name' | 'play' | 'size'> &
  Partial<Pick<Room, 'tz' | 'timing' | 'drum' | 'place' | 'createdAt'>>;
export type PassHolder = Pick<Pass, 'name'> & Partial<Pick<Pass, 'seat'>>;

export function passFacts(room: PassRoom, pass: PassHolder) {
  const tz = validTz(room.tz) ? room.tz : 'UTC';
  const at = room.timing?.mode === 'at' && room.timing.at ? room.timing.at : null;
  const pre = (room.drum?.preshowMin ?? 0) * 60000;
  const day = new Date(at ?? room.createdAt ?? Date.now());
  const part = (t: Date | number, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(new Date(t));
  const hm = (t: number) => part(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const zone = (t: Date | number) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(new Date(t))
      .find((p) => p.type === 'timeZoneName')?.value ?? tz;
  const yy = part(day, { year: '2-digit' });
  const seatN = pass.seat ? parseInt(String(pass.seat).slice(2), 10) : null;
  const code =
    (
      String(room.name)
        .split(/\s+/)
        .map((w) => w[0] ?? '')
        .join('')
        .toUpperCase()
        .replace(/[^A-Z]/g, '') || 'ED'
    ).slice(0, 3) + yy;
  const [round, rc] = FIRST[room.size] ?? ['HEAT', 'HT'];
  const where =
    room.place && (room.place.venue || room.place.city)
      ? [room.place.venue, room.place.city].filter(Boolean).join(' · ')
      : 'Online';
  return {
    name: room.name,
    who: pass.name,
    first: String(pass.name).split(/\s+/)[0] ?? pass.name,
    seat: pass.seat ?? null,
    seed: seatN,
    tz,
    zone: zone(at ?? day),
    date:
      part(day, { weekday: 'short' }).toUpperCase() +
      ' ' +
      part(day, { day: '2-digit' }) +
      ' ' +
      part(day, { month: 'short' }).toUpperCase(),
    dateShort: part(day, { day: '2-digit' }) + '·' + part(day, { month: '2-digit' }) + '·' + yy,
    dateWords: part(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    doors: at ? hm(at) : 'NOW',
    bell: at ? hm(at + pre) : '+' + Math.round(pre / 60000) + ' MIN',
    scheduled: !!at,
    preMin: Math.round(pre / 60000),
    round,
    rc,
    where,
    online: where === 'Online',
    serial: 'ED-' + code + '-' + rc + '-' + pad(seatN ?? 0, 4),
  };
}
export type PassFacts = ReturnType<typeof passFacts>;
