'use client';
// /x/<callout>: one callout, for anyone with the link. It says who called out whom, the format and when; the person called
// out answers here (accept or decline); the challenger opens the console and
// can cancel; players take their seat with their pass; once it is over the page is the result, with a rematch. Everything
// shown, and every button, is what the server says this viewer may do (`viewer`); this page only draws it.
import { Check, Copy, Flag, ImageDown, Share2, Swords, Tv } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useState } from 'react';
import type { CalloutView } from '@earnduel/contract';
import { AppHeader, Avatar } from '@/components/account/shell';
import { BackToDashboard } from '@/components/account/back-to-dashboard';
import { OpenConsole } from '@/components/account/open-console';
import { ShowMarkets } from '@/components/markets/show-markets';
import { TierPill } from '@/components/leaderboard/tier';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField } from '@/components/ui/field';
import { Notice, Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { API_URL, api, data, messageOf } from '@/lib/api';
import { relative, whenText } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest, useCalloutQuery, useMeQuery } from '@/store/api';
import { withRef } from '@/lib/attribution';

const STATE: Record<CalloutView['state'], { label: string; tone: Tone }> = {
  open: { label: 'Waiting for an answer', tone: 'amber' },
  accepted: { label: 'Accepted', tone: 'signal' },
  live: { label: 'On air', tone: 'short' },
  done: { label: 'Finished', tone: 'neutral' },
  declined: { label: 'Declined', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },
};
const PLAYER: Record<CalloutView['players'][number]['state'], string> = {
  invited: 'Invited',
  accepted: 'In',
  declined: 'Declined',
  played: 'Played',
  no_show: 'Did not come',
};

export function CalloutPage({ id }: { id: string }) {
  const q = useCalloutQuery(id, { pollingInterval: 15_000 });
  const router = useRouter();
  /* a callout that has its room is played on the bout's own pages (Daniel, 29 Nov 2026): the host's console, a player's
     pass, or the watch page. One still waiting for an answer keeps this page (accept or decline is here). */
  const c = q.data;
  useEffect(() => {
    if (!c?.room) return;
    router.replace(c.viewer?.console ? `/host/${c.room.id}` : (c.viewer?.pass ?? c.room.watch));
  }, [c, router]);
  if (c?.room) return <main className="flex-1 bg-ink-950" aria-busy aria-label="Opening the bout" />;
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader />
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-4 pb-16 sm:px-8">
        <div>
          <BackToDashboard />
        </div>
        {q.isLoading ? (
          <div className="flex flex-col gap-4" aria-busy aria-label="Loading the callout">
            <Skeleton className="h-10 w-72" />
            <Skeleton className="h-40 rounded-card" />
          </div>
        ) : q.isError || !q.data ? (
          <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-ink-700 p-6">
            <h1 className="font-display text-[28px] font-bold tracking-tight">
              {(q.error as { status?: number } | undefined)?.status === 404
                ? 'No such callout'
                : 'This callout did not load'}
            </h1>
            <Button asChild size="sm">
              <Link href="/you">Back</Link>
            </Button>
          </div>
        ) : (
          <Callout c={q.data} />
        )}
      </main>
    </div>
  );
}

function Callout({ c }: { c: CalloutView }) {
  const chal = c.players.find((p) => p.challenger)!;
  const others = c.players.filter((p) => !p.challenger);
  const st = STATE[c.state];
  const over = ['done', 'declined', 'cancelled', 'expired'].includes(c.state);
  const time = c.startAt ? whenText(c.startAt) : 'As soon as it is accepted';
  return (
    <>
      <DuelPass c={c} />
      <section className="flex flex-col gap-4" aria-label="Callout">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={st.tone} dot={c.state === 'live'}>
            {st.label}
          </Pill>
          <Eyebrow tone="muted">
            {c.roundMin} min · {c.mode === 'hard' ? 'Hard' : 'Easy'} · Paper money{c.rematchOf && ' · rematch'}
          </Eyebrow>
          {c.broadcast && <Pill tone="signal">Broadcast live</Pill>}
        </div>
        <h1 className="font-display text-[clamp(24px,4vw,32px)] leading-[1.08] font-bold tracking-[-0.02em] break-words">
          {c.state === 'done' && c.result?.winner ? (
            <>@{c.result.winner} won</>
          ) : (
            <>
              @{chal.handle} called out {others.map((p) => '@' + p.handle).join(', ')}
            </>
          )}
        </h1>
        {!over && (
          <p className="flex flex-wrap items-center gap-x-3 text-[16px]">
            <Swords className="size-5 text-ink-300" aria-hidden />
            <span className="font-semibold">{time}</span>
            {c.startAt && <span className="text-ink-500">{relative(c.startAt)}</span>}
          </p>
        )}
        {c.state === 'done' && c.result && (
          <p className="text-[15px] text-ink-300">
            {c.result.noShows.length > 0 && <>{c.result.noShows.map((h) => '@' + h).join(', ')} did not play. </>}
            {c.result.endedAt && <>Finished {relative(c.result.endedAt)}.</>}
          </p>
        )}
        {c.record && (c.record.challenger > 0 || c.record.opponent > 0) && (
          <p className="text-[14px] text-ink-300">
            Head to head, @{chal.handle} <b className="text-paper">{c.record.challenger}</b> –{' '}
            <b className="text-paper">{c.record.opponent}</b> @{others[0]?.handle}
          </p>
        )}
      </section>

      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70" aria-label="Players">
        {c.players.map((p) => (
          <li key={p.handle} className="border-b border-ink-800 last:border-b-0">
            {/* the whole row opens the player's profile */}
            <Link
              href={`/u/${p.handle}`}
              className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ink-800/60 sm:px-5"
            >
              <Avatar name={p.displayName ?? p.handle} image={p.image} size={40} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold group-hover:underline">{p.displayName ?? '@' + p.handle}</span>
                <span className="truncate text-[13px] text-ink-500">
                  @{p.handle}
                  {p.challenger && ' · challenger'}
                </span>
              </span>
              <TierPill tier={p.tier} />
              <Pill
                tone={
                  p.state === 'played' || p.state === 'accepted'
                    ? 'long'
                    : p.state === 'declined' || p.state === 'no_show'
                      ? 'short'
                      : 'neutral'
                }
              >
                {PLAYER[p.state]}
              </Pill>
            </Link>
          </li>
        ))}
      </ul>

      <Actions c={c} />
      <ShareBar c={c} />
    </>
  );
}

