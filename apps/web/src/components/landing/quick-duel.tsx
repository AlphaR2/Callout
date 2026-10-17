'use client';
// Quick duel: no account. A name and a round length make a 1-on-1 Paper room; the starter lands on their own pass with the
// opponent's link to send. Practice only (the server never scores it).
import { Swords } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';

/** Start a duel and go to the starter's pass. Shared by the landing box and the Rematch button. */
export async function startDuel(name: string, roundMin: 5 | 10): Promise<string> {
  const out = await data(api.createDuel({ body: { name, roundMin } }), 201);
  return `/pass/${encodeURIComponent(out.pass)}`;
}

const NAME_KEY = 'ed.duel.name';
export const rememberedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
};
export const rememberName = (n: string) => {
  try {
    localStorage.setItem(NAME_KEY, n);
  } catch {
    /* private window: fine */
  }
};

export function QuickDuel() {
  const router = useRouter();
  const [name, setName] = useState(rememberedName);
  const [round, setRound] = useState<'5' | '10'>('5');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast.error('Your name', 'Type the name your opponent will see.');
    setBusy(true);
    try {
      rememberName(n);
      router.push(await startDuel(n, round === '10' ? 10 : 5));
    } catch (err) {
      toast.error('Could not start the duel', messageOf(err));
      setBusy(false);
    }
  }
  /* the guest box's twin (landing.tsx, For guests): the same card, the words on the left and the form on the right */
  return (
    <form
      onSubmit={go}
      aria-labelledby="quick-duel"
      className="grid items-center gap-8 rounded-[24px] border border-ink-700 bg-ink-900/60 p-7 sm:p-10 lg:grid-cols-[1fr_1.1fr]"
    >
      <div className="flex flex-col gap-3">
        <span className="flex items-center gap-2">
          <Swords className="size-4 text-ink-300" aria-hidden />
          <span className="ed-label-mono text-ink-300">Quick duel · no account needed</span>
        </span>
        <h2 id="quick-duel" className="font-display text-[clamp(24px,3vw,32px)] leading-tight font-bold tracking-tight">
          Challenge anyone to a 1-on-1.
        </h2>
        <p className="text-[16px] leading-relaxed text-ink-300">
          Send the link, trade the live market with paper money, see who wins. Practice only: it does not count on the
          leaderboard.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <TextField
            label="Your name"
            value={name}
            maxLength={40}
            autoComplete="nickname"
            placeholder="The name your opponent sees"
            onChange={(e) => setName(e.target.value)}
            fieldClassName="sm:flex-1"
          />
          <div className="flex flex-col gap-2">
            <span className="ed-label-mono text-ink-300">Round</span>
            <Segmented
              label="Round length"
              value={round}
              onChange={setRound}
              options={[
                { value: '5', label: '5 min' },
                { value: '10', label: '10 min' },
              ]}
            />
          </div>
        </div>
        <Button type="submit" variant="primary" size="lg" loading={busy} className="sm:self-end">
          Start a duel
        </Button>
      </div>
    </form>
  );
}
