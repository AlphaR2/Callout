/** Manifest of slice L4: predictions and the Live chat. */
import type { ManifestEntry } from './types';

export const entries: ManifestEntry[] = [
  /* ------------------------------------------------------------------ components */
  {
    name: 'ChatDock', file: 'live/chat/ChatDock.tsx', section: 'Live', kind: 'component', title: 'Chat dock',
    what: 'The right dock of the widest layout: the chat of the show that fills the Live screen, beside the stage. It follows the show as you move through the Live feed, and is empty and hidden everywhere else.',
    from: ['dockSync', 'buildChat', 'applyViews'], selectors: ['#chatDock', 'aside.dockp', '#chatDock.on'], inventory: ['live.chat'],
    states: ['off (not on Live, or a narrower layout)', 'on, with the current show\'s chat'], events: ['ui', 'dock', 'show', 'chat'], data: ['ChatState', 'ChatShow'], shows: 'desktop', uses: ['ChatPanel'],
  },
  {
    name: 'ChatSheet', file: 'live/chat/ChatSheet.tsx', section: 'Live', kind: 'sheet', title: 'Chat sheet',
    what: 'The show chat as a bottom sheet on the phone (a dialog on the rail layout). Opens from the chat ticker or the Panta button under a show; Panta lands on the pinned predictions. Closing the sheet closes the chat.',
    from: ['openChat', 'buildChat', 'closeSheets'], selectors: ['#shChat', '.sheet.chat'], inventory: ['live.chat'],
    states: ['closed', 'open on the chat', 'open on the predictions'], events: ['ui', 'chat'], data: ['ChatState', 'ChatShow'], shows: 'phone', uses: ['Sheet', 'ChatPanel'],
  },
  {
    name: 'ChatPanel', file: 'live/chat/ChatPanel.tsx', section: 'Live', kind: 'component', title: 'Show chat',
    what: 'A show\'s chat, complete: a header with the show name, your coin balance and the stake you put on a prediction (50, 100 or 250), the pinned predictions, the messages, the ask-a-question form and the comment box. Plus lists up to six yes / no questions the show can ask right now; picking one opens it as a prediction with you as the asker.',
    from: ['buildChat', 'chSub'], selectors: ['#chSub', '.stk', '.dk-h', '.sh-h', '#chAsk', '.chask', '.chidea'], inventory: ['live.chat', 'live.chat.head'],
    states: ['in the sheet (sheet header, Ask Zuby button)', 'in the dock (plain header)', 'ask form open with questions', 'ask form open outside a live round ("Markets open while a round is live.")', 'no predictions yet (rail hidden)'],
    events: ['chat', 'bout'], data: ['ChatShow', 'ChatState', 'MarketIdea', 'AppState.pts'], shows: 'both', uses: ['SheetHead', 'PredictionsRail', 'ChatList', 'CommentBox'],
  },
  {
    name: 'PredictionsRail', file: 'live/chat/PredictionsRail.tsx', section: 'Live', kind: 'component', title: 'Pinned predictions',
    what: 'The predictions pinned at the top of the chat as a sideways carousel, one card at a time: open ones first (newest first), then the last six that settled. Above the cards: how many are open, a dot per card and a "2/3" counter. Swipe for the next card; tapping an ASKED row in the chat scrolls to that card.',
    from: ['railSync', 'railDots', 'railTo', 'toMarket', 'railList'], selectors: ['#chMk', '.chmk', '#chMkN', '.chmk-h', '#chMkR', '.chmk-r'], inventory: ['live.chat.predictions'],
    states: ['hidden (no predictions)', 'one card (count only)', 'several cards (dots and counter)', 'all settled'], events: ['chat'], data: ['Market', 'ChatState'], shows: 'both', uses: ['PredictionCard'],
  },
  {
    name: 'PredictionCard', file: 'live/chat/PredictionCard.tsx', section: 'Live', kind: 'component', title: 'Prediction card',
    what: 'A yes / no question on the show: who asked, the coins in, the YES share over time as a small chart, and the YES and NO buttons with their percentages. Tapping one stakes the amount chosen in the chat header. Once you have a stake it shows your side, your coins and what it pays if right; after the bell it shows the result and what you were paid.',
    from: ['cardHTML', 'spark', 'paintCards', 'railSync', 'buildChat'], selectors: ['.mcard', '.mq', '.mt', '.mrow', '.mspark', '.mbt', '.mY', '.mN', '.mme', '.cmk'], inventory: ['live.chat.prediction-card'],
    states: ['open, no stake', 'open, you backed YES', 'open, you backed NO', 'settled YES', 'settled NO', 'settled and paid', 'settled and missed'], events: ['chat', 'bout'], data: ['Market', 'MarketStake', 'Spark'], shows: 'both', uses: [],
  },
  {
    name: 'ChatList', file: 'live/chat/ChatList.tsx', section: 'Live', kind: 'component', title: 'Chat messages',
    what: 'The messages of a show\'s chat: viewers\' comments (yours in volt), system lines with a coloured tag for the show\'s alerts and for settled predictions, and ASKED rows that jump to a prediction. It opens at the newest line and follows new lines while you are near the bottom.',
    from: ['msgNode', 'appendMsg', 'buildChat'], selectors: ['#chList', '.chlist', '.cmsg', '.cmsg.me', '.csys', '.csys.cmk'], inventory: ['live.chat.list'],
    states: ['empty', 'viewer line', 'your line', 'system line', 'ASKED row'], events: ['chat'], data: ['ChatMessage', 'Market'], shows: 'both', uses: [],
  },
  {
    name: 'CommentBox', file: 'live/chat/CommentBox.tsx', section: 'Live', kind: 'component', title: 'Comment box',
    what: 'One box at the bottom of the chat: plus to ask a yes / no question, a field for a comment of up to 140 characters, the spark to ask Zuby instead (sheet only), and send, which lights up once there is something to send. Enter sends too.',
    from: ['buildChat', 'send'], selectors: ['.chbox', '#chQ', '#chIn', '#chZ', '#chGo', '.chb-i', '.chb-s'], inventory: ['live.chat.box'],
    states: ['empty', 'with text (send lit)', 'ask form open (plus turned)', 'in the dock (no Ask Zuby)'], events: ['chat'], data: ['ChatShow', 'ChatState'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'ShowChatRow', file: 'live/chat/ShowChatRow.tsx', section: 'Live', kind: 'component', title: 'Chat row (phone)',
    what: 'Under the stage on the phone and the rail layout: the newest chat line as a ticker (tap to open the chat), and the Panta button with the number of open predictions (tap to open the chat on its predictions).',
    from: ['chatRow', 'tickTxt', 'tickerPaint', 'ctl'], selectors: ['.wchat', '.wchat .t', '.wpred'], inventory: ['live.chat-row'],
    states: ['empty chat ("Say something")', 'viewer line', 'system line', 'ASKED line', 'no open predictions (no count)', 'open predictions (count)'], events: ['chat'], data: ['ChatShow', 'ChatMessage', 'Market'], shows: 'phone', uses: ['Icon'],
  },
  {
    name: 'PredictionRows', file: 'live/chat/PredictionRows.tsx', section: 'You', kind: 'component', title: 'Predictions summary',
    what: 'On the You screen, Bouts tab: your coin balance and how many predictions you got right, then your six newest predictions with the side, the coins staked, the show, and either an Open tag or what it paid net of the stake.',
    from: ['predHTML'], selectors: ['#youPage .h-sec', '#youPage .crow', '#youPage .empty'], inventory: ['you.predictions'],
    states: ['none yet ("Open a show in Live and tap Panta.")', 'open prediction', 'paid', 'missed'], events: ['chat', 'bout', 'coins'], data: ['Bet', 'AppState.bets', 'AppState.pts'], shows: 'both', uses: ['Icon', 'PnlPill'],
  },
  /* ------------------------------------------------------------------ logic */
  {
    name: 'core/predictions', file: 'core/predictions.ts', section: 'Core', kind: 'logic', title: 'Predictions and the Live chat',
    what: 'Every show\'s chat and the yes / no predictions inside it: the crowd that talks and trades, the questions a show can ask, the pools and the YES share, staking coins, settling at the bell with pro-rata payouts, and which chat is open (`CHAT`).',
    from: [
      'MK', 'MARKETS', 'mSeq', 'CROWD', 'CCOL', 'colOf', 'pick', 'pf', 'SAY', 'REACT', 'chatOf', 'chatPush', 'chatEvent', 'chatterTick', 'MAXQ', 'mkMarket', 'prob', 'ideas', 'fair',
      'mktRound', 'mktBell', 'settle', 'stake', 'spark', 'STK', 'OPEN', 'railList', 'railTo', 'toMarket', 'openChat', 'dockSync', 'buildChat', 'send', 'closeSheets',
    ],
    selectors: [], inventory: ['live.chat-row', 'live.chat', 'live.chat.head', 'live.chat.predictions', 'live.chat.prediction-card', 'live.chat.list', 'live.chat.box', 'you.predictions'],
    states: ['prediction open', 'settled yes', 'settled no', 'no chat open', 'chat open in the sheet', 'chat open in the dock'],
    events: ['chat', 'bout', 'dock', 'show', 'sheetsWillClose'], data: ['Market', 'MarketIdea', 'MarketInput', 'MarketStake', 'Bet', 'ChatMessage', 'ChatState', 'ChatShow', 'ChatTrader', 'Spark'], shows: 'both', uses: [],
  },
];
