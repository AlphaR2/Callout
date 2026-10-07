'use client';
// Step 2 · The passes: who is invited and where each one is, sending one pass or many, and each pass itself.
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { showPlan, type Pass } from '@earnduel/contract';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { Modal, Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, bearer, data, messageOf } from '@/lib/api';
import { fieldText, formatName, timeIn, until } from '@/lib/format';
import { ContestFrame, Section } from './contest-frame';
import { useHostRoom } from './host-room';
import { PassDetail, SeatGrid, mailState, passLink, passState } from './pass-bits';

export function PassesStep() {
  const router = useRouter();
  const { room, token, refresh } = useHostRoom();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [many, setMany] = useState(false);
  const [revoking, setRevoking] = useState<Pass | null>(null);

  const live = room.passes.filter((p) => p.status !== 'revoked');
  const places = room.size - (room.hostPlays ? 1 : 0);
  const left = places - live.length;
  const seated =
    live.filter((p) => ['joined', 'ready'].includes(p.status) && !p.left).length + (room.hostPlays ? 1 : 0);
  const open = room.passes.find((p) => p.id === openId) ?? null;
  const plan = useMemo(() => showPlan(room.size, room.drum), [room.size, room.drum]);
  const first = plan.rounds[0]!;
  const started = !['draft', 'doors'].includes(room.state);

  async function invite(n: string, c: string) {
    return data(
      api.invite({
        params: { id: room.id },
        body: { name: n, ...(c ? { contact: c } : {}) },
        extraHeaders: bearer(token),
      }),
      201,
    );
  }
  async function send() {
    setErr(null);
    if (!name.trim()) return setErr('Type the invitee’s name.');
    setBusy(true);
    try {
      const out = await invite(name.trim(), contact.trim());
      setName('');
      setContact('');
      toast.ok(
        `Pass sent · ${out.pass.name}`,
        out.pass.mail ? 'The email is on its way. The link is also below.' : 'Copy the link and send it to them.',
      );
      await refresh();
      setOpenId(out.pass.id);
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(p: Pass) {
    try {
      await data(api.revoke({ params: { id: room.id, pass: p.id }, body: {}, extraHeaders: bearer(token) }), 200);
      toast.info(`${p.name}’s pass is cancelled`, 'The link no longer opens and the seat is free again.');
      setRevoking(null);
      setOpenId(null);
      await refresh();
    } catch (e) {
      toast.error('Could not cancel the pass', messageOf(e));
    }
  }

  return (
    <ContestFrame
      kicker={`${room.name} · ${formatName(room.play)} · ${fieldText(room.size)}`}
      step="passes"
      roomId={room.id}
      exit={{ href: `/host/${room.id}`, label: 'Console' }}
      side={
        <>
          <Eyebrow>Preview · the opening title on air</Eyebrow>
          <TitleCard
            room={room.name}
            round={first.name}
            meta={`Round 1 of ${first.of} · ${first.seats} → ${first.keep} · ${room.drum.roundMin} min · ${formatName(room.play).toUpperCase()}`}
            sponsor={room.sponsor?.name ?? null}
          />
          <p className="ed-label-mono text-ink-300">
            {room.timing.mode === 'at' && room.timing.at
              ? `At ${timeIn(room.timing.at, room.tz)} · ${until(room.timing.at)}`
              : 'Now · the doors open when you go live'}
          </p>
        </>
      }
      actions={
        <>
          <Button variant="ghost" onClick={() => router.push(`/host/${room.id}/settings`)}>
            Settings
          </Button>
          <div className="flex items-center gap-3">
            <span className="hidden text-[14px] text-ink-500 sm:inline">
              {left > 0
                ? `${left} seat${left === 1 ? '' : 's'} to fill · open seats never block Go live`
                : 'Every seat has a pass'}
            </span>
            <Button variant="primary" size="lg" onClick={() => router.push(`/host/${room.id}/go-live`)}>
              Next: Go live
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Eyebrow>2 of 3 · The passes</Eyebrow>
        <h1 className="ed-display-l text-[34px] sm:text-[40px]">
          Joined {seated} of {room.size}
        </h1>
        <p className="text-ink-300">
          {live.length === 0 ? 'No passes out yet' : `${live.length} pass${live.length === 1 ? '' : 'es'} out`} ·{' '}
          {left > 0 ? `${left} seat${left === 1 ? '' : 's'} to fill` : 'the room is full'}
        </p>
      </div>

      <SeatGrid room={room} onOpen={(p) => setOpenId(p.id)} />

      {started ? (
        <Notice title="The show has started">
          Nobody new can join now. Passes still open the watch view of the show for those who were not let in.
        </Notice>
      ) : left > 0 ? (
        <Section title="Send a pass" hint="each pass opens one seat; its link is the invitee’s alone" id="send">
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <TextField
              label="Name"
              maxLength={48}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ada Okafor"
            />
            <TextField
              label="Email or phone"
              aside="optional"
              autoComplete="off"
              inputMode="email"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="An email gets the pass by email"
            />
            <Button type="submit" variant="primary" size="lg" loading={busy}>
              Send pass
            </Button>
          </form>
          {err && (
            <p role="alert" className="text-[14px] text-short">
              {err}
            </p>
          )}
          <div>
            <Button variant="ghost" size="sm" onClick={() => setMany(true)}>
              Send several at once
            </Button>
          </div>
        </Section>
      ) : (
        <Notice tone="ok" title="Every seat has a pass">
          Cancel a pass to free its seat for someone else.
        </Notice>
      )}

      {live.length > 0 && (
        <Section title="The passes" id="pass-list">
          <ul className="divide-y divide-ink-700 rounded-card border border-ink-700 bg-ink-900">
            {live.map((p) => {
              const st = passState(p);
              const mail = mailState(p);
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[13px] text-ink-500">{p.seat}</span>
                      <span className="truncate font-semibold text-paper">{p.name}</span>
                    </span>
                    <span className="text-[13px] text-ink-500">
                      {st.label}
                      {mail ? ` · ${mail}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CopyLinkButton token={p.token} name={p.name} />
                    <Button size="sm" onClick={() => setOpenId(p.id)}>
                      Open
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Sheet
        open={!!open}
        onOpenChange={(o) => !o && setOpenId(null)}
        kicker={open?.seat ? `Seat ${open.seat}` : 'Pass'}
        title={open?.name ?? ''}
        footer={
          open && open.status !== 'revoked' && !started ? (
            <Button variant="danger" onClick={() => setRevoking(open)}>
              Cancel this pass
            </Button>
          ) : undefined
        }
      >
        {open && <PassDetail pass={open} room={room} />}
      </Sheet>

      <InviteMany open={many} onOpenChange={setMany} places={left} invite={invite} done={refresh} />

      <Modal
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Cancel ${revoking?.name ?? ''}’s pass?`}
        description="Their link stops working and the seat is free again. You can send a new pass to someone else."
        actions={
          <>
            <Button variant="ghost" onClick={() => setRevoking(null)}>
              Keep the pass
            </Button>
            <Button variant="danger" onClick={() => revoking && revoke(revoking)}>
              Cancel the pass
            </Button>
          </>
        }
      />
    </ContestFrame>
  );
}

function CopyLinkButton({ token, name }: { token?: string | undefined; name: string }) {
  if (!token) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(passLink(token));
          toast.ok(`Link copied · ${name}`);
        } catch {
          toast.error('Could not copy', 'Open the pass and copy the link from there.');
        }
      }}
    >
      Copy link
    </Button>
  );
}

/** Several passes at once: one invitee per line, "Name, email or phone". */
function InviteMany({
  open,
  onOpenChange,
  places,
  invite,
  done,
}: {
  open: boolean;
  onOpenChange(o: boolean): void;
  places: number;
  invite(name: string, contact: string): Promise<unknown>;
  done(): Promise<void>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const rows = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [n, ...rest] = l.split(',');
      return { name: (n ?? '').trim(), contact: rest.join(',').trim() };
    })
    .filter((r) => r.name);
  async function go() {
    setBusy(true);
    const out: string[] = [];
    let sent = 0;
    for (const r of rows.slice(0, places)) {
      try {
        await invite(r.name, r.contact);
        sent++;
      } catch (e) {
        out.push(`${r.name}: ${e instanceof ApiFailure ? e.message : 'not sent'}`);
      }
    }
    if (rows.length > places)
      out.push(`${rows.length - places} not sent: the room has ${places} seat${places === 1 ? '' : 's'} left.`);
    setReport(out);
    setBusy(false);
    await done();
    if (sent) toast.ok(`${sent} pass${sent === 1 ? '' : 'es'} sent`);
    if (!out.length) {
      setText('');
      onOpenChange(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      kicker="Passes"
      title="Send several at once"
      description={`One invitee per line: a name, then a comma and an email or phone if you have one. ${places} seat${places === 1 ? '' : 's'} left.`}
      footer={
        <Button variant="primary" block loading={busy} disabled={!rows.length} onClick={go}>
          {rows.length
            ? `Send ${Math.min(rows.length, places)} pass${Math.min(rows.length, places) === 1 ? '' : 'es'}`
            : 'Send passes'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextAreaField
          label="Invitees"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Ada Okafor, ada@example.com\nBen Ruiz, +234 801 234 5678\nMaya Chen'}
        />
        {report.length > 0 && (
          <Notice tone="warn" title="Some passes were not sent">
            <ul className="list-disc pl-5">
              {report.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Notice>
        )}
      </div>
    </Sheet>
  );
}
