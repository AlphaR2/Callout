'use client';
// What a host sees of a pass: its state in words, its seat on the grid, and the pass itself (card, email, a link to copy).
// The pass never prints its web address: the code on it carries the link.
import { Copy } from 'lucide-react';
import type { Pass, Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Facts, Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { useInviteCardQuery } from '@/store/api';
import { cn } from '@/lib/cn';

/** The pass's place in its journey, in words and a tone. */
export function passState(p: Pass): { label: string; tone: Tone; detail?: string } {
  if (p.status === 'revoked') return { label: 'Cancelled', tone: 'neutral' };
  if (p.left) return { label: 'Left', tone: 'short' };
  if (p.status === 'ready') {
    if (p.admit?.state === 'admitted') return { label: 'Let in', tone: 'long' };
    if (p.admit?.state === 'sentback')
      return { label: 'Sent back', tone: 'short', ...(p.admit.why ? { detail: p.admit.why } : {}) };
    return { label: 'At the door', tone: 'amber' };
  }
  if (p.status === 'joined') return { label: 'Seated', tone: 'signal' };
  if (p.status === 'accepted') return { label: 'Accepted', tone: 'signal' };
  if (p.status === 'opened') return { label: 'Opened', tone: 'signal' };
  return { label: 'Sent', tone: 'neutral' };
}

/** How the pass email went, for the host. */
export function mailState(p: Pass): string | null {
  if (!p.mail) return null;
  switch (p.mail.status) {
    case 'queued':
      return 'Email on its way';
    case 'sent':
      return 'Emailed';
    case 'outbox':
      return 'In the dev outbox (not sent)';
    case 'not_configured':
      return 'Email is not set up on this server: send the link yourself';
    case 'failed':
      return 'Email failed' + (p.mail.why ? `: ${p.mail.why}` : '');
  }
}

export const passLink = (token: string) =>
  `${typeof window === 'undefined' ? '' : window.location.origin}/pass/${encodeURIComponent(token)}`;

interface Slot {
  code: string;
  who: string;
  state: { label: string; tone: Tone };
  pass?: Pass;
  host?: boolean;
}
/** Every seat of the field: the host's (when they play), each pass, then the open seats. */
export function slotsOf(room: Room): Slot[] {
  const slots: Slot[] = [];
  if (room.hostPlays)
    slots.push({ code: 'C-01', who: 'You · host', state: { label: 'Ready', tone: 'volt' }, host: true });
  const live = room.passes
    .filter((p) => p.status !== 'revoked')
    .sort((a, b) => (a.seat ?? '').localeCompare(b.seat ?? ''));
  for (const p of live) slots.push({ code: p.seat ?? '—', who: p.name, state: passState(p), pass: p });
  while (slots.length < room.size)
    slots.push({ code: '—', who: 'Open seat', state: { label: 'No pass yet', tone: 'neutral' } });
  return slots;
}

/** The pass as the invitee will see it: the boarding pass the server draws from the room's facts. */
export function BoardingPass({ token, className }: { token: string; className?: string }) {
  const q = useInviteCardQuery(token);
  if (q.isLoading) return <Skeleton className={cn('aspect-[1650/600] w-full', className)} />;
  if (!q.data) return null;
  return (
    <div
      role="img"
      aria-label="Boarding pass"
      className={cn('w-full overflow-hidden rounded-xl [&>svg]:h-auto [&>svg]:w-full', className)}
      // drawn by our own server from the room's facts; every text in it is escaped there
      dangerouslySetInnerHTML={{ __html: q.data.svg }}
    />
  );
}

export function PassDetail({ pass }: { pass: Pass }) {
  const st = passState(pass);
  const link = pass.token ? passLink(pass.token) : null;
  const mail = mailState(pass);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={st.tone} dot>
          {st.label}
        </Pill>
        {pass.seat && <Pill>Seat {pass.seat}</Pill>}
      </div>
      {st.detail && <p className="text-[14px] text-ink-300">You told them: “{st.detail}”</p>}
      {pass.token && <BoardingPass token={pass.token} />}
      {link && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-500">The code on the pass opens their seat. To send it as a message:</p>
          <Button
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                toast.ok(`Link copied · ${pass.name}`);
              } catch {
                toast.error('Could not copy', 'Your browser did not allow it. Try again.');
              }
            }}
          >
            <Copy className="size-4" aria-hidden /> Copy link
          </Button>
        </div>
      )}
      <Facts
        rows={[
          ['Contact', pass.contact ?? 'None given'],
          ['Email', mail ?? (pass.contact ? 'Not an email address' : 'No email')],
          [
            'Devices',
            pass.devices
              ? `${pass.devices.camera ? 'Camera' : 'No camera'} · ${pass.devices.mic ? 'mic' : 'no mic'}`
              : 'Not checked yet',
          ],
        ]}
      />
    </div>
  );
}
