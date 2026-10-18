// What a market asks, made from a show's own facts and nothing typed. A spectator picks a template, a trader (and a second
// one, or a number, where the template needs it); the question, the rule that settles it, the sources and the times come from
// here. Panta's markets are binary and have no void, so every case has to end as a YES or a NO: the rule says so, in the same
// words as the public result page (resultRule).
import {
  PREDICT,
  modeOf,
  resultRule,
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

/**
 * The market's times from the show's: it starts when the show does (the first bell cannot ring before the scheduled time), it
 * ends when the show should, and it resolves an hour after that (a show that starts late still ends before then; one that
 * does not resolves NO). Panta wants a market to run at least 15 minutes, and a Breaking market (cheaper) to start within 72 h.
 */
export function scheduleOf(room: Room, now: number): Schedule {
  const at = room.timing.mode === 'at' ? room.timing.at : undefined;
  if (!at) return fail(409, 'not_scheduled', 'a market is made on a show with a set start time');
  const end = Math.max(at + runMs(room), at + 16 * 60_000);
  return {
    marketType: at - now <= 72 * 3600_000 ? 'breaking' : 'standard',
    startTime: Math.floor(at / 1000),
    endTime: Math.ceil(end / 1000),
    resolutionTime: Math.ceil((end + PREDICT.resolutionGraceMs) / 1000),
    createUntil: at - PREDICT.createClosesBeforeMs,
  };
}

const utc = (sec: number) =>
  new Date(sec * 1000).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';

export interface Made {
  key: string;
  title: string;
  /** the title without the contest's name, for the cover (which names it underneath) */
  cover: string;
  question: string;
  rule: string;
  description: string;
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
  const show = `the EarnDuel trading contest "${room.name}"`;
  const name = `EarnDuel's "${room.name}"`;
  const when = utc(s.startTime);
  const hard = modeOf(room) === 'hard';
  const t: Record<MarketTemplate, { q: string; title: string; cover: string; yes: string }> = {
    win: {
      q: `Will ${A} win ${show} on ${when}?`,
      title: `${A} wins ${name}`,
      cover: `${A} wins`,
      yes: `${A} (seat ${ca}) is the winner in the final result`,
    },
    beat: {
      q: `Will ${A} finish above ${B} in ${show} on ${when}?`,
      title: `${A} beats ${B} in ${name}`,
      cover: `${A} beats ${B}`,
      yes: `${A} (seat ${ca}) is listed above ${B} (seat ${cb}) in the final result${hard ? ' (a trader still in the ranking is above one who is out)' : ''}`,
    },
    top: {
      q: `Will ${A} finish in the top ${n} of ${show} on ${when}?`,
      title: `${A} top ${n} in ${name}`,
      cover: `${A} top ${n}`,
      yes: `${A} (seat ${ca}) is in the final result with place ${n} or better (place 1 is the winner${hard ? '; a trader out of the ranking has no place' : ''})`,
    },
    profit: {
      q: `Will ${A} finish ${show} on ${when} with a realised profit above $0?`,
      title: `${A} ends in profit in ${name}`,
      cover: `${A} ends in profit`,
      yes: `${A} (seat ${ca}) is in the final result with a realised profit above $0.00${hard ? ' (whether or not they are out of the ranking)' : ''}`,
    },
    margin: {
      q: `Will ${A} win ${show} on ${when} by more than $${n}?`,
      title: `${A} wins ${name} by more than $${n}`,
      cover: `${A} wins by more than $${n}`,
      /* only on a two-seat duel, so "the other trader" is one person, in or out */
      yes: `${A} (seat ${ca}) is the winner and their realised profit is more than $${n} above the other trader's`,
    },
  };
  const x = t[ask.template];
  const rule =
    `About ${show}, played with paper money (${hard ? 'Hard' : 'Easy'} mode, ${room.size} ${room.size === 1 ? 'seat' : 'seats'}, ${room.drum.roundMin}-minute rounds), scheduled to start at ${when}. ` +
    `Resolves YES if ${x.yes}. Otherwise it resolves NO. ${resultRule(modeOf(room))} ` +
    `Source of truth: the contest's final result at ${urls.page} (the same data as signed JSON: ${urls.json}), which is fixed when first published. ` +
    `The resolution time is ${utc(s.resolutionTime)}. All times are UTC.`;
  return {
    key: [room.id, ask.template, ca, cb, n ?? ''].join('|'),
    title: x.title.slice(0, 80),
    cover: x.cover,
    question: x.q.slice(0, 500),
    rule: rule.slice(0, 2000),
    description:
      `A prediction market on an EarnDuel trading contest: traders compete with paper money, live. EarnDuel publishes the result it settles from at ${urls.page}.`.slice(
        0,
        500,
      ),
    sources: [urls.page, urls.json],
    subject: subject!,
    other,
    n,
  };
}
