// "How this contest works", built only from the room (never a made-up fact): the same text for every player, the
// host and anyone watching. Ported from V7's rules (work/v5/ed-rules7.js at v7-final, R425).
import { HARD_OPEN_PCT, PAPER_HOUSE, modeOf, showPlan, type Room, type RoomMode } from '@earnduel/contract';
import { money, timeIn } from './format';

export interface RulesSection {
  title: string;
  lines: string[];
}
export interface RulesFacts {
  room: Pick<Room, 'name' | 'play' | 'size' | 'drum' | 'timing'> & {
    tz?: string | null | undefined;
    mode?: RoomMode | undefined;
  };
  /** a venue room: the venue's name and start balance */
  venue?: { name: string; startBalance?: number | null } | null;
  /** a Callout bout: Edge, coins and season points are explained with the rules (29 Nov 2026) */
  bout?: boolean | undefined;
}

export function rulesOf({ room, venue }: RulesFacts): RulesSection[] {
  const paper = room.play === 'paper',
    isVenue = room.play === 'canvas',
    floor = room.play === 'floor',
    solo = room.size === 1;
  const plan = showPlan(room.size, room.drum);
  /* Easy or Hard (an Open Floor contest is always Easy) */
  const hard = !floor && modeOf(room) === 'hard';
  const timeRule = hard
    ? [
        `Hard mode: in each round you must have a trade open for at least ${HARD_OPEN_PCT}% of the time, counted after the round’s first two minutes. Your desk shows your share as you go.`,
        `Under ${HARD_OPEN_PCT}% you are out of the ranking: listed after everyone still in, with no place. You cannot win or go through, whatever your profit.`,
      ]
    : ['Easy mode: no time rule. Trade when you like; how long your trades are open does not matter.'];
  const rounds = plan.rounds;
  const vName = isVenue ? (venue?.name ?? 'the venue') : '';
  const start = isVenue ? (venue?.startBalance ?? null) : PAPER_HOUSE.startBalance;
  const lock = Math.round(PAPER_HOUSE.ddLock * 100);
  const when =
    room.timing.mode === 'at' && room.timing.at
      ? `The doors open at ${timeIn(room.timing.at, room.tz)}; the host rings the bell when the room is ready.`
      : 'The doors open when the host goes live; the host rings the bell when the room is ready.';
  const S: RulesSection[] = [];
  S.push({
    title: 'How the contest runs',
    lines: [
      when,
      room.drum.preshowMin
        ? `A ${room.drum.preshowMin}-minute pre-show comes first: the host introduces the field and nobody trades.`
        : 'There is no pre-show: the first round starts at the bell.',
      solo
        ? `One ${room.drum.roundMin}-minute session.`
        : rounds.length === 1
          ? `One round: the ${rounds[0]!.title.toLowerCase()}, ${room.drum.roundMin} minutes, ${rounds[0]!.seats} players, one winner.`
          : `${rounds.length} rounds of ${room.drum.roundMin} minutes${room.drum.breakMin ? `, with a ${room.drum.breakMin}-minute break between rounds` : ''}:`,
      ...(!solo && rounds.length > 1
        ? rounds.map(
            (r) =>
              `${r.title}: ${r.seats} players, the top ${r.keep} go${r.keep === 1 ? 'es' : ''} through${r.keep === 1 ? ' and wins' : ''}.`,
          )
        : []),
      'Seats close at the bell: a player not let in by then does not play.',
    ],
  });
  if (paper)
    S.push({
      title: 'Your account',
      lines: [
        `Every player trades their own paper account: ${money(start!)} to start, paper money, nothing real at stake.`,
        `Your orders are real orders: you choose the market, Long or Short, the size and the leverage, and each fills against the live order book, with no fees, at most ${Math.round(PAPER_HOUSE.depthShare * 100)}% of the visible book per order.`,
        rounds.length > 1
          ? `Every player who goes through starts the next round fresh at ${money(start!)}.`
          : 'Nothing carries over after the contest.',
      ],
    });
  if (isVenue)
    S.push({
      title: 'Your account',
      lines: [
        `You trade inside ${vName}’s own screen, on a contest account ${vName} makes for you${start ? ` with ${money(start)} to start` : ''}. Your main ${vName} account is never touched.`,
        `${vName} fills your orders and reports every fill and balance to Callout; that is what the scoreboard reads.`,
        `You place market orders, with at most three open positions at a time. ${vName} charges its fee on every fill, and your result is your profit after those fees.`,
      ],
    });
  if (floor)
    S.push({
      title: 'Your account',
      lines: [
        'You trade on your own exchange account and share your screen. Only verified fills inside the contest window count.',
      ],
    });
  S.push({
    title: 'How you are ranked',
    lines: floor
      ? ['By realised profit, from verified fills only.', 'Only verified fills inside the contest window count.']
      : isVenue
        ? [
            `By P&L in dollars: your account's value now less what you started with, so open positions count at their current price. It is shown on the scoreboard and on air, with its per cent of your start.`,
            `At the end of every round ${vName} closes every position at the market; your final score is your realised profit after fees, which is the same figure once you are flat.`,
            'Players on the same score share the place.',
            ...timeRule,
          ]
        : [
            /* Callout's engine ranks every Paper round on Edge (28 Nov 2026) */
            'By Edge: your result for the size you traded and the time you held, scored when each trade closes. The highest Edge finishes first; with no Edge that counts, you place after those who have one.',
            'Realised profit, the profit on trades you have closed, is shown beside it and breaks a tie.',
            'A trade still open shows as open P&L on the scoreboard but does not count until you close it. At the end of every round all trades are closed at the market, so the result is complete.',
            ...timeRule,
          ],
  });
  if (!floor)
    S.push({
      title: 'On the programme',
      lines: [
        `The show is streamed. Your name, rank and ${isVenue ? 'P&L' : 'realised profit'} are on screen, and so may your trades, chart and risk. Other players never see your account.`,
      ],
    });
  if (!floor) {
    const s = start ?? PAPER_HOUSE.startBalance;
    S.push({
      title: 'Limits',
      lines: [
        (paper
          ? `Leverage up to ${PAPER_HOUSE.leverage}×, never above the market’s own maximum. `
          : 'Leverage up to the contest’s cap, never above the market’s maximum. ') +
          'An order larger than your free margin is refused, and the screen says why.',
        `The ${lock}% loss limit: if your account falls ${lock}% below its highest point, open trades included, your seat is locked: your trades are closed and you cannot trade again in this contest. Example: ${money(s)} grows to ${money(s * 1.2)}, then falls to ${money(s * 1.2 * (1 - PAPER_HOUSE.ddLock))}: locked.`,
      ],
    });
  }
  S.push({
    title: 'When you can trade',
    lines: floor
      ? ['During each round. Between rounds and before the bell, fills do not count.']
      : [
          `Trading opens at each round’s bell and locks at its end${room.drum.breakMin ? ' and through the break' : ''}.`,
          'Before the bell and between rounds you can look, but orders are refused.',
        ],
  });
  S.push({
    title: 'Fair play and privacy',
    lines: [
      'Nobody sees another player’s account, positions or chart: only you see yours. The scoreboard shows each player’s profit, rank and fills.',
      'The show is recorded and may be clipped with your name. Your camera is on during rounds; the host can mute you.',
      'Only the host decides who is let in, and when the bell rings.',
    ],
  });
  S.push({
    title: 'If something goes wrong',
    lines: [
      'You reload or close the page: open your pass link again. You come back to your seat with your account and positions as they were; the show does not stop.',
      `Your connection drops: the host is told, and your positions stay open at ${isVenue ? vName : 'the market'} until you are back or the round ends.`,
      'You leave the room: your trades are closed at the market and your seat is out; your realised profit stands. You cannot come back in after the bell.',
      'The host reloads: the show goes on where it was, with every account kept.',
    ],
  });
  return S;
}
