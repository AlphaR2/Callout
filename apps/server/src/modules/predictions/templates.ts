// What a market asks, made from a show's own facts and nothing typed. A spectator picks a template, a trader (and a second
// one, or a number, where the template needs it); the question, the rule that settles it, the sources and the times come from
// here, in the same words as the public result page (resultRule), shortened to fit on chain. A show's rule says what an
// unfinished show settles as. A bout's says what the operator wrote once Panta had said what happens when it does not take
// place (ED_PANTA_BOUT_NOSHOW); until that is written, bouts take no markets.
import {
  PREDICT,
  HARD_OPEN_PCT,
  modeOf,
  type MarketAsk,
  type MarketSeat,
  type MarketTemplate,
  type Room,
  type templateOption,
} from '@earnduel/contract';
import type { z } from 'zod';
import { fail } from '../../core/errors';

type TemplateOption = z.infer<typeof templateOption>;

const DOLLARS = [100, 250, 500, 1000, 2500];
/** the most bytes a market's question and rule may have together. Panta writes both into the create transaction, which must
 *  fit in 1,232 bytes; the rest of it (17 accounts, the signature, the picture's address, times) takes about 860, so 340
 *  leaves room to spare. Measured from a refused 1,735-byte transaction (an ~880-byte question and rule). */
export const TEXT_MAX = 340;

/** A trader a market can be about: a seat in the field, or a pass that holds one (a pass reserves its seat code when it is sent,
 *  long before the person takes the seat). */
export interface Trader {
  code: string;
  name: string;
  person?: string | undefined;
}

/** The field: the host's seat when they play, every seat taken, and every pass that is not revoked. */
export function fieldOf(room: Room): Trader[] {
  const out = new Map<string, Trader>();
  for (const s of room.seats)
    if (s.role !== 'host' || room.hostPlays) out.set(s.code, { code: s.code, name: s.name, person: s.person });
  for (const p of room.passes)
    if (p.status !== 'revoked' && p.seat && !out.has(p.seat))
      out.set(p.seat, { code: p.seat, name: p.name, person: p.person });
  return [...out.values()].sort((a, b) => a.code.localeCompare(b.code));
}

/** What can be asked of this show. */
export function optionsOf(room: Room): TemplateOption[] {
  const n = fieldOf(room).length;
  const top = [...new Set([2, 3, Math.floor(room.size / 2)])]
    .filter((x) => x >= 2 && x < room.size)
    .sort((a, b) => a - b);
  const out: TemplateOption[] = [];
  if (n >= 1)
    out.push({
      template: 'win',
      label: 'Wins the show',
      hint: 'YES if this trader is the winner.',
      other: false,
      n: null,
      nUnit: null,
    });
  if (n >= 2)
    out.push({
      template: 'beat',
      label: 'Beats another trader',
      hint: 'YES if the first finishes in a better place than the second.',
      other: true,
      n: null,
      nUnit: null,
    });
  if (n >= 1 && top.length)
    out.push({
      template: 'top',
      label: 'Finishes in the top…',
      hint: 'YES if this trader finishes in the top places.',
      other: false,
      n: top,
      nUnit: 'place',
    });
  if (n >= 1)
    out.push({
      template: 'profit',
      label: 'Ends in profit',
      hint: 'YES if this trader’s realised profit is above $0.',
      other: false,
      n: null,
      nUnit: null,
    });
  if (room.size === 2 && n >= 1)
    out.push({
      template: 'margin',
      label: 'Wins by more than…',
      hint: 'YES if this trader wins and the gap to second is more than the amount.',
      other: false,
      n: DOLLARS,
      nUnit: 'usd',
    });
  return out;
}

/** how long the show runs once the bell rings, in ms: every round, the breaks between heats, and the countdown */
export function runMs(room: Room): number {
  const rounds = room.heats.flatMap((h) => h.rounds).reduce((a, r) => a + r.min, 0);
  return (rounds + Math.max(0, room.heats.length - 1) * room.drum.breakMin) * 60_000 + 30_000;
}

export interface Schedule {
  marketType: 'standard' | 'breaking';
  /** Unix seconds, as Panta takes them */
  startTime: number;
  endTime: number;
  resolutionTime: number;
  /** the last moment (ms) to make a market on this show */
  createUntil: number;
}

/** how long before the start a market must be made: Panta's minimum start delay, and our own margin for signing */
export interface Lead {
  panta: number;
  margin: number;
}

/**
 * The market's times from the show's: it starts when the show does (the first bell cannot ring before the scheduled time), it
 * ends when the show should, and it resolves an hour after that (a show that starts late still ends before then; one that
 * does not resolves NO). Panta wants a market to run at least 15 minutes, and a Breaking market (cheaper) to start within 72 h.
 */