/** The duel pass: the same picture a shared link shows, drawn by the server from the callout's facts. Asked again when
 *  the callout's state or result changes, so the page and the shared card always agree. */
function DuelPass({ c }: { c: CalloutView }) {
  const v = `${c.state}-${c.result?.winner ?? ''}`;
  const head =
    c.state === 'done' && c.result?.winner
      ? `@${c.result.winner} won the duel`
      : `@${c.players.find((p) => p.challenger)?.handle} called out ${c.players
          .filter((p) => !p.challenger)
          .map((p) => '@' + p.handle)
          .join(', ')}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${API_URL}/v1/callouts/${encodeURIComponent(c.id)}/card.png?v=${encodeURIComponent(v)}&art=2`}
      alt={`Duel pass: ${head}`}
      width={1200}
      height={630}
      className="ed-rise aspect-[1200/630] h-auto w-full rounded-xl bg-ink-900"
    />
  );
}

/* ---------------- what this viewer may do ---------------- */
function useRefresh(id: string) {
  const dispatch = useAppDispatch();
  return () => dispatch(rest.util.invalidateTags([{ type: 'Callouts', id }, 'Callouts', 'Notifications', 'Me']));
}

function Actions({ c }: { c: CalloutView }) {
  const v = c.viewer;
  const refresh = useRefresh(c.id);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (name: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(name);
    try {
      await fn();
      refresh();
      if (ok) toast.ok(ok);
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(null);
    }
  };
  const params = { id: c.id };

  if (!v.signedIn && !['done', 'declined', 'cancelled', 'expired'].includes(c.state))
    return (
      <Notice
        tone="info"
        title="Were you called out?"
        action={
          <Button asChild size="sm" variant="primary">
            <Link href={'/signin?next=' + encodeURIComponent('/x/' + c.id)}>Sign in</Link>
          </Button>
        }
      >
        Sign in to answer, or to take your seat.
      </Notice>
    );

  return (
    <section aria-label="Your move" className="flex flex-col gap-4">
      {v.canReply && c.state === 'open' && (
        <div className="flex flex-col gap-4 rounded-card border border-ink-500 bg-ink-900 p-5">
          <p className="font-semibold">You were called out. Are you in?</p>
          {c.broadcast && (
            <p className="text-[14px] text-ink-300">
              This battle will be broadcast live: your camera and voice are streamed publicly on its watch page, and a
              recording is kept.
            </p>
          )}
          <div className="flex flex-row-reverse flex-wrap gap-3 self-end">
            <Button
              variant="primary"
              size="lg"
              loading={busy === 'accept'}
              onClick={() =>
                void act(
                  'accept',
                  async () => data(api.replyCallout({ params, body: { kind: 'accept' } }), 200),
                  'You are in',
                )
              }
            >
              Accept
            </Button>
            <Button
              size="lg"
              loading={busy === 'decline'}
              onClick={() =>
                void act('decline', async () => data(api.replyCallout({ params, body: { kind: 'decline' } }), 200))
              }
            >
              Decline
            </Button>
          </div>
        </div>
      )}

      {c.state === 'open' && v.role === 'challenger' && (
        <Notice tone="info">Waiting for an answer. It expires {relative(c.expiresAt)}.</Notice>
      )}

      {v.pass && (
        <div className="flex flex-col gap-2 rounded-card border border-long/40 bg-long/[0.05] p-5">
          <p className="font-semibold">Take your seat</p>
          <p className="text-[14px] text-ink-300">
            Your pass is ready. Open it to set up your camera and join the room.
          </p>
          <div>
            <Button asChild variant="primary" size="lg">
              <Link href={v.pass}>Open my pass</Link>
            </Button>
          </div>
        </div>
      )}
      {v.console && c.room && <OpenConsole roomId={c.room.id} title="You host this duel" />}
      {c.room && ['accepted', 'live', 'done'].includes(c.state) && (
        <div>
          <Button asChild variant="secondary" size="md">
            <Link href={c.room.watch}>
              <Tv className="size-4" aria-hidden /> {c.state === 'done' ? 'See the show' : 'Watch'}
            </Link>
          </Button>
        </div>
      )}
      {c.room && ['accepted', 'live'].includes(c.state) && <ShowMarkets roomId={c.room.id} />}

      <div className="flex flex-row-reverse flex-wrap items-center gap-3">
        {v.canRematch && (
          <Button
            variant="primary"
            loading={busy === 'rematch'}
            onClick={() =>
              void act('rematch', async () => {
                const next = await data(api.rematchCallout({ params, body: {} }), 200);
                router.push(`/x/${next.id}`);
              })
            }
          >
            Rematch
          </Button>
        )}
        {v.canCancel && (
          <Button
            variant="ghost"
            loading={busy === 'cancel'}
            onClick={() =>
              void act('cancel', async () => data(api.cancelCallout({ params, body: {} }), 200), 'Cancelled')
            }
          >
            Cancel callout
          </Button>
        )}
        {v.canReport && <Report id={c.id} />}
      </div>
    </section>
  );
}

