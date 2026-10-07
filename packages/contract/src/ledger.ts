// The ledger chain, shared so the server writes it and anyone can check it.
// hash = SHA-256(prev | seq | at | type | room | JSON(data)): the same hash as the V7 fixtures and server.
import { createHash } from 'node:crypto';

export const ZERO_HASH = '0'.repeat(64);

export interface ChainFields {
  seq: number;
  at: number;
  type: string;
  room: string;
  data: unknown;
}

export const chainHash = (prev: string, e: ChainFields): string =>
  createHash('sha256')
    .update(prev + '|' + e.seq + '|' + e.at + '|' + e.type + '|' + e.room + '|' + JSON.stringify(e.data))
    .digest('hex');

/** true when every event links to the one before it, from the zero head. */
export const chainIntact = (events: Array<ChainFields & { prev: string; hash: string }>): boolean =>
  events.every((e, i) => e.prev === (i ? events[i - 1]!.hash : ZERO_HASH) && e.hash === chainHash(e.prev, e));
