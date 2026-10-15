'use client';
// /u/<handle>: a person's public page. A public profile shows who they are, how they rank, their record, badges and
// recent results; a private one shows the handle, the picture and the tier, and says it is private. The server decides
// which (a private profile comes back already cut down); this page draws what arrives. Follow and Share sit by the name.
import {
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  Flag,
  MoreHorizontal,
  Share2,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import type { PublicProfile } from '@earnduel/contract';
import { AccountChip, Avatar } from '@/components/account/shell';
import { KudosButton } from '@/components/community/kudos-button';
import { TierPill } from '@/components/leaderboard/tier';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField } from '@/components/ui/field';
import { Mark, Pill, Skeleton } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { API_URL, api, data, messageOf } from '@/lib/api';
import { fieldText, shortWhen, signedMoney } from '@/lib/format';
import { NETWORK, profileLink } from '@/lib/profile';
import { useAppDispatch } from '@/store';
import { rest, useMeQuery, useProfileQuery } from '@/store/api';

const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const VERIFIED = ['verified', 'verified_creator', 'partner'];

export function ProfileView({ handle }: { handle: string }) {
  const q = useProfileQuery(handle);
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <Mark size={28} />
          <span className="font-display text-[16px] font-bold tracking-tight">EarnDuel</span>
        </Link>
        <AccountChip />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 pt-4 pb-16 sm:px-8">
        {q.isLoading ? (
          <div className="flex flex-col gap-4" aria-busy aria-label="Loading the profile">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-28 rounded-card" />
          </div>
        ) : q.isError || !q.data ? (
          <NotFound
            handle={handle}
            missing={(q.error as { status?: number } | undefined)?.status === 404}
            retry={() => void q.refetch()}
          />
        ) : (
          <Profile p={q.data} />
        )}
      </main>
    </div>
  );
}