function Report({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Flag className="size-4" aria-hidden /> Report
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Report this callout"
        description="Tell the operator what is wrong: a name, harassment. They read every report."
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Back
            </Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={why.trim().length < 3}
              onClick={() => {
                setBusy(true);
                void data(api.reportCallout({ params: { id }, body: { why: why.trim() } }), 200)
                  .then(() => {
                    toast.ok('Reported', 'Thank you.');
                    setOpen(false);
                    setWhy('');
                  })
                  .catch((e) => toast.error('Not sent', messageOf(e)))
                  .finally(() => setBusy(false));
              }}
            >
              Send report
            </Button>
          </>
        }
      >
        <TextAreaField
          label="What happened"
          maxLength={300}
          rows={4}
          value={why}
          onChange={(e) => setWhy(e.target.value)}
        />
      </Modal>
    </>
  );
}

function ShareBar({ c }: { c: CalloutView }) {
  const [copied, setCopied] = useState(false);
  const mine = useMeQuery().data?.profile.handle;
  const link = () => withRef(`${window.location.origin}/x/${c.id}`, mine);
  const chal = c.players.find((p) => p.challenger)!;
  const others = c.players.filter((p) => !p.challenger).map((p) => '@' + p.handle);
  const text =
    c.state === 'done' && c.result?.winner
      ? `@${c.result.winner} won the duel on Callout`
      : `@${chal.handle} called out ${others.join(', ')} on Callout`;
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  /* the duel pass itself: on a phone, the share sheet with the picture attached (for apps that show no link preview);
     elsewhere, the picture saved to this device */
  async function shareImage() {
    try {
      const r = await fetch(`${API_URL}/v1/callouts/${encodeURIComponent(c.id)}/card.png`);
      if (!r.ok) throw new Error();
      const file = new File([await r.blob()], `earnduel-duel-${c.id}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: text + ' ' + link() });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.error('Could not share the card', 'Copy the link instead.');
    }
  }
  const item =
    'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800';
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ink-800 pt-5">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary">
            <Share2 className="size-4" aria-hidden /> Share
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            className="ed-fade z-[var(--ed-z-modal)] w-60 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
          >
            <DropdownMenu.Item
              className={item}
              onSelect={(e) => {
                e.preventDefault();
                void navigator.clipboard.writeText(link()).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
            >
              {copied ? (
                <Check className="size-4 text-long" aria-hidden />
              ) : (
                <Copy className="size-4 text-ink-300" aria-hidden />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={() => void shareImage()}>
              <ImageDown className="size-4 text-ink-300" aria-hidden /> Share the card image
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              onSelect={() =>
                open(
                  `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`,
                )
              }
            >
              Share on X
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              onSelect={() => open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link()}`)}`)}
            >
              Share on WhatsApp
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              onSelect={() =>
                open(`https://t.me/share/url?url=${encodeURIComponent(link())}&text=${encodeURIComponent(text)}`)
              }
            >
              Share on Telegram
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
