'use client';
// /x/new: call someone out. Who (one to three handles), how long, when (now, or a time they can accept; one to one can offer
// up to three), and a line of trash talk. The server decides who may be called out and says why not; this page sends it.
import { X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { CALLOUT } from '@earnduel/contract';
import { AccountShell, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { api, data, messageOf } from '@/lib/api';
import { fromLocalInput, localInputAhead } from '@/lib/when';

export function NewCallout() {
  return (
    <SignedIn next="/x/new" ready>
      {() => (
        <AccountShell
          wide
          kicker="Callout"
          title="Call someone out"
          lead="A duel on paper money, in public. They answer, and the room is made when they accept."
        >
          <Form />
        </AccountShell>
      )}
    </SignedIn>
  );
}

const HANDLE = /^[a-z0-9_]{3,20}$/;

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const first = (params.get('to') ?? '').toLowerCase().replace(/^@/, '');
  const [to, setTo] = useState<string[]>(HANDLE.test(first) ? [first] : []);
  const [draft, setDraft] = useState('');
  const [roundMin, setRoundMin] = useState<number>(10);
  const [mode, setMode] = useState<'now' | 'at'>('now');
  const [times, setTimes] = useState<string[]>([localInputAhead(2), '', '']);
  const [trash, setTrash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const several = to.length > 1;
  const slots = times.map(fromLocalInput).filter((t): t is number => t != null);
  const add = () => {
    const h = draft.trim().toLowerCase().replace(/^@/, '');
    if (!h) return;
    if (!HANDLE.test(h)) return setError('A handle is 3 to 20 lower-case letters, digits or _.');
    if (to.includes(h)) return setDraft('');
    if (to.length >= CALLOUT.maxInvitees) return setError(`At most ${CALLOUT.maxInvitees} people.`);
    setError(null);
    setTo([...to, h]);
    setDraft('');
  };
  const ready = to.length > 0 && (mode === 'now' || (several ? slots.length >= 1 : slots.length >= 1));

  async function send() {
    setError(null);
    setBusy(true);
    try {
      const handles =
        draft.trim() && HANDLE.test(draft.trim().toLowerCase().replace(/^@/, ''))
          ? [...to, draft.trim().toLowerCase().replace(/^@/, '')]
          : to;
      const out = await data(
        api.createCallout({
          body: {
            to: handles,
            roundMin,
            when: mode === 'now' ? { mode: 'now' } : { mode: 'at', slots: several ? slots.slice(0, 1) : slots },
            ...(trash.trim() ? { trash: trash.trim() } : {}),
          },
        }),
        200,
      );
      router.push(`/x/${out.id}`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <TextField
          label="Who"
          aside={`up to ${CALLOUT.maxInvitees}`}
          placeholder="@handle"
          autoCapitalize="none"
          spellCheck={false}
          value={draft}
          hint="People you follow, who follow you, or who take callouts from anyone."
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
        {to.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="People you are calling out">
            {to.map((h) => (
              <li
                key={h}
                className="inline-flex h-9 items-center gap-1.5 rounded-pill border border-ink-700 pr-1 pl-3.5 text-[14px] font-semibold"
              >
                @{h}
                <button
                  type="button"
                  aria-label={`Remove @${h}`}
                  onClick={() => setTo(to.filter((x) => x !== h))}
                  className="grid size-7 place-items-center rounded-full text-ink-300 hover:bg-ink-800 hover:text-paper"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="ed-label-mono text-ink-300">Round</span>
        <Segmented
          label="Round length"
          value={String(roundMin)}
          onChange={(v) => setRoundMin(Number(v))}
          options={CALLOUT.roundMin.map((m) => ({ value: String(m), label: `${m} min` }))}
        />
      </div>

      <div className="flex flex-col gap-3">
        <span className="ed-label-mono text-ink-300">When</span>
        <Segmented
          label="When"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'now', label: 'Now', hint: 'As soon as they accept' },
            { value: 'at', label: 'At a time' },
          ]}
        />
        {mode === 'at' && (
          <div className="flex flex-col gap-3">
            {(several ? times.slice(0, 1) : times).map((t, i) => (
              <TextField
                key={i}
                type="datetime-local"
                label={several ? 'Time' : `Time ${i + 1}`}
                aside={i ? 'optional' : undefined}
                value={t}
                min={localInputAhead(0.25)}
                hint={
                  i === 0
                    ? several
                      ? 'A callout to several people takes one time. In your own time zone.'
                      : 'In your own time zone. Offer more than one and they pick.'
                    : undefined
                }
                onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
              />
            ))}
          </div>
        )}
      </div>

      <TextAreaField
        label="Trash talk"
        aside={`${trash.length}/${CALLOUT.trashMax} · optional`}
        maxLength={CALLOUT.trashMax}
        rows={2}
        placeholder="Keep it friendly. No links or contact details."
        value={trash}
        onChange={(e) => setTrash(e.target.value)}
      />

      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!ready && !draft.trim()}
          onClick={() => void send()}
        >
          Send the callout
        </Button>
        <Button asChild variant="ghost" size="lg">
          <Link href="/home">Back</Link>
        </Button>
      </div>
    </div>
  );
}
