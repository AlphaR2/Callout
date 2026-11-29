/** Manifest of slice U2b: the You screen, the notifications and settings sheets, and the Zuby panel. */
import type { ManifestEntry } from './types';

export const entries: ManifestEntry[] = [
  /* ---------------------------------------------------------------- You */
  {
    name: 'YouView', file: 'you/YouView.tsx', section: 'You', kind: 'view', title: 'You screen',
    what: 'Your paper account on one screen: the account header, the Rating, Season and Coins chips, the bout actions, and your lists. On the phone the lists sit behind four tabs (Positions, Calls, History, Library) and the Bouts button swaps the bouts list in; on wide layouts every list shows at once in a two-column grid.',
    from: ['renderYou', 'paintYou', 'youTab', 'tabHTML', '#vYou'], selectors: ['#vYou', '#youPage', '.seg', '.ygrid', '.ycol', '.ypanel', '.yrow2'],
    inventory: ['you.view', 'you.tabs', 'you.wide-grid'],
    states: ['Positions', 'Calls', 'History', 'Library', 'Bouts (from the Bouts button)', 'no live trades', 'wide: two-column grid'],
    events: ['ui', 'you', 'pos', 'closed', 'callClosed', 'tick', 'bout', 'room', 'coins', 'unread', 'post'],
    data: ['YouState', 'YouTab', 'AppState', 'Position'], shows: 'both',
    uses: ['YouHeader', 'YouStats', 'YouActions', 'PositionRow', 'YourCalls', 'HistoryList', 'LibraryList', 'BoutsTab'],
  },
  {
    name: 'YouHeader', file: 'you/YouHeader.tsx', section: 'You', kind: 'component', title: 'Account header',
    what: 'Your avatar, which account is active (paper, or the bout account while you are on air), equity, open profit and how many trades are live. The bell shows how many notifications and invites you have not seen and opens the notifications sheet; the gear opens settings.',
    from: ['renderYou', 'paintYou', 'paintBell'], selectors: ['.y-top', '#yEq', '#ySub', '#yBell', '#yBellN', '#ySet'], inventory: ['you.header'],
    states: ['paper account', 'bout account (on air)', 'bell with a count', 'bell empty', 'open profit up', 'open profit down'],
    events: ['tick', 'pos', 'post', 'you', 'bout'], data: ['AppState', 'Position', 'BoutState'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'YouStats', file: 'you/YouStats.tsx', section: 'You', kind: 'component', title: 'Stat row',
    what: 'The three chips (Rating, Season, Coins: each opens its own sheet), then your record against Zuby\'s forecasts and how many times your calls have been listened to.',
    from: ['renderYou'], selectors: ['.ystat'], inventory: ['you.stats'],
    states: ['no record against Zuby yet (0–0)', 'with wins and losses against Zuby'],
    events: ['you', 'pos', 'callClosed', 'krGraded'], data: ['ZubyRecordKeeper', 'Call'], shows: 'both', uses: ['RatingChip', 'SeasonChip', 'CoinsChip'],
  },
  {
    name: 'MePanels', file: 'you/MePanels.tsx', section: 'You', kind: 'component', title: 'You tabs',
    what: 'With our server, the You screen is four tabs and nothing hidden behind chips or sheets: Trading (positions, history), Skill (your Rating, your calls, who and what you follow), Bouts (the season, your bouts and results) and Coins (your coins, the daily bonus, the stake, what to spend them on, where they went).',
    from: ['renderYou'], selectors: ['.yseg', '.ytab', '.mesec'], inventory: ['you.tabs'],
    states: ['Trading', 'Skill', 'Bouts', 'Coins', 'unranked', 'ranked', 'daily bonus ready', 'daily bonus taken'],
    events: ['you', 'pos', 'closed', 'callClosed', 'post', 'coins', 'bout'], data: ['AppState', 'Position', 'Call', 'BoutRecord'], shows: 'both', uses: ['BoutsTab', 'HistoryList', 'LibraryList', 'PositionRow', 'YourCalls', 'Icon'],
  },
  {
    name: 'YouActions', file: 'you/YouActions.tsx', section: 'You', kind: 'component', title: 'Bout actions',
    what: 'Bouts (shows or hides your bouts list, with a line about where you stand and a dot while your lobby is open), Solo (set up a solo session) and New bout (call out friends). On wide layouts the stylesheet hides the Bouts button, because the bouts list has its own panel there.',
    from: ['renderYou', 'boutsSub', 'openBoutSetup'], selectors: ['.yact', '#yBouts', '#ySolo', '#yNew'], inventory: ['you.actions'],
    states: ['bouts list hidden', 'bouts list showing (.ybout.on)', 'lobby open (dot)'],
    events: ['you', 'bout', 'room'], data: ['YouState', 'Room'], shows: 'both', uses: ['Icon'],
  },
  {
    name: 'PositionRow', file: 'you/PositionRow.tsx', section: 'You', kind: 'component', title: 'Position row',
    what: 'One open position as an accordion row. The header shows the market, side, leverage, how far the price is from liquidation and the live profit; tap it to see size, entry, take, stop, the price now, the stop-to-take ruler, its Edge, and Share, Edit (or Add stop), Chart and Close.',
    from: ['renderYou', 'paintYou', 'OPENP', 'liqOf', 'RULER', 'rulerSet', 'edgePosHTML'], selectors: ['.pos.p8', '.ph', '.pd', '.kv', '.acts', '.liq'], inventory: ['you.position'],
    states: ['closed', 'open', 'long', 'short', 'no stop or take (Add stop, no ruler)', 'leveraged', 'fading Zuby', 'liquidation near (warn, dn)'],
    events: ['tick', 'pos', 'you'], data: ['Position', 'PnL'], shows: 'both', uses: ['CoinDot', 'Icon', 'Ruler', 'PositionEdgeRow'],
  },
  {
    name: 'YourCalls', file: 'you/YourCalls.tsx', section: 'You', kind: 'component', title: 'Your calls',
    what: 'The calls you posted: market, side, where the call stands, its result so far, the recording, the thesis, listens, copies, its Edge and how long ago. Tap a call to play it.',
    from: ['renderYou', 'edgeCallHTML', 'waveBars'], selectors: ['.pos[data-c]', '.vnote'], inventory: ['you.calls-tab'],
    states: ['no calls yet', 'open call', 'target hit', 'stopped or closed early'],
    events: ['calls', 'callClosed', 'tick', 'you'], data: ['Call', 'CallStatus'], shows: 'both', uses: ['CoinDot', 'SideTag', 'PnlPill', 'WaveBars', 'Icon', 'CallEdge'],
  },
  {
    name: 'HistoryList', file: 'you/HistoryList.tsx', section: 'You', kind: 'component', title: 'History',
    what: 'Your closed paper trades, newest first: won or lost, the market and side, how it closed (target, stop, with the analyst, by you), whose call it came from, how long ago, its Edge, and the profit or loss.',
    from: ['renderYou', 'edgeHistHTML'], selectors: ['.crow'], inventory: ['you.history-tab'],
    states: ['no closed trades', 'won', 'lost'],
    events: ['closed', 'pos', 'you'], data: ['ClosedTrade', 'CloseReason'], shows: 'both', uses: ['PnlPill', 'Icon', 'HistoryEdge'],
  },
  {
    name: 'LibraryList', file: 'you/LibraryList.tsx', section: 'You', kind: 'component', title: 'Library',
    what: 'Zuby answers you saved (each with a remove button), the analysts you follow (tap to open their page) and the markets you follow (tap to open the chart on Trade).',
    from: ['renderYou', 'recLine'], selectors: ['.crow', '.crow.zsv', '.crow[data-an]', '.crow[data-pr]'], inventory: ['you.library-tab'],
    states: ['nothing saved', 'saved answers', 'following nobody', 'no starred markets'],
    events: ['you', 'tick', 'callClosed'], data: ['SavedReply', 'Analyst', 'Pair'], shows: 'both', uses: ['Avatar', 'VTick', 'CoinDot', 'PnlPill', 'Icon'],
  },
  /* ---------------------------------------------------------------- sheets */
  {
    name: 'NotesSheet', file: 'shared/NotesSheet.tsx', section: 'You', kind: 'sheet', title: 'Notifications sheet',
    what: 'Opened from the bell: bout invites you can accept or decline, then the newest 20 things Callout told you, newest first, each with its tone, how long ago and its action buttons. A button closes the sheet and runs its action. Opening the sheet marks everything seen.',
    from: ['openNotes', 'notesAll', 'unseen', 'NSEEN', 'ISEEN', 'paintBell'], selectors: ['#shNotes', '.nt-l', '.nt', '.nt.inv', '[data-na]', '[data-n]'], inventory: ['you.notes-sheet'],
    states: ['nothing new', 'notifications', 'notification with action buttons', 'bout invites'],
    events: ['ui', 'sheet', 'you'], data: ['ThreadMessage', 'ThreadAction', 'BoutInvite', 'YouState'], shows: 'both', uses: ['Sheet', 'SheetHead', 'Icon'],
  },
  {
    name: 'SettingsSheet', file: 'shared/SettingsSheet.tsx', section: 'You', kind: 'sheet', title: 'Settings sheet',
    what: 'Opened from the gear: four switches (Voices, Scroll click, Zuby on charts, Top-down chart) that take effect at once and are saved in the browser, a sound check that plays a short clip and reports what happened, and a reset of the paper account to $10,000 with no trades.',
    from: ['openSettings', 'SET', 'saveSet'], selectors: ['#shSettings', '.sw-row', '.sw', '#setSnd', '#setReset'], inventory: ['you.settings-sheet'],
    states: ['each switch on or off'],
    events: ['ui', 'set'], data: ['Settings'], shows: 'both', uses: ['Sheet', 'SheetHead'],
  },
  /* ---------------------------------------------------------------- Zuby */
  {
    name: 'AgentView', file: 'shared/AgentView.tsx', section: 'Shared', kind: 'view', title: 'Zuby panel',
    what: 'The research assistant: its record and its last ten forecasts, the thread of everything it and the app told you, suggestion chips, and a box to type or talk. A bottom sheet on the phone (drag the header down to close), a panel over the page on wide layouts. Ask anything; Zuby shows its steps, answers, and offers buttons for anything that would move money.',
    from: ['#vAgent', 'thr', 'paintAgentHead', 'agentEnter', 'ask', 'micPaint', 'gIn', 'gMic', 'sr', 'zuby'], selectors: ['#vAgent', '.g-head', '#gAv', '#gSub', '#gStrip', '#gX', '#thread', '#gChips', '.pillb', '.composer', '#gIn', '#gMic'], inventory: ['zuby.panel'],
    states: ['closed', 'open', 'working (steps)', 'typing (send)', 'listening (rec)', 'dragging down (phone)'],
    events: ['ui', 'zuby', 'post', 'thread', 'agent', 'krGraded'], data: ['ThreadMessage', 'MicState', 'ZubyRecordKeeper'], shows: 'both', uses: ['ThreadMessageView', 'Icon'],
  },
  {
    name: 'ThreadMessageView', file: 'shared/AgentView.tsx', section: 'Shared', kind: 'component', title: 'Thread message',
    what: 'One message in the Zuby thread: something you asked, something Zuby said, or a notification. Shows the steps of an answer in progress, an optional coloured title, the body, action buttons (pressing one runs it and removes the row), the time, and Save on Zuby\'s messages (keeps the answer in You, Library).',
    from: ['renderMsg', 'ask'], selectors: ['.msg', '.msg.me', '.msg.k', '.msg.note', '.steps', '.acts', '.when', '.msave'], inventory: ['zuby.message'],
    states: ['from you', 'from Zuby', 'notification', 'working (steps)', 'with action buttons', 'saved'],
    events: ['agent', 'thread', 'you'], data: ['ThreadMessage', 'ThreadAction', 'AgentStep', 'SavedReply'], shows: 'both', uses: ['Icon'],
  },
  /* ---------------------------------------------------------------- engine */
  {
    name: 'core/you', file: 'core/you.ts', section: 'Core', kind: 'logic', title: 'You, notifications and settings',
    what: 'UI state and actions of the You screen: the list showing (YOU.tab, setYouTab), which position rows are open, the row actions (share, edit, chart, close), equity and listens for the header and stat row; the notifications (notesAll, unseen, openNotes, accepting or declining an invite, running a note\'s button); and settings (setToggle with each switch\'s side effect, soundCheck, resetAccount). init() starts the 6-second audience loop for your own calls.',
    from: ['youTab', 'OPENP', 'renderYou', 'paintYou', 'NSEEN', 'ISEEN', 'notesAll', 'unseen', 'paintBell', 'openNotes', 'openSettings'], selectors: [], inventory: [],
    events: ['you', 'pos', 'set', 'bout', 'sheet'], data: ['YouState', 'YouTab', 'Settings', 'Position', 'ClosedTrade', 'ThreadMessage', 'BoutInvite'],
  },
  {
    name: 'core/agent', file: 'core/agent.ts', section: 'Core', kind: 'logic', title: 'Zuby chat controller',
    what: 'ask() posts your question, runs the brain with visible steps, fills in the reply and its buttons, and speaks it. Also: what happens when the panel opens (agentEnter: unread cleared, the spoken greeting once), pressing a message\'s button, saving an answer, the header line and forecast strip, the suggestion chips, and the composer with speech recognition (MIC, micStart, micStop, micTap). init() posts Zuby\'s two opening messages and tells core/audio when the microphone is busy.',
    from: ['renderMsg', 'paintAgentHead', 'greeted', 'greetV', 'agentEnter', 'ask', 'sr', 'gIn', 'gMic', 'micPaint', 'thr'], selectors: [], inventory: [],
    events: ['agent', 'thread', 'zuby', 'unread', 'you', 'post'], data: ['ThreadMessage', 'ThreadAction', 'BrainReply', 'BrainStep', 'SavedReply', 'AgentStep', 'MicState', 'SpeechRec'],
  },
];
