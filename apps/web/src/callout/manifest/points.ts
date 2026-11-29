/** Manifest of slice L1: Edge, Rating, the season boards and coins. */
import type { ManifestEntry } from './types';

export const entries: ManifestEntry[] = [
  /* ------------------------------------------------------------------ components */
  {
    name: 'EdgeTag', file: 'shared/EdgeTag.tsx', section: 'Trade', kind: 'component', title: 'Edge tag',
    what: 'The live Edge of a call as a small tag ("Edge +12"), green above zero and red below. Tap it to open the call\'s back / fade pool. It sits on the phone\'s call strip, on the wide read and as a chip on every reel slide.',
    from: ['edgeChip', 'document click listener in coins.js'], selectors: ['#mEg', '#tmEg', '.chip.egc', '.egv'], inventory: ['trade.edge-tag'],
    states: ['above zero (up)', 'below zero (dn)', 'zero', 'short (number only)', 'no call (empty)'], events: ['tick', 'callClosed'], data: ['Call', 'EdgeLine'], shows: 'both', uses: [],
  },
  {
    name: 'PositionEdgeRow', file: 'shared/EdgeBits.tsx', section: 'You', kind: 'component', title: 'Position Edge row',
    what: 'One line inside an open position: its live Edge and what the take and the stop would score, or the reason it is not scored (a copy, no stop and take, or scored as your call). Nothing for a bout position.',
    from: ['edgePosHTML', 'edgePosPaint'], selectors: ['.egr', '.egr.off', '.egn'], inventory: ['you.position.edge'],
    states: ['scored', 'practice', 'copy', 'no stop and take', 'scored as your call', 'bout position (nothing)'], events: ['tick', 'pos'], data: ['Position', 'PositionEdge', 'EdgeOdds'], shows: 'both', uses: [],
  },
  {
    name: 'HistoryEdge', file: 'shared/EdgeBits.tsx', section: 'You', kind: 'component', title: 'History Edge',
    what: 'The Edge a closed trade settled at, inline in its history row (" · Edge +32"). Nothing when the trade was not scored.',
    from: ['edgeHistHTML'], selectors: ['.egv'], inventory: [],
    states: ['settled above zero', 'settled below zero', 'not scored (nothing)'], events: [], data: ['ClosedTrade', 'PositionEdge'], shows: 'both', uses: [],
  },
  {
    name: 'CallEdge', file: 'shared/EdgeBits.tsx', section: 'Shared', kind: 'component', title: 'Call Edge',
    what: 'The Edge of a call, inline in a call row on You and on an analyst\'s profile (" · Edge +12"): live while the call is open, final once it has settled.',
    from: ['edgeCallHTML'], selectors: ['.egv'], inventory: [],
    states: ['open (live)', 'target', 'stopped', 'closed early'], events: [], data: ['Call', 'PastCall', 'EdgeCall'], shows: 'both', uses: [],
  },
  {
    name: 'BoutEdge', file: 'shared/EdgeBits.tsx', section: 'You', kind: 'component', title: 'Bout Edge',
    what: 'The Edge of a finished bout or solo session, inline in its row on the Bouts tab (" · Edge +18"). Nothing when no round counted.',
    from: ['edgeBoutHTML'], selectors: ['.egv'], inventory: [],
    states: ['with an Edge', 'no round counted (nothing)'], events: [], data: ['BoutEdgeResult'], shows: 'both', uses: [],
  },
  {
    name: 'TicketEdgeLine', file: 'shared/EdgeBits.tsx', section: 'Trade', kind: 'component', title: 'Edge line',
    what: 'The line on the order ticket that says what this trade can win or lose in Edge and which of today\'s three it is, or why it will not be scored. It renders the inside of #tkEg.',
    from: ['edgeTkHTML', 'edgeVal'], selectors: ['#tkEg', '.tk-eg', '.egl'], inventory: ['trade.ticket.edge-line'],
    states: ['stop and take set (1 of 3 today)', 'practice (after three)', 'no stop and take', 'copy of a call', 'bout ticket', 'not on the order step (nothing)'], events: ['ticket', 'pos', 'bout'], data: ['Ticket', 'EdgeState'], shows: 'both', uses: [],
  },
  {
    name: 'PoolSheet', file: 'shared/PoolSheet.tsx', section: 'Shared', kind: 'sheet', title: 'Back or fade sheet',
    what: 'A call\'s odds line, how its pool splits between back and fade, your own bet, the amount to add and Back / Fade with an estimated payout. For your own call it shows your stake and what the take pays instead.',
    from: ['openPool', 'poolSheet', 'poolBet', 'poolEst'], selectors: ['#shPool', '.pl-odds', '.pl-bar', '.pl-lab', '.pl-me', '.pl-amt', '.pl-b', '.pl-f', '.pl-txt', '.pl-bal'], inventory: ['trade.pool-sheet'],
    states: ['open call, no bet', 'open call, backed', 'open call, faded', 'settled call, paid', 'your own call with a stake', 'your own call without a stake'], events: ['pool', 'coins', 'callClosed'], data: ['Call', 'CallPool', 'EdgeOdds', 'PoolUIState', 'Wallet'], shows: 'both', uses: ['Sheet', 'SheetHead'],
  },
  {
    name: 'RatingChip', file: 'you/RatingChip.tsx', section: 'You', kind: 'component', title: 'Rating chip',
    what: 'Your Rating once you are ranked, or how many of the ten active days you have. Opens the Rating sheet.',
    from: ['edgeStatHTML'], selectors: ['#yEdge', '.yeg'], inventory: ['you.rating-chip'],
    states: ['unranked (5/10 days)', 'ranked (Rating +4.2)'], events: ['closed', 'callClosed', 'bout', 'you'], data: ['Rating'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'SeasonChip', file: 'you/SeasonChip.tsx', section: 'You', kind: 'component', title: 'Season chip',
    what: 'Your season points and your place on the Season board. Opens the boards on the Season tab.',
    from: ['seasonStatHTML'], selectors: ['#ySeason', '.yeg'], inventory: ['you.season-chip'],
    states: ['points and place'], events: ['closed', 'callClosed', 'bout', 'you'], data: ['BoardPerson', 'SeasonInfo'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'CoinsChip', file: 'you/CoinsChip.tsx', section: 'You', kind: 'component', title: 'Coins chip',
    what: 'Your coin balance. Opens the wallet.',
    from: ['coinStatHTML', 'walPaint'], selectors: ['#yCoins', '.yeg'], inventory: ['you.coins-chip'],
    states: ['balance'], events: ['coins', 'you'], data: ['AppState'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'RatingSheet', file: 'you/RatingSheet.tsx', section: 'You', kind: 'sheet', title: 'Rating sheet',
    what: 'Your Rating or "Unranked" with what is still missing, the progress to ten active days, the sum behind the number, how it works, how many of today\'s calls and bouts are used, and everything that has settled. "See the boards" opens the Skill board.',
    from: ['edgeSheet', 'edgeSheetHTML', 'openEdge', 'edgeBind', 'edgeSheetPaint'], selectors: ['#shEdge', '.eg-top', '.eg-big', '.eg-side', '#egBoards', '.rt-prog', '.rt-pl', '.rt-eq', '.eg-how', '.eg-fig', '.rt-today', '.eg-v'], inventory: ['you.rating-sheet'],
    states: ['unranked, under ten days', 'unranked, below zero', 'ranked', 'nothing settled yet'], events: ['closed', 'callClosed', 'bout'], data: ['Rating', 'EdgeItem', 'EdgeSummary', 'RatingState'], shows: 'both', uses: ['Sheet', 'SheetHead', 'Icon'],
  },
  {
    name: 'BoardsSheet', file: 'you/BoardsSheet.tsx', section: 'You', kind: 'sheet', title: 'Boards sheet',
    what: 'Three lists behind one switch. Skill: by Rating, with the best-week card on top and Zuby and two bots as reference rows. Season: by season points. Rising: the unranked, closest first. Tapping an analyst opens their profile.',
    from: ['boardSheet', 'boardsHTML', 'bAv', 'openBoards'], selectors: ['#shBoards', '.bseg', '.blist', '.brow2', '.brow2.me', '.brow2.ref', '.bshow', '.bnote', '.bpr'], inventory: ['you.boards-sheet'],
    states: ['Skill', 'Skill with you unranked at the bottom', 'Season', 'Rising'], events: ['boards', 'closed', 'callClosed'], data: ['BoardPerson', 'BoardRef', 'BestWeek', 'SeasonInfo', 'Rating', 'BoardTab'], shows: 'both', uses: ['Sheet', 'SheetHead', 'Avatar', 'VTick', 'Icon'],
  },
  {
    name: 'WalletSheet', file: 'you/WalletSheet.tsx', section: 'You', kind: 'sheet', title: 'Wallet sheet',
    what: 'Coins: your balance and any stake held in a bout, the daily bonus, the stake each bout takes, things to spend coins on, the last fourteen movements and how much has been burned.',
    from: ['walSheet', 'walHTML', 'openWallet', 'walBind', 'walPaint'], selectors: ['#shWallet', '.w-top', '.w-big', '.w-held', '.w-daily', '#wDaily', '.w-stk', '.w-txt', '.w-item', '.w-v', '.w-sum'], inventory: ['you.wallet-sheet'],
    states: ['daily bonus ready', 'daily bonus taken', 'above the ceiling', 'stake held in a bout', 'no activity yet'], events: ['coins', 'bout'], data: ['Wallet', 'WalletEntry', 'ShopItem', 'BoutStakeHold'], shows: 'both', uses: ['Sheet', 'SheetHead'],
  },

  /* ------------------------------------------------------------------ logic */
  {
    name: 'core/edge', file: 'core/edge.ts', section: 'Core', kind: 'logic', title: 'Edge',
    what: 'Scores every call, every trade with a stop and a take, and your seat in every bout as one number from −100 to +100: where the price ended on the line from stop to take, minus where it started. Keeps the settled log and the three-a-day counts. init() subscribes to pos, closed, callClosed and boutClosed and seeds two settled trades.',
    from: ['EDGE', 'edgeDay', 'edgeUsed', 'edgeTake', 'edgeLine', 'edgeAt', 'edgeOdds', 'edgeFmt', 'edgeCls', 'lkL', 'callLine', 'callEdge', 'edgeTail', 'edgeTag', 'edgeWhy', 'edgeSettle', 'edgeCallPosted', 'EB', 'edgeBoutStart', 'edgeRoundEnd', 'edgeRoundTxt', 'edgeBoutDone', 'edgeBoutTxt', 'edgeSum', 'EDGEAPI'],
    selectors: [], inventory: [], events: ['pos', 'closed', 'callClosed', 'boutClosed'],
    data: ['EdgeState', 'EdgeLine', 'EdgeOdds', 'PositionEdge', 'EdgeItem', 'EdgeCall', 'BoutEdgeState', 'BoutRoundEdge', 'BoutEdgeResult', 'BoutShowRef', 'EdgeSummary'],
  },
  {
    name: 'core/rating', file: 'core/rating.ts', section: 'Core', kind: 'logic', title: 'Rating',
    what: 'Turns settled Edges into a Rating: average day Edge minus twice luck\'s margin over the last 180 days, ranked at ten active days and above zero. Generates each analyst\'s earlier record from a seed, ranks analysts, words the Rating for labels, tells you when you become ranked or drop out, and opens the Rating sheet. init() seeds your earlier days.',
    from: ['RATE', 'rFmt', 'rateOf', 'rRand', 'RDAYS', 'RHIST', 'rateHist', 'rateItems', 'ratingOf', 'rateRank', 'rateShort', 'rateLong', 'rateWhy', 'rateCheck', 'rateSeedYou', 'openEdge'],
    selectors: [], inventory: [], events: ['callClosed', 'post'], data: ['Rating', 'RatingItem', 'RatingState'],
  },
  {
    name: 'core/season', file: 'core/season.ts', section: 'Core', kind: 'logic', title: 'Season points and boards',
    what: 'The six-week season (number, week, days left), season points (0 to 10 by Edge, 100 / 50 / 25 by place in a bout), the other players and the reference rows, and the people and order of the Skill, Season and Rising boards, plus the best-week card. openBoards() opens the sheet on a tab.',
    from: ['SEASON', 'seasonNow', 'spEdge', 'spPlace', 'CROWD', 'REF', 'boardRate', 'seasonPtsSim', 'seasonPtsYou', 'boardPeople', 'bestWeek', 'BTAB', 'seasonRank', 'openBoards', 'BOARDS'],
    selectors: [], inventory: [], events: ['boards'], data: ['SeasonInfo', 'CrowdPerson', 'BoardPerson', 'BoardRef', 'BestWeek', 'BoardTab'],
  },
  {
    name: 'core/coins', file: 'core/coins.ts', section: 'Core', kind: 'logic', title: 'Coins',
    what: 'The wallet: every movement of coins and its log, the daily bonus, the stake a bout takes and how it comes back by Edge with the room\'s prize, the stake on your own call, the back / fade pools on other people\'s calls and how they settle, and the shop. init() sets the balance to 10,000, settles stakes and pools on callClosed and puts the daily bonus on the rail.',
    from: ['WAL', 'HOUSE', 'cf', 'cSgn', 'coinMove', 'burn', 'roomPool', 'dailyAmt', 'dailyDone', 'claimDaily', 'coinsBoutStart', 'coinsBoutEnd', 'callStart', 'stakeCall', 'callPay', 'CP', 'poolOf', 'poolBet', 'poolEst', 'PAMT', 'PCALL', 'openPool', 'SHOP', 'buy', 'openWallet', 'sheetRefresh', 'COINS'],
    selectors: [], inventory: [], events: ['coins', 'pool', 'tape', 'callClosed'], data: ['Wallet', 'WalletEntry', 'HouseBudget', 'BoutStakeHold', 'BoutCoinsRecord', 'CallPool', 'PoolUIState', 'ShopItem'],
  },
];