export function scheduleOf(room: Room, now: number, lead: Lead): Schedule {
  const at = room.timing.mode === 'at' ? room.timing.at : undefined;
  if (!at) return fail(409, 'not_scheduled', 'a market is made on a show with a set start time');
  const end = Math.max(at + runMs(room), at + 16 * 60_000);
  return {
    marketType: at - now <= 72 * 3600_000 ? 'breaking' : 'standard',
    startTime: Math.floor(at / 1000),
    endTime: Math.ceil(end / 1000),
    resolutionTime: Math.ceil((end + PREDICT.resolutionGraceMs) / 1000),
    createUntil: at - lead.panta - lead.margin,
  };
}

/** 18 Oct 2026 13:30 UTC: a time short enough for text stored on chain */
const utcShort = (sec: number) => {
  const d = new Date(sec * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  const mon = d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `${d.getUTCDate()} ${mon} ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
};

export interface Made {
  key: string;
  title: string;
  question: string;
  rule: string;
  sources: string[];
  subject: MarketSeat;
  other: MarketSeat | null;
  n: number | null;
}

/** The question and rule for an ask, or 400 when it does not fit this show. `seats` carries the names as the show shows them. */
export function make(
  room: Room,
  ask: MarketAsk,
  seats: MarketSeat[],
  s: Schedule,
  urls: { page: string; json: string },
  /** a bout: the sentence saying what happens if it does not take place */
  noShow?: string,
): Made {
  const opt = optionsOf(room).find((o) => o.template === ask.template);
  if (!opt) fail(400, 'no_such_template', 'that question cannot be asked of this show');
  const subject = seats.find((x) => x.seat === ask.subject);
  if (!subject) fail(400, 'no_such_seat', 'that seat is not in this show');
  const other = opt!.other ? (seats.find((x) => x.seat === ask.other) ?? null) : null;
  if (opt!.other && (!other || other.seat === subject!.seat))
    fail(400, 'needs_other', 'pick a second, different trader');
  const n = opt!.n ? (ask.n ?? null) : null;
  if (opt!.n && (n == null || !opt!.n.includes(n))) fail(400, 'bad_n', 'pick one of the choices offered');

  const A = subject!.name,
    B = other?.name ?? '',
    ca = subject!.seat,
    cb = other?.seat ?? '';
  /* the question names the contest as EarnDuel's, so it reads on its own on Panta, away from our pages */
  const show = `Callout's "${room.name}"`;
  const name = show;
  /* the day only: the market shows its own start and end times */
  const day = utcShort(s.startTime).replace(/ \d\d:\d\d UTC$/, '');
  const hard = modeOf(room) === 'hard';
  const t: Record<MarketTemplate, { q: string; title: string }> = {
    win: {
      q: `Will ${A} win ${show} on ${day}?`,
      title: `${A} wins ${name}`,
    },
    beat: {
      q: `Will ${A} finish above ${B} in ${show} on ${day}?`,
      title: `${A} beats ${B} in ${name}`,
    },
    top: {
      q: `Will ${A} finish top ${n} in ${show} on ${day}?`,
      title: `${A} top ${n} in ${name}`,
    },
    profit: {
      q: `Will ${A} end ${show} on ${day} in profit?`,
      title: `${A} ends in profit in ${name}`,
    },
    margin: {
      q: `Will ${A} win ${show} on ${day} by over $${n}?`,
      title: `${A} wins ${name} by more than $${n}`,
    },
  };
  const x = t[ask.template];
  /* Panta writes the question and the rule on chain, in the create transaction, and a transaction has 1,232 bytes in all:
     the two have about 340 of them (an ~880-byte pair made a 1,735-byte transaction that could never be sent). So the rule
     does not repeat the question: it says how the contest is decided and names the result page, which has the rules in
     full (resultRule) and the result itself. */
  const at = urls.page.replace(/^https?:\/\//, '');
  const rule =
    room.origin?.kind === 'bout'
      ? `Per the result at ${at}: furthest stage, then best Edge wins (profit breaks a tie). A tie at the top has no winner. ${noShow ?? ''}`.trim()
      : `Per the result at ${at}: ${room.play === 'paper' ? 'best Edge wins (profit breaks a tie)' : 'best realised profit after fees wins'}` +
        (hard ? `; Hard mode, under ${HARD_OPEN_PCT}% of a round with a trade open is out` : '') +
        `. A tie at the top has no winner. Not ended by ${utcShort(s.resolutionTime)}: NO.`;
  if (Buffer.byteLength(x.q) + Buffer.byteLength(rule) > TEXT_MAX)
    fail(400, 'text_too_long', 'the names here are too long to fit in a market: pick another question or trader');
  return {
    key: [room.id, ask.template, ca, cb, n ?? ''].join('|'),
    title: x.title.slice(0, 80),
    question: x.q.slice(0, 500),
    rule,
    sources: [urls.page, urls.json],
    subject: subject!,
    other,
    n,
  };
}