function NotFound({ handle, missing, retry }: { handle: string; missing: boolean; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-ink-700 p-6">
      <h1 className="font-display text-[28px] font-bold tracking-tight">
        {missing ? `No one is @${handle}` : 'This profile did not load'}
      </h1>
      <p className="text-[15px] text-ink-300">
        {missing
          ? 'Check the spelling of the address, or look the person up on the leaderboard.'
          : 'Try again in a moment.'}
      </p>
      {missing ? (
        <Button asChild size="sm">
          <Link href="/leaderboard">Leaderboard</Link>
        </Button>
      ) : (
        <Button size="sm" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

function Profile({ p }: { p: PublicProfile }) {
  const name = p.displayName ?? '@' + p.handle;
  const s = p.standing;
  const badges = s?.badges ?? [];
  const verified = badges.filter((b) => VERIFIED.includes(b.id));
  return (
    <>
      <section className="flex flex-col gap-5" aria-label="Profile">
        <div className="flex items-start gap-4 sm:gap-6">
          <Avatar name={name} image={p.image} size={96} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Eyebrow>{p.self ? 'Your profile' : p.private ? 'Private profile' : 'Trader'}</Eyebrow>
            <h1 className="flex flex-wrap items-center gap-x-2 font-display text-[clamp(28px,5vw,40px)] leading-[1.05] font-bold tracking-[-0.02em] break-words">
              {name}
              {verified.map((b) => (
                <span key={b.id} title={b.label} className="text-signal">
                  <BadgeCheck className="size-6" aria-label={b.label} />
                </span>
              ))}
            </h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink-300">
              <span>@{p.handle}</span>
              <TierPill tier={p.tier} />
              {p.followers != null && (
                <span>
                  <b className="text-paper">{num.format(p.followers)}</b> follower{p.followers === 1 ? '' : 's'} ·{' '}
                  <b className="text-paper">{num.format(p.following ?? 0)}</b> following
                </span>
              )}
            </p>
          </div>
        </div>

        {p.self && p.private && (
          <p className="rounded-card border border-ink-700 bg-ink-900/70 p-4 text-[14px] text-ink-300">
            Your profile is private: this is what only you see. Others see your handle, picture and tier. You can change
            that in{' '}
            <Link href="/me/settings" className="text-signal underline-offset-2 hover:underline">
              settings
            </Link>
            .
          </p>
        )}
        {p.bio && <p className="max-w-xl text-[16px] leading-relaxed">{p.bio}</p>}
        <Links p={p} />
        {p.tags.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Interests">
            {p.tags.map((t) => (
              <li key={t.id}>
                <Pill>{t.label}</Pill>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {p.self ? (
            <Button asChild variant="secondary" size="md">
              <Link href="/me/settings">Edit profile</Link>
            </Button>
          ) : (
            <>
              <FollowButton p={p} />
              <Button asChild variant="secondary" size="md">
                <Link href={`/x/new?to=${p.handle}`}>
                  <Swords className="size-4" aria-hidden /> Call out
                </Link>
              </Button>
            </>
          )}
          <ShareMenu p={p} />
          {!p.self && <MoreMenu p={p} />}
        </div>
      </section>

      {p.private && !p.self ? (
        <p className="rounded-card border border-dashed border-ink-700 p-5 text-[15px] text-ink-300">
          This profile is private. It can still be found on the leaderboard under its handle.
        </p>
      ) : s ? (
        <Stats p={p} />
      ) : null}
    </>
  );
}

function Links({ p }: { p: PublicProfile }) {
  const set = NETWORK.filter((n) => p.links[n.key]);
  if (!set.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Links">
      {set.map((n) => (
        <li key={n.key}>
          <a
            href={n.url(p.links[n.key]!.replace(/^@/, ''))}
            target="_blank"
            rel="noreferrer noopener nofollow"
            className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-ink-700 px-3 text-[13px] font-semibold text-ink-300 hover:border-ink-500 hover:text-paper"
          >
            {n.label} <ExternalLink className="size-3" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

function FollowButton({ p }: { p: PublicProfile }) {
  const me = useMeQuery();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const signedIn = !!me.data;
  async function toggle() {
    if (!signedIn) return router.push('/signin?next=' + encodeURIComponent('/u/' + p.handle));
    setBusy(true);
    try {
      const params = { handle: p.handle };
      if (p.viewerFollows) await data(api.unfollow({ params, body: {} }), 200);
      else await data(api.follow({ params, body: {} }), 200);
      dispatch(rest.util.invalidateTags([{ type: 'Profile', id: p.handle }, 'Profile']));
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant={p.viewerFollows ? 'secondary' : 'primary'}
      size="md"
      loading={busy}
      onClick={() => void toggle()}
      aria-pressed={p.viewerFollows}
    >
      {p.viewerFollows ? (
        <>
          <UserCheck className="size-4" aria-hidden /> Following
        </>
      ) : (
        <>
          <UserPlus className="size-4" aria-hidden /> Follow
        </>
      )}
    </Button>
  );
}

function ShareMenu({ p }: { p: PublicProfile }) {
  const me = useMeQuery();
  const [copied, setCopied] = useState(false);
  const link = () => profileLink(window.location.origin, p.handle, me.data?.profile.handle ?? undefined);
  const text = `${p.displayName ?? '@' + p.handle} on EarnDuel`;
  const item =
    'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800';
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy', 'Copy the address from the bar instead.');
    }
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" size="md">
          <Share2 className="size-4" aria-hidden /> Share
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="ed-fade z-[var(--ed-z-modal)] w-60 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
        >
          <DropdownMenu.Item className={item} onSelect={(e) => (e.preventDefault(), void copy())}>
            {copied ? (
              <Check className="size-4 text-long" aria-hidden />
            ) : (
              <Copy className="size-4 text-ink-300" aria-hidden />
            )}
            {copied ? 'Copied' : 'Copy link'}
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
          <DropdownMenu.Separator className="my-1 h-px bg-ink-700" />
          <DropdownMenu.Item
            className={item}
            onSelect={() => open(`${API_URL}/v1/users/${p.handle}/card.png?size=wide`)}
          >
            Open the card (link size)
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={item}
            onSelect={() => open(`${API_URL}/v1/users/${p.handle}/card.png?size=story`)}
          >
            Open the card (story size)
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** block or report: a signed-out visitor is sent to sign in first */
function MoreMenu({ p }: { p: PublicProfile }) {
  const me = useMeQuery();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [report, setReport] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const item =
    'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800';
  const needSignIn = () => router.push('/signin?next=' + encodeURIComponent('/u/' + p.handle));
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="md" aria-label="More">
            <MoreHorizontal className="size-5" aria-hidden />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={8}
            className="ed-fade z-[var(--ed-z-modal)] w-56 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
          >
            <DropdownMenu.Item className={item} onSelect={() => (me.data ? setReport(true) : needSignIn())}>
              <Flag className="size-4 text-ink-300" aria-hidden /> Report this profile
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              onSelect={() => {
                if (!me.data) return needSignIn();
                void data(api.block({ params: { handle: p.handle }, body: {} }), 200)
                  .then(() => {
                    dispatch(rest.util.invalidateTags(['Profile', 'Callouts']));
                    toast.ok(`Blocked @${p.handle}`, 'They cannot call you out, and neither of you follows the other.');
                  })
                  .catch((e) => toast.error('Not done', messageOf(e)));
              }}
            >
              Block @{p.handle}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Modal
        open={report}
        onOpenChange={setReport}
        title={`Report @${p.handle}`}
        description="Tell the operator what is wrong with this profile: the name, bio, picture or behaviour."
        actions={
          <>
            <Button variant="ghost" onClick={() => setReport(false)}>
              Back
            </Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={why.trim().length < 3}
              onClick={() => {
                setBusy(true);
                void data(api.reportProfile({ params: { handle: p.handle }, body: { why: why.trim() } }), 200)
                  .then(() => {
                    toast.ok('Reported', 'Thank you.');
                    setReport(false);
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

function Stats({ p }: { p: PublicProfile }) {
  const s = p.standing!;
  const played = s.record.contests > 0;
  return (
    <>
      <section aria-label="Standing" className="flex flex-col gap-4">
        <Eyebrow as="h2" tone="muted">
          Standing
        </Eyebrow>
        {played ? (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Rating">
              {s.rating.onBoard ? num.format(s.rating.score!) : 'Unrated'}
              {!s.rating.onBoard && (
                <span className="block text-[12px] font-normal text-ink-500">
                  {s.rating.needed - s.rating.rated} more to join the board
                </span>
              )}
            </Tile>
            <Tile label="Board place">{s.rating.rank ? `#${s.rating.rank}` : '–'}</Tile>
            <Tile label={s.season.label}>
              {num.format(s.points.total)} pts
              {s.points.rank && (
                <span className="block text-[12px] font-normal text-ink-500">#{s.points.rank} this season</span>
              )}
            </Tile>
            <Tile label="Record">
              {s.record.wins} win{s.record.wins === 1 ? '' : 's'}
              <span className="block text-[12px] font-normal text-ink-500">
                {s.record.contests} contest{s.record.contests === 1 ? '' : 's'}
                {s.record.podiums ? ` · ${s.record.podiums} podium${s.record.podiums === 1 ? '' : 's'}` : ''}
              </span>
            </Tile>
          </dl>
        ) : (
          <p className="rounded-card border border-dashed border-ink-700 p-5 text-[15px] text-ink-300">
            {p.self ? 'Your' : 'Their'} record starts with {p.self ? 'your' : 'their'} first contest.
          </p>
        )}
      </section>

      {s.stats && (
        <section aria-label="How they trade" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            How {p.self ? 'you' : 'they'} trade · {s.stats.rounds} round{s.stats.rounds === 1 ? '' : 's'}
          </Eyebrow>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Average return">
              {s.stats.avgRetPct > 0 ? '+' : ''}
              {s.stats.avgRetPct}%
            </Tile>
            <Tile label="Winning closes">{s.stats.winRate != null ? `${s.stats.winRate}%` : '–'}</Tile>
            <Tile label="Average fall">{s.stats.avgMaxDdPct}%</Tile>
            <Tile label="Locks hit">{s.stats.locks}</Tile>
          </dl>
          <p className="text-[12px] text-ink-500">
            Return is on the starting balance. Fall is the deepest drop from the peak in a round, open trades counted.
          </p>
        </section>
      )}

      {s.badges.length > 0 && (
        <section aria-label="Badges" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            Badges
          </Eyebrow>
          <ul className="flex flex-wrap gap-2">
            {s.badges.map((b) => (
              <li
                key={b.id}
                title={b.blurb}
                className="inline-flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-900/70 px-3 py-2 text-[14px] font-semibold"
              >
                <Trophy className="size-4 text-volt" aria-hidden /> {b.label}
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.results.length > 0 && (
        <section aria-label="Results" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            Recent results
          </Eyebrow>
          <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
            {s.results.map((r) => (
              <li key={r.room} className="flex items-center gap-2 border-b border-ink-800 pr-3 last:border-b-0 sm:pr-5">
                <Link
                  href={r.watch}
                  className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3 transition-colors hover:bg-ink-800/60 sm:px-5"
                >
                  <span className="w-12 shrink-0 font-mono text-[15px] font-semibold tabular-nums">
                    {r.dq ? 'DQ' : ordinal(r.finish)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{r.name}</span>
                    <span className="truncate text-[13px] text-ink-500">
                      of {r.players} · {fieldText(r.players)} · {shortWhen(r.at)}
                      {r.voided && ' · removed from the scoring'}
                    </span>
                  </span>
                  <span className={`font-mono text-[14px] tabular-nums ${r.net < 0 ? 'text-short' : 'text-long'}`}>
                    {signedMoney(r.net)}
                  </span>
                </Link>
                {r.mode !== 'solo' && r.players > 1 && !r.voided && (
                  <KudosButton
                    room={r.room}
                    handle={p.handle}
                    count={r.kudos.count}
                    gave={r.kudos.gave}
                    can={!p.self && !r.dq}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-ink-700 bg-ink-900/70 p-4">
      <dt className="ed-label-mono text-ink-500">{label}</dt>
      <dd className="text-[18px] leading-tight font-semibold">{children}</dd>
    </div>
  );
}

const ordinal = (n: number) => {
  const v = n % 100;
  return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][v] ?? 'th');
};
