// The lessons: short, plain, and true of this product. Every statement is about how EarnDuel's Paper engine and contests
// work (what ranks, the drawdown lock, the activity rule), or about trading in general; nothing here promises a result.
// Each lesson ends with one question; the right answer finishes it. Finish them all for the Graduate badge.
export interface LessonDef {
  id: string;
  title: string;
  minutes: number;
  summary: string;
  body: string[];
  quiz: { question: string; options: string[]; answer: number; explanation: string };
}

export const LESSONS: LessonDef[] = [
  {
    id: 'what-ranks',
    title: 'What ranks you',
    minutes: 2,
    summary: 'Realised profit after fees, not the number on an open trade.',
    body: [
      'In an EarnDuel contest you trade with paper money on live prices. The board ranks traders by realised profit after fees: what you have actually closed, minus what the trades cost.',
      'The profit or loss on a trade you still hold is shown, but it does not rank you and it does not break a tie. A trade that is up a lot on screen is worth nothing to your place until you close it.',
      'That is why closing matters. A trader who takes a smaller profit and closes it can finish ahead of one who is sitting on a bigger open gain.',
    ],
    quiz: {
      question: 'A trade you still hold is up $500 on the screen. What does it do to your place on the board?',
      options: ['It counts in full', 'It counts half', 'Nothing: only realised profit after fees ranks'],
      answer: 2,
      explanation:
        'The board ranks realised profit after fees. Open profit is shown but never ranks, so close a trade to bank it.',
    },
  },
  {
    id: 'stops-and-targets',
    title: 'Stops and take-profits',
    minutes: 3,
    summary: 'Decide where you are wrong before you enter.',
    body: [
      'A stop-loss is an order that closes a trade if the price moves against you by a set amount. A take-profit closes it when the price reaches the gain you chose.',
      'Setting both when you enter means the trade closes itself, even if you are looking away. You decide the loss you will accept while you are calm, not while the price is falling.',
      'A stop is not a guarantee of the exact price: in a fast market a trade can close a little beyond it. It still limits the loss far better than hoping.',
    ],
    quiz: {
      question: 'When is the best time to decide where your stop-loss goes?',
      options: ['Before you enter the trade', 'After the price has fallen a lot', 'Never: stops lose money'],
      answer: 0,
      explanation:
        'Choose the loss you will accept before you enter, while you are calm. A stop then enforces it for you.',
    },
  },
  {
    id: 'drawdown-lock',
    title: 'The drawdown lock',
    minutes: 2,
    summary: 'Fall 25% from your peak and the seat is locked out.',
    body: [
      'Every seat has a peak: the highest its account value has been, open trades counted. If the account falls 25% from that peak, the seat is locked: its trades are closed and it cannot trade for the rest of the round.',
      'A locked seat is ranked last. The lock exists so one reckless trade cannot decide a contest on luck, and so a seat cannot keep gambling after a disaster.',
      'The lock measures from the peak, not from where you started. After a good run your peak is higher, so the same dollar loss is a bigger share of it.',
    ],
    quiz: {
      question: 'What does the drawdown lock measure the fall from?',
      options: ['The starting balance', 'The highest value the account has reached', 'The price you entered at'],
      answer: 1,
      explanation:
        'It measures from the account’s peak, with open trades counted. At a 25% fall the seat is locked and ranked last.',
    },
  },
  {
    id: 'leverage',
    title: 'Leverage and liquidation',
    minutes: 3,
    summary: 'Leverage makes the same move count for more, in both directions.',
    body: [
      'Leverage lets a trade be bigger than the money you put behind it. A small price move then changes your account by more, up as well as down.',
      'Each trade has a liquidation price. If the market reaches it, the trade is closed by force at a loss. The higher the leverage, the closer that price sits to your entry.',
      'More leverage is not more skill. It makes a trade’s result larger and your room for being wrong smaller. Many traders choose less of it for exactly that reason.',
    ],
    quiz: {
      question: 'What happens to your room for being wrong when you raise the leverage on a trade?',
      options: ['It grows', 'It stays the same', 'It shrinks: the liquidation price comes closer'],
      answer: 2,
      explanation:
        'Higher leverage moves the liquidation price closer to your entry, so a smaller move against you closes the trade.',
    },
  },
  {
    id: 'size-the-risk',
    title: 'Size by risk, not by hope',
    minutes: 3,
    summary: 'Decide how much you can lose on a trade, then work out the size.',
    body: [
      'Position size is how much you trade. A common way to choose it: decide the most you are willing to lose on this trade (a small share of your account), and the distance to your stop, and let those set the size.',
      'Because the loss on a trade you are wrong about is then small, a run of losses does not end your round. Many small, planned losses are survivable. One large unplanned loss often is not.',
      'On the weekly ladder this is what is rewarded: your return divided by how far your account fell from its peak. A calm profit scores better than the same profit won with a scary dive.',
    ],
    quiz: {
      question:
        'Two traders both finish a ladder session up 6%. One fell 3% from its peak on the way, the other 15%. Who scores better?',
      options: ['The one who fell 3%', 'The one who fell 15%', 'They score the same'],
      answer: 0,
      explanation:
        'The ladder ranks return for the risk taken: the same return with a shallower fall from the peak scores higher.',
    },
  },
  {
    id: 'stay-active',
    title: 'Fees and staying active',
    minutes: 2,
    summary: 'Every fill costs a fee, and a seat that barely trades is disqualified.',
    body: [
      'Each fill costs a fee, and ranking is after fees. Trading in and out constantly costs more than it earns unless your edge is bigger than the fees; more trades are not better trades.',
      'The other side: a seat has to take part. If it has a trade open for less than 75% of the round’s eligible time, it is disqualified and ranks below every seat that met the rule.',
      'So the aim is not to do nothing or to do everything: it is to be in the market with a plan for most of the round, and to pay for as few fills as the plan needs.',
    ],
    quiz: {
      question: 'What happens to a seat that has a trade open for less than 75% of the round’s eligible time?',
      options: ['Nothing', 'It is disqualified and ranks below every seat that met the rule', 'Its fees are refunded'],
      answer: 1,
      explanation: 'The activity rule disqualifies a seat that was in the market for under 75% of the eligible time.',
    },
  },
];

export const byId = (id: string) => LESSONS.find((l) => l.id === id);
