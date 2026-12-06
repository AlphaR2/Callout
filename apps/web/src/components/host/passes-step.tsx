'use client';
// Steps 2 and 3 of a contest · Passes: who gets a seat (several people on EarnDuel at once, or anyone by name), and each
// pass itself. Lobby: who is coming and who is at the door, to let in, send back or remove. Continue moves on: Passes to
// the Lobby, the Lobby to the console, where the show starts.
import { ArrowLeft, ArrowRight, Copy, ExternalLink, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { showPlan, type Pass } from '@earnduel/contract';
import { Avatar } from '@/components/account/shell';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { Modal, Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, bearer, data, messageOf } from '@/lib/api';
import { useMeQuery, useSeatFacesQuery } from '@/store/api';
import { fieldText, formatName, timeIn, until } from '@/lib/format';
import { ContestFrame, Section } from './contest-frame';
import { HandlesField, handlesOf } from './handles-field';
import { useHostRoom } from './host-room';
import { PassDetail, mailState, passLink, slotsOf } from './pass-bits';
import { LobbyPanel } from './lobby-panel';

export function PassesStep({ view = 'passes' }: { view?: 'passes' | 'lobby' }) {
  const { room, token, refresh } = useHostRoom();
  const me = useMeQuery();
  const faces = useSeatFacesQuery(room.id, { pollingInterval: 30_000 }).data?.faces;
  /* someone on EarnDuel (by @handle: the pass reaches their bell and inbox), or anyone (by name, with an email) */
  const [by, setBy] = useState<'handle' | 'name'>('handle');
  const [handles, setHandles] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [many, setMany] = useState(false);
  const [revoking, setRevoking] = useState<Pass | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const live = room.passes.filter((p) => p.status !== 'revoked');
  const places = room.size - (room.hostPlays ? 1 : 0);
  const left = places - live.length;
  const seated =
    live.filter((p) => ['joined', 'ready'].includes(p.status) && !p.left).length + (room.hostPlays ? 1 : 0);
  const open = room.passes.find((p) => p.id === openId) ?? null;
  const plan = useMemo(() => showPlan(room.size, room.drum), [room.size, room.drum]);
  const first = plan.rounds[0]!;
  /* a solo session has nobody to send a pass to: its Passes page is its lobby */
  const solo = room.origin?.kind === 'bout' && room.size === 1;
  const router = useRouter();
  useEffect(() => {
    if (solo && view === 'passes') router.replace(`/host/${room.id}/lobby`);
  }, [solo, view, room.id, router]);
  const started = !['draft', 'doors'].includes(room.state);
  const list = handlesOf(handles);
  const slots = slotsOf(room);
  /* the row already says who is at the door, so the line under the title only says what the rows do not */
  const line = started
    ? 'The show has started. A new pass opens the watch view, and cannot take a seat.'
    : left > 0
      ? left === places
        ? `${left} seat${left === 1 ? '' : 's'} to fill.`
        : `${left} seat${left === 1 ? '' : 's'} still open.`
      : null;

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
  /* one invite a handle: each person gets their own pass, under their bell and by email, as for one. The ones the server
     refuses stay in the box with its reason */
  async function sendHandles() {
    if (!list.length) return setErrs(['Type their @handles, or pick them from the list.']);
    if (list.length > left)
      return setErrs([
        `The room has ${left} seat${left === 1 ? '' : 's'} left. Remove ${list.length - left} of the handles.`,
      ]);
    setBusy(true);
    const sent: string[] = [];
    const kept: string[] = [];
    const why: string[] = [];
    for (const h of list) {
      try {
        await data(api.invite({ params: { id: room.id }, body: { handle: h }, extraHeaders: bearer(token) }), 201);
        sent.push(h);
      } catch (e) {
        kept.push(h);
        why.push(`@${h} · ${messageOf(e)}`);
      }
    }
    setHandles(kept.length ? kept.map((h) => '@' + h).join(', ') + ', ' : '');
    setErrs(why);
    if (sent.length) toast.ok(sent.length === 1 ? `Invite sent · @${sent[0]}` : `${sent.length} invites sent`);
    await refresh();
    setBusy(false);
  }
  async function sendName() {
    if (!name.trim()) return setErrs(['Type the invitee’s name.']);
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
      setErrs([messageOf(e)]);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(p: Pass) {
    setCancelling(true);
    try {
      await data(api.revoke({ params: { id: room.id, pass: p.id }, body: {}, extraHeaders: bearer(token) }), 200);
      toast.info(`${p.name}’s pass is cancelled`, 'The link no longer opens and the seat is free again.');
      setRevoking(null);
      setOpenId(null);
      await refresh();
    } catch (e) {
      toast.error('Could not cancel the pass', messageOf(e));
    } finally {
      setCancelling(false);
    }
  }

  const lobby = view === 'lobby';
  return (
    <ContestFrame
      kicker={`${room.name} · ${formatName(room.play)} · ${fieldText(room.size)}`}
      step={view}
      room={{ id: room.id, name: room.name }}
      fixed={!!room.origin}
      {...(room.origin?.kind === 'bout' ? { bout: room.size === 1 ? ('solo' as const) : ('bout' as const) } : {})}
      side={
        <>
          <Eyebrow>Preview · the opening title on air</Eyebrow>
          <TitleCard
            room={room.name}
            round={first.name}
            meta={`Round 1 of ${first.of} · ${first.seats} → ${first.keep} · ${room.drum.roundMin} min · ${formatName(room.play).toUpperCase()}`}
            sponsor={room.sponsor?.name ?? null}
            logo={room.sponsor?.logo ?? null}
          />
          <p className="ed-label-mono text-ink-300">
            {room.timing.mode === 'at' && room.timing.at
              ? `At ${timeIn(room.timing.at, room.tz)} · ${until(room.timing.at)}`
              : solo
                ? 'Now · you start when you go live'
                : 'Now · the doors open when you go live'}
          </p>
        </>
      }
      actions={
        <>
          {(lobby && !solo) || !room.origin ? (
            <Button asChild variant="outline" size="lg">
              <Link href={lobby ? `/host/${room.id}/passes` : `/host/${room.id}/settings`}>
                <ArrowLeft className="size-5" aria-hidden />
                Back
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <Button asChild variant="primary" size="lg">
            <Link href={lobby ? `/host/${room.id}` : `/host/${room.id}/lobby`}>
              Continue
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[26px] leading-tight font-bold tracking-tight sm:text-[30px]">
          {lobby ? 'The lobby' : `Joined ${seated} of ${room.size}`}
        </h1>
        {(lobby || line) && (
          <p className="text-[15px] text-ink-300" role="status">
            {lobby
              ? solo
                ? 'Your seat is ready. You go live and start the session from the console.'
                : 'Who is coming, and who is at the door. You go live and start the show from the console.'
              : line}
          </p>
        )}
      </div>

      {lobby ? (
        <LobbyPanel room={room} token={token} refresh={refresh} />
      ) : (
        <div className="flex flex-col gap-8">
          {started || left === 0 ? null : (
            <Section title="Send a pass" hint="each pass opens one seat; its link is the invitee’s alone" id="send">
              {room.origin?.kind === 'bout' ? (
                <p className="text-[14px] text-ink-300">Invite people on Callout by @handle.</p>
              ) : (
                <Segmented
                  label="Send it to"
                  size="sm"
                  className="self-start"
                  value={by}
                  onChange={(v) => {
                    setBy(v);
                    setErrs([]);
                  }}
                  options={[
                    { value: 'handle', label: 'Someone on Callout' },
                    { value: 'name', label: 'By name and email' },
                  ]}
                />
              )}
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  setErrs([]);
                  void (by === 'handle' ? sendHandles() : sendName());
                }}
              >
                {by === 'handle' ? (
                  <HandlesField
                    id="pass-handles"
                    room={room.id}
                    token={token}
                    seats={left}
                    value={handles}
                    onChange={setHandles}
                    action={
                      <Button
                        type="submit"
                        variant="outline"
                        size="lg"
                        loading={busy}
                        disabled={!list.length || list.length > left}
                      >
                        {list.length > 1 ? `Send ${list.length} invites` : 'Send invite'}
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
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
                    <Button type="submit" variant="outline" size="lg" loading={busy}>
                      Send pass
                    </Button>
                  </div>
                )}
              </form>
              {errs.length > 0 && (
                <ul role="alert" className="flex flex-col gap-1 text-[14px] text-short">
                  {errs.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              {by === 'name' && (
                <div>
                  <Button variant="ghost" size="sm" onClick={() => setMany(true)}>
                    Send several at once
                  </Button>
                </div>
              )}
            </Section>
          )}

          <ul className="divide-y divide-ink-800" aria-label="Seats">
            {slots.map((s, i) => {
              const p = s.pass;
              const mail = p ? mailState(p) : null;
              return (
                <li
                  key={s.pass?.id ?? `seat-${i}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {s.host || s.pass ? (
                      <Avatar
                        name={
                          s.host
                            ? me.data?.profile.displayName || me.data?.profile.handle || 'Host'
                            : s.who.replace(/^@/, '')
                        }
                        image={faces?.[s.code] ?? null}
                      />
                    ) : (
                      <span aria-hidden className="size-10 shrink-0 rounded-full border border-dashed border-ink-700" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-paper">{s.who}</span>
                      <span
                        className={s.state.tone === 'amber' ? 'text-[13px] text-amber' : 'text-[13px] text-ink-500'}
                      >
                        {s.state.label}
                        {mail ? ` · ${mail}` : ''}
                      </span>
                    </span>
                  </div>
                  {p && (
                    <div className="flex items-center gap-1">
                      <CopyLinkButton token={p.token} name={p.name} />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="!size-10 !px-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
                        aria-label={`Open ${p.name}'s pass`}
                        title="Open"
                        onClick={() => setOpenId(p.id)}
                      >
                        <ExternalLink className="size-4" aria-hidden />
                      </Button>
                      {!started && (
                        <Button
                          size="sm"
                          variant="danger"
                          className="!size-10 !px-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
                          aria-label={`Cancel ${p.name}'s pass`}
                          title="Cancel"
                          onClick={() => setRevoking(p)}
                        >
                          <X className="size-4" aria-hidden />
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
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
        {open && <PassDetail pass={open} />}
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
            <Button variant="danger" loading={cancelling} onClick={() => revoking && revoke(revoking)}>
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
      className="!size-10 !px-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
      aria-label={`Copy ${name}'s link`}
      title="Copy link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(passLink(token));
          toast.ok(`Link copied · ${name}`);
        } catch {
          toast.error('Could not copy', 'Open the pass and copy the link from there.');
        }
      }}
    >
      <Copy className="size-4" aria-hidden />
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
        <Button variant="primary" loading={busy} disabled={!rows.length} onClick={go}>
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
