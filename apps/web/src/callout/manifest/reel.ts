/** Manifest of slice U3: the reel (full-screen calls and stories on one market) and its comments. */
import type { ManifestEntry } from './types';

export const entries: ManifestEntry[] = [
  {
    name: 'CallsView', file: 'trade/calls/CallsView.tsx', section: 'Trade', kind: 'view', title: 'Reel (calls view)',
    what: 'The calls view, which in V10 is the reel: "Watch full screen" on the Trade memo opens it and you swipe through the calls and stories on that market. On the phone it is full screen; on wide layouts this section is hidden and the reel shows in the chart\'s place inside Trade, with the Trade side panel still beside it.',
    from: ['#vCalls (shell.html)', 'fbar', 'dock', 'sync'], selectors: ['#vCalls', '#fBar', '#feed'],
    inventory: ['reel.view'],
    states: ['closed (view not showing)', 'phone: reel full screen (#app.pmedia)', 'wide: reel in the chart\'s place (#app.watching)'],
    events: ['ui'], data: ['ReelState'], shows: 'both', uses: ['MediaPane', 'Reel'],
  },
  {
    name: 'MediaPane', file: 'trade/reel/MediaPane.tsx', section: 'Trade', kind: 'component', title: 'Media pane (where the reel lives)',
    what: 'Decides where the reel sits. On the phone the reel is a child of the calls view and the pane (#tMedia) waits next to it, hidden. On wide layouts the pane moves into the Trade view, in front of the chart block, and holds the reel there, so the reel covers the chart and the side panel stays. The pane\'s own browse screen (filter bar, stage, rows, tiles) is switched off in V10; only its empty skeleton is kept.',
    from: ['pane', 'dock', 'sync'], selectors: ['#tMedia', '.t-media', '#fdTop', '#mStage', '#mRows', '.mmore', '#mMoreH', '#mGrid'],
    inventory: ['reel.view'],
    states: ['phone: pane hidden beside the reel in #vCalls', 'wide: pane inside #vTrade holding the reel', 'wide with no Trade view on the page: pane stays in #vCalls'],
    events: ['ui'], data: ['UIState'], shows: 'both', uses: ['Reel'],
  },
  {
    name: 'Reel', file: 'trade/reel/Reel.tsx', section: 'Trade', kind: 'component', title: 'Reel pager',
    what: 'The scroll-snap pager: one call or story per screen. The slide on screen is the current one: it is loaded in the player and plays once you have started playback. The header names the market, counts the slides ("7 calls and stories") and has the back button that returns to Trade.',
    from: ['reel', 'buildReel', 'reelPick', 'reelTo'], selectors: ['#reel', '.reel', '#reelF', '.reel-f', '#reelS', '.reel-s', '.th-hd', '#thX', '.th-x'],
    inventory: ['reel.view'],
    states: ['never opened (empty)', 'slides', 'nothing on this market yet'],
    events: ['reel'], data: ['ReelState', 'MediaItem', 'SlidePaint', 'TapeState'], shows: 'both', uses: ['ReelSlide', 'Icon'],
  },
  {
    name: 'ReelSlide', file: 'trade/reel/ReelSlide.tsx', section: 'Trade', kind: 'component', title: 'Reel slide',
    what: 'One full-screen call or story: side tag (or Breakdown), market and candle length, the caller\'s disc with the voice meter, the words lighting up as they are spoken, entry / take / stop on wide layouts, the actions (Profile, Copy on an open call, Comments with a count, Share), the title and record line, the comment ticker that rolls through the latest comments and opens them, and a progress bar. A tap anywhere else plays or pauses.',
    from: ['slideHTML', 'paintReel', 'buildReel', 'spark'], selectors: ['.rs', '.rs [data-a]', '.rs-bg', '.rs-tags', '.rs-live', '.rs-cam', '.rs-lv', '.rs-cap', '.rs-big', '.rs-act', '.rs-n', '.rs-info', '.rs-tape', '.rs-pb'],
    inventory: ['reel.view', 'reel.actions', 'reel.comment-ticker'],
    states: ['never on screen (no caption, no play mark)', 'on screen, not started', 'playing (.playing)', 'paused', 'ended (replay mark)', 'open call (Copy)', 'settled call (no Copy)', 'breakdown (no levels, no Copy)', 'ticker rolled (.t.in)', 'no comments ("Be the first to comment")'],
    events: ['reel'], data: ['MediaItem', 'SlidePaint', 'Comment', 'AnalystRecord'], shows: 'both', uses: ['SideTag', 'Icon'],
  },
  {
    name: 'CommentsSheet', file: 'trade/reel/CommentsSheet.tsx', section: 'Trade', kind: 'sheet', title: 'Comments sheet',
    what: 'The comments on one reel item, oldest first, with the count and the item\'s title in the header and a box to add yours. Your comment is signed @you, lands at the end of the list and shows on the slide\'s ticker and count.',
    from: ['csheet', 'openCom'], selectors: ['#shCom', '#comL', '.com-l', '.cm', '#comF', '.com-in', '#comI'],
    inventory: ['reel.comments-sheet'],
    states: ['seed comments', 'with your comment (.cm.me)', 'no comments yet'],
    events: ['reel', 'ui'], data: ['CommentsState', 'Comment', 'MediaItem'], shows: 'both', uses: ['Sheet', 'SheetHead', 'Icon'],
  },
  {
    name: 'core/media', file: 'core/media.ts', section: 'Core', kind: 'logic', title: 'Reel and comments',
    what: 'Everything behind the reel. The items of each market (its calls plus three built-in breakdown stories), their fixed view counts and titles, the pool and its filters, the reel state (which market, which slides, which one is on screen), picking the slide from the scroll position, opening the reel on an item (reelTo), painting the slide on screen from the player, the comment ticker, seed comments and posting a comment. MEDIA_ON() tells Trade when the reel covers the chart; the app root gets the classes pmedia and watching.',
    from: ['views', 'ini', 'vfmt', 'EXTRA', 'extras', 'items', 'titleOf', 'spark', 'active', 'predPosts', 'all', 'FCATS', 'isCoin', 'pool', 'emptyMsg', 'bindF', 'find', 'setHero', 'sync', 'MEDIA_ON', 'mediaShow', 'NAMES', 'SAY', 'COM', 'comOf', 'vcOf', 'RL', 'RI', 'buildReel', 'reelPick', 'paintReel', 'reelTo', 'openCom'],
    selectors: [], inventory: ['reel.view', 'reel.actions', 'reel.comment-ticker', 'reel.comments-sheet'],
    events: ['reel', 'side', 'view', 'mode', 'calls', 'player', 'ptick'],
    data: ['MediaItem', 'MediaKind', 'Comment', 'MediaFilter', 'MediaCategory', 'ReelState', 'SlidePaint', 'TapeState', 'CommentsState'],
  },
];
