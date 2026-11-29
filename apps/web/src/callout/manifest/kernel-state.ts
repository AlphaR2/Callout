/** Manifest of the state kernel: the framework-free modules ported from the prototype's core.js and audio.js. */
import type { ManifestEntry } from './types';

export const entries: ManifestEntry[] = [
  {
    name: 'core/state', file: 'core/state.ts', section: 'Core', kind: 'logic', title: 'Settings and app state',
    what: 'The two mutable objects everything reads: the settings switches (SET) and the app state (ST): cash, positions, history, follows, favourite coins, the pair and timeframe on the chart, the pinned call, your bout room. init() loads the saved settings, follows and coins from the browser.',
    from: ['SET', 'saveSet', 'ST'], selectors: [], inventory: [], events: ['set'], data: ['Settings', 'AppState', 'ParkedAccount', 'SavedReply', 'FeedPost'],
  },
  {
    name: 'core/audio', file: 'core/audio.ts', section: 'Core', kind: 'logic', title: 'Audio engine',
    what: 'One engine for every sound: unlocks audio on the first gesture, decodes clips from a URL, a data URI or recorded bytes, plays them through the Voice class, makes the candle tick, speaks Zuby\'s answers with the system voice, and records a thesis from the microphone (with a scripted demo when there is no microphone).',
    from: ['AC', 'audioCtx', 'Audio2', 'b64buf', 'decode', 'Voice', 'clickBuf', 'tick', 'sysVoice', 'pickVoice', 'say', 'hush', 'Recorder'], selectors: [], inventory: [], events: ['unlocked'], data: ['RecorderResult'],
  },
  {
    name: 'core/calls', file: 'core/calls.ts', section: 'Core', kind: 'logic', title: 'Analysts and calls',
    what: 'The analysts, the sixteen seeded calls, each analyst\'s generated history, and the rules: caption lines and word timing, live result of a call, settling at target or stop (once a second), closing a call early, and the track record (hit rate, return, max drawdown, score).',
    from: ['AN', 'CALL_SRC', 'toLines', 'wordAt', 'mkCall', 'CALLS', 'dirOf', 'pnlCall', 'statusTxt', 'closeCall', 'PAST', 'genPast', 'recOf', 'recLine', 'initials'], selectors: [], inventory: [], events: ['callClosed'], data: ['Analyst', 'CallSeed', 'CallInput', 'Call', 'CallLine', 'CallStatus', 'PastCall', 'ClosedCall', 'AnalystRecord', 'Side'],
  },
  {
    name: 'core/thread', file: 'core/thread.ts', section: 'Core', kind: 'logic', title: 'Zuby thread',
    what: 'The single list of messages between you, Zuby and the app. post() adds one and counts it as unread when the Zuby panel is closed; note() and kSay() are the shortcuts for app notifications and for Zuby speaking.',
    from: ['THREAD', 'post', 'note', 'kSay'], selectors: [], inventory: [], events: ['post', 'unread'], data: ['ThreadMessage', 'ThreadPost', 'ThreadAction'],
  },
  {
    name: 'core/positions', file: 'core/positions.ts', section: 'Core', kind: 'logic', title: 'Paper positions',
    what: 'Opens and closes paper positions, values them, fires stops and takes every 400 ms (parked account included), closes positions that follow a call, settles a fade against Zuby\'s forecast, posts the notes about closed trades, offers a hedge when a long breaks its short-term trend, and seeds the demo account (three open positions, three closed trades).',
    from: ['openPos', 'pnl', 'closePos', 'duelEnd', 'seed'], selectors: [], inventory: [], events: ['pos', 'closed', 'boutOpened', 'boutClosed', 'callClosed', 'krGraded'], data: ['Position', 'OpenPosInput', 'ClosedTrade', 'CloseReason', 'PnL', 'ForecastDuel'],
  },
  {
    name: 'core/player', file: 'core/player.ts', section: 'Core', kind: 'logic', title: 'Call player',
    what: 'Plays one call at a time: loads its clip, keeps the clock the captions follow (every 80 ms), counts a listen the first time, and pauses when you leave the calls reel. canAuto() says whether the next call may start by itself.',
    from: ['voice', 'Player', 'canAuto', 'go'], selectors: [], inventory: [], events: ['player', 'ptick', 'view'], data: ['Call'],
  },
  {
    name: 'core/room', file: 'core/room.ts', section: 'Core', kind: 'logic', title: 'Your bout room',
    what: 'The friends you can call out and the room you invite them to. roomInvite() walks each invite through sent, notified, seen and (three times in four) joined, with a note when a friend joins; roomEnd() cancels everything.',
    from: ['FRIENDS', 'roomTimers', 'roomInvite', 'roomEnd'], selectors: [], inventory: [], events: ['room'], data: ['Friend', 'RoomFriend', 'Room'],
  },
  {
    name: 'core/brain', file: 'core/brain.ts', section: 'Core', kind: 'logic', title: 'Zuby brain',
    what: 'A rule-based stand-in for a language model. Reads a question, picks the intent (prepare a trade, close one, portfolio, forecast, who is calling a coin, explain candles, switch timeframe, bouts, Live, price), runs the visible steps and returns what Zuby says plus buttons to confirm. explainTxt() describes a stretch of candles.',
    from: ['COINW', 'findCoin', 'brain', 'explainTxt'], selectors: [], inventory: [], data: ['BrainReply', 'BrainStep', 'ThreadAction'],
  },
];
