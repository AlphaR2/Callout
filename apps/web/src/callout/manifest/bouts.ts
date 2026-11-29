import type { ManifestEntry } from './types';

/** Slice L3, bouts: being seated in a bout on Trade, the floating pill, the Bouts list on You, the setup page and lobby, and the engine module behind them. */
export const entries: ManifestEntry[] = [
  {
    name: 'BoutStrip', file: 'trade/BoutStrip.tsx', section: 'Trade', kind: 'component', title: 'Bout strip',
    what: 'The bar under the Trade header while you are seated in a bout: LED round clock, the show and the round, your profit or loss and place, On air / Off air, and a thin bar that fills toward the guardrail. Tap it to open Live on your show.',
    from: ['boutPaint', 'bClock', '#boutStrip onclick'], selectors: ['#boutStrip', '.bstrip'], inventory: ['trade.bout-strip'],
    states: ['hidden (not seated)', 'countdown to the bell', 'round live', 'final stretch (volt clock)', 'bell (blinking clock)', 'break', 'off air', 'near the guardrail'],
    events: ['bout', 'tick'], data: ['BoutState', 'BoutShow', 'BoutShowInfo', 'BoutClockFace'], shows: 'both', uses: ['Led'],
  },
  {
    name: 'BoutPositions', file: 'trade/BoutPositions.tsx', section: 'Trade', kind: 'component', title: 'Bout positions',
    what: 'Your open bout positions as rows under the Trade chart: side, pair, size and leverage, live profit or loss, and a Close button that closes the position at the market.',
    from: ['boutPosPaint', 'bposKey'], selectors: ['#boutPos', '.bpos'], inventory: ['trade.bout-positions'],
    states: ['hidden (not seated or flat)', 'one position', 'several positions', 'in profit', 'in loss'],
    events: ['pos', 'bout', 'tick'], data: ['BoutState', 'Position', 'PnL'], shows: 'both', uses: ['SideTag'],
  },
  {
    name: 'BoutPill', file: 'shared/BoutPill.tsx', section: 'Shared', kind: 'component', title: 'Bout pill',
    what: 'A floating reminder of the bout you are in, on every screen but the one it leads to. Seated: round clock, place and profit, tap to go to your Trade screen. Lobby open: countdown to the bell, tap to open the lobby.',
    from: ['boutPaint', 'bClock', '#boutPill onclick'], selectors: ['#boutPill', '.bpill'], inventory: ['you.bout-pill'],
    states: ['hidden', 'seated (Your screen)', 'lobby open (Lobby)'],
    events: ['bout', 'room', 'tick', 'you', 'live', 'ui'], data: ['BoutState', 'BoutShowInfo', 'Room'], shows: 'both', uses: ['Led', 'Icon'],
  },
  {
    name: 'BoutsTab', file: 'you/BoutsTab.tsx', section: 'You', kind: 'component', title: 'Bouts list',
    what: 'The Bouts tab on You (a panel on wide layouts). "Now": the bout you are seated in, your lobby, or your bout running without you, and the show you are queued for, each with its action. Then your predictions, and your results: place, Edge, rounds and profit, with Share on a solo session and Rematch on the latest bout you hosted. Invites can be listed with Accept and Decline (off by default, as in the prototype).',
    from: ['boutsHTML', 'boutsBind', 'boutPaint'], selectors: ['#youPage', '#byClock', '#bySub', '#bqSub', '[data-b]'], inventory: ['you.bouts-tab'],
    states: ['results only', 'no results yet', 'seated (Leave bout, Go to your screen)', 'lobby open (Open lobby)', 'running without you (Watch)', 'finished, show wrapping up', 'queued for a public show', 'with invites (prop)', 'solo result (Share)', 'rematch offered'],
    events: ['bout', 'room', 'you', 'tick'], data: ['BoutRecord', 'BoutInvite', 'BoutState', 'BoutShow', 'Room'], shows: 'both',
    uses: ['PredictionRows', 'BoutEdge', 'PnlPill', 'Icon', 'Led'],
  },
  {
    name: 'BoutView', file: 'you/BoutView.tsx', section: 'You', kind: 'view', title: 'New bout / solo setup and lobby',
    what: 'One full screen with two faces. Setup: a bout with friends or a solo session; pick up to three friends, open the empty seats, the market, rounds, round length (solo), when it starts and a message; the main button changes its label with what you picked. Lobby: the countdown to the bell, the seats filling up as invites are seen and accepted, what your friends were sent, Cancel and Start now.',
    from: ['renderBoutPage', 'bHead', 'bSeg', 'boutPaint'], selectors: ['#vBout', '#boutPage', '#bpBack', '#bsMode', '.fr', '#bsOpen', '#bsMkt', '#bsRnd', '#bsLen', '#bsWhen', '#bsMsg', '#bsGo', '#lobClock', '#lobCancel', '#lobGo'],
    inventory: ['you.bout-setup'],
    states: ['setup with friends, nobody picked (button disabled)', 'setup with friends picked', 'setup with open seats', 'setup solo', 'lobby as host', 'lobby solo', 'lobby as guest'],
    events: ['ui', 'room', 'bout', 'tick'], data: ['BoutSetup', 'BoutWhen', 'Room', 'RoomFriend', 'Friend'], shows: 'both', uses: ['Icon', 'Led'],
  },
  {
    name: 'core/bouts', file: 'core/bouts.ts', section: 'Core', kind: 'logic', title: 'Bouts',
    what: 'The bout seat and everything around it. Parks your paper account and runs the $10,000 round account while you are seated (boutRound, boutBell, boutOut, boutEnd, boutForfeit, boutLeave), answers the Live show (boutAcct) and the ticket (boutBlock, boutLevels), puts your trades on the broadcast, keeps your results (boutRecord, ST.bouts) and invites (ST.invites), queues you for a public show (boutQueue), opens and starts lobbies (boutCreate, boutStart, STRANGERS), holds the setup draft (BS, openBoutSetup, boutSetupGo), shares a solo session (openSoloShare), and gives the strip, pill, tabs and Trade button their text (bClock, boutPhaseTxt, boutTradeBtn, boutAcctTag, boutBadge, boutsSub). init() seeds one invite and two results and starts the lobby timer.',
    from: ['BOUT', 'lenTxt', 'lenClock', 'boutBusy', 'boutEq', 'bK', 'bSgn', 'boutAcct', 'boutRound', 'boutBell', 'boutRecord', 'boutLeave', 'boutOut', 'boutEnd', 'boutForfeit', 'boutBlock', 'boutLevels', 'boutQueue', 'STRANGERS', 'boutCreate', 'boutStart', 'bClock', 'boutBadge', 'boutPaint', 'boutsSub', 'openBouts', 'boutsBind', 'openSoloShare', 'BS', 'openBoutSetup', 'renderBoutPage', 'seeds'],
    selectors: [], inventory: [], events: ['bout', 'room', 'pos', 'view', 'boutOpened', 'boutClosed'],
    data: ['BoutState', 'BoutAccount', 'BoutResult', 'BoutRecord', 'BoutInvite', 'BoutSetup', 'BoutCreateOptions', 'BoutShow', 'BoutShowConfig', 'BoutShowInfo', 'BoutWatch', 'BoutShownPosition', 'BoutTradeButton', 'BoutClockFace', 'BoutWhen'],
  },
];
