'use client';
// Prediction markets use real money, unlike the paper game. This is the one place that says so, and the one place that asks
// each person once (kept on this device) before they make a market or bet. "Powered by Panta" is shown wherever Panta's markets
// are, linked to panta.market, as Panta's terms ask.
import { ExternalLink } from 'lucide-react';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/sheet';

const KEY = 'ed.predictions.ack';

export function PantaBand({ className = '' }: { className?: string }) {
  return (
    <p className={`ed-label-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-300 ${className}`}>
      <span className="text-volt">Real USDC</span>
      <a
        href="https://panta.market"
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex items-center gap-1 hover:text-paper"
      >
        Powered by Panta <ExternalLink className="size-3" aria-hidden />
      </a>
    </p>
  );
}

/* whether this device has said yes already: read from localStorage as an external store (a private window reads "no") */
const listeners = new Set<() => void>();
const readAck = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

/** `ask()` resolves true when the person has said yes (now, or before on this device) */
export function useRealMoneyAck() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<((ok: boolean) => void) | null>(null);
  const known = useSyncExternalStore(subscribe, readAck, () => false);
  const ask = useCallback(
    () =>
      known
        ? Promise.resolve(true)
        : new Promise<boolean>((resolve) => {
            setDone(() => resolve);
            setOpen(true);
          }),
    [known],
  );
  const finish = (ok: boolean) => {
    if (ok) {
      try {
        localStorage.setItem(KEY, '1');
      } catch {
        /* not kept */
      }
      listeners.forEach((l) => l());
    }
    setOpen(false);
    done?.(ok);
    setDone(null);
  };
  const modal = (
    <Modal
      open={open}
      onOpenChange={(o) => !o && finish(false)}
      title="This one uses real money"
      description="Prediction markets are run by Panta on Solana, in USDC. EarnDuel’s duels stay paper money; the markets on them do not."
      actions={
        <>
          <Button variant="primary" onClick={() => finish(true)}>
            I understand
          </Button>
          <Button variant="secondary" onClick={() => finish(false)}>
            Cancel
          </Button>
        </>
      }
    >
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[14px] text-ink-300">
        <li>You must be 18 or over, and this must be allowed where you are.</li>
        <li>You can lose everything you put in. Nothing here is advice.</li>
        <li>A bet is held until the market resolves; it can’t be sold back through EarnDuel.</li>
        <li>
          People in a duel can’t make or bet on its markets, but nobody can stop them using panta.market directly.
        </li>
      </ul>
    </Modal>
  );
  return { ask, modal };
}
