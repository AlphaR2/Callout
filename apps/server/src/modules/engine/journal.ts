// The engine's journal for one room: every Paper op written to Postgres in order, hash-chained like the ledger
// (hash = SHA-256(prev | n | at | kind | JSON(op))). Writes are queued and run one at a time; `flushed()` resolves once
// everything handed in so far is stored, so an order is acknowledged only after its fill is safe.
import type { Op } from '@earnduel/paper';
import type { EngineOpRow, Store } from '../../db/store';
import { sha256 } from '../../core/crypto';

export const ZERO = '0'.repeat(64);
export const opHash = (prev: string, n: number, at: number, kind: string, doc: unknown) =>
  sha256(prev + '|' + n + '|' + at + '|' + kind + '|' + JSON.stringify(doc));

export function journal(
  /* only the append is used: the paper desk hands in its own (modules/desk) */
  store: Pick<Store, 'appendOps'>,
  roomId: string,
  head: { n: number; hash: string } | null,
  onError: (e: unknown) => void,
) {
  let prev = head?.hash ?? ZERO;
  const queue: EngineOpRow[] = [];
  let tail: Promise<void> = Promise.resolve();
  let failed = false;
  let failure: unknown;

  function drain(): Promise<void> {
    tail = tail.then(async () => {
      while (queue.length) {
        const batch = queue.slice();
        try {
          await store.appendOps(roomId, batch);
          queue.splice(0, batch.length);
          failed = false;
          failure = undefined;
        } catch (e) {
          failed = true;
          failure = e;
          onError(e);
          break; // keep the batch and its chain head for the next flush to retry
        }
      }
    });
    return tail;
  }

  return {
    push(op: Op) {
      const kind = op.op === 'bout' ? 'bout.' + op.state : op.op;
      const hash = opHash(prev, op.n, op.at, kind, op);
      queue.push({ n: op.n, at: op.at, kind, doc: op, prev, hash });
      prev = hash;
      void drain();
    },
    /** resolves when every op handed in so far is stored */
    async flushed() {
      await drain();
      if (failed) throw failure;
    },
    get head() {
      return prev;
    },
    get failed() {
      return failed;
    },
  };
}
export type Journal = ReturnType<typeof journal>;
