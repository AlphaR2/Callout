// Everything the admin area explains, in one place: the page summaries, the glossary (every state, term and number), what each
// audit action means, who may do what, and the runbooks (what to do when…). The `InfoTip` popovers, the "What is this page?"
// strips and the Guide page all read from here, so a word is explained once and the same way everywhere. A test fails when a
// room state, a broadcast state or an audit action has no explanation (test/admin-help.test.ts).
import type { AdminAction, AdminTrailRow } from '@earnduel/contract';

/* ---------------- the pages ---------------- */
export const PAGE_IDS = [
  'home',
  'growth',
  'engagement',
  'cards',
  'rooms',
  'battles',
  'broadcasts',
  'callouts',
  'bouts',
  'coins',
  'season',
  'people',
  'moderation',
  'health',
  'audit',
  'admins',
  'guide',
] as const;
export type PageId = (typeof PAGE_IDS)[number];

export const PAGES: Record<PageId, { title: string; summary: string; points: string[] }> = {
  home: {
    title: 'Home',
    summary: 'What needs you right now, and how Callout is doing.',
    points: [
      'Needs attention lists problems and queues that wait for an admin. Click one to open the page that deals with it. An empty list means nothing needs you.',
      'Every number is a count straight from the database.',
    ],
  },
  growth: {
    title: 'Growth',
    summary: 'Where people come from, whether they come back, and how far each step of joining gets.',
    points: [
      'People over time is the real count: how many have joined, and how fast.',
      'Sources shows how the people who joined in the last 30 days first found us. To track a campaign, add ?src=name to the link you post (the link builder below makes it).',
      'The funnel follows the same people step by step: joined, finished setting up, played, hosted, came back. The biggest drop is where to work.',
      'Retention is each week’s new people and the share who came back within 1, 7 and 30 days. It fills in as the weeks pass; a window shows a number only when it is over.',
      'Everything is a total. Nothing here names a visitor; visits are counted as tallies with no cookie and no address.',
    ],
  },
  engagement: {
    title: 'Engagement',
    summary: 'What people do on Callout: rooms, results, callouts and follows, and who hosts and plays most.',
    points: [
      'The charts show the last 30 days, one bar a day; the last bar is today.',
      'Top hosts and players are the people who hosted or played most in those 30 days (their public handles).',
    ],
  },
  cards: {
    title: 'Cards',
    summary: 'Shareable trading-pass cards made from the real numbers, for social posts and for press and investors.',
    points: [
      'Pick a card and a size (a feed post, a story, a link preview). The picture, the caption and every figure on it are made from the numbers as they are now.',
      'A card refuses to draw when a figure it needs is missing or zero. Nothing is invented, and a tile with no real figure is left out.',
      'Its QR code and the caption’s link carry a tag, so the people a card brings are counted under it in Growth.',
      'Only totals are drawn. The one person who can appear (the top trader) only if their profile is public. Saving a card to post is written to the audit list.',
    ],
  },
  rooms: {
    title: 'Rooms',
    summary: 'Every room (a battle), newest activity first: who hosts it, where it is, who is in it.',
    points: [
      'Open a room to see its passes (and whether each pass email went out), its broadcast, and its links.',
      'Rooms run themselves. Ending a room or restarting its engine are emergency controls, for super admins only, with a typed reason.',
      'Hide takes a show off the public Live list while it carries on; Unhide puts it back. Admins and super admins, with a reason.',
      'Search by room name, id or the host’s handle; narrow by state or by whether it is broadcast.',
    ],
  },
  battles: {
    title: 'Battles',
    summary: 'Scored results: one row per real person per finished room.',
    points: [
      'A result counts toward ratings, points and badges. Voiding one takes it out and everything is rebuilt without it; putting it back reverses that.',
      'Use it when a result is wrong or tainted (a duplicate account, a bug, cheating). Always say why: it goes in the audit list.',
    ],
  },
  broadcasts: {
    title: 'Broadcasts',
    summary: 'What is on air, what failed, and how many recorder minutes each host used this month.',
    points: [
      'Broadcasting costs money for every minute it runs, so it is off by default. A host needs broadcast access from an admin, and switches it on per battle.',
      'The monthly limit caps how many minutes one person can broadcast. It applies at the next start: a broadcast already on air is never cut off.',
      'Stopping a live broadcast is an emergency control (super admins, typed reason). The battle itself carries on.',
    ],
  },
  callouts: {
    title: 'Callouts',
    summary: 'Challenges people send each other: who challenged whom, and how each ended.',
    points: [
      'A callout is a one-to-one challenge. It starts open, then is accepted, played and done, or declined, cancelled or expired.',
      'A callout can be broadcast; the other person sees that before accepting.',
      'Reports about a callout are in Moderation.',
    ],
  },
  bouts: {
    title: 'Bouts',
    summary: 'Bouts and solo sessions: who hosts, who plays, the stake, and each player’s place, Edge and coins.',
    points: [
      'A bout is a Paper room ranked on Edge. It starts in the lobby, goes live at the bell, and is done once placed and paid, or cancelled when fewer than two sit down.',
      'Ending a live battle from Rooms places the bout and settles its coins and season points. A bout has no signed result, so Results cannot void it; coins stay as paid.',
      'Open the room to see the battle itself.',
      'Hide takes a bout or solo session off the public Live list while it carries on. The Hidden filter lists those.',
      'CSV downloads the bouts made on the days you choose, one row per player, up to 50,000 rows. Admins and super admins; every download is written to the audit list.',
    ],
  },
  coins: {
    title: 'Coins',
    summary: 'The coin books: what moved, who holds most, and whether every wallet adds up.',
    points: [
      'Coins are game coins, never money. Nobody here can give or take them.',
      'Days are UTC; the week starts on Monday.',
      'Each person’s own ledger is on their sheet in People.',
      'CSV downloads the ledger for the days you choose, up to 50,000 rows. Admins and super admins; every download is written to the audit list.',
    ],
  },
  season: {
    title: 'Season',
    summary: 'The current season, its board, and who is off the boards.',
    points: [
      'A season is six weeks. Season 1 starts on the date in the server settings; starting and ending a season is done there.',
      'A super admin can take someone off every public board, and put them back, with a reason. Their points, Rating and profile do not change.',
      'Recompute works the stored ratings and season points out again from every result. Callout’s own boards are worked out fresh each time they are read.',
    ],
  },
  people: {
    title: 'People',
    summary: 'Everyone with an account. Find anyone, see their whole picture, and make the safe changes.',
    points: [
      'The list is newest first. Narrow it with the filters, or search by handle, name or an exact email address.',
      'Open a person for their profile, how they have played, what they may do, their broadcast minutes, the rooms they were in, private notes and every admin action taken on them.',
      'Email addresses are masked. Revealing one needs a reason, shows it once and is written to the audit list.',
      'CSV downloads the people who joined on the days you choose, with their coins and bouts played, emails masked, up to 50,000 rows. Admins and super admins; every download is written to the audit list.',
    ],
  },
  moderation: {
    title: 'Moderation',
    summary: 'What people reported, waiting for an admin to read and settle.',
    points: [
      'A report is about a profile or a callout. Dismiss it if there is nothing to do, or cancel the callout it is about.',
      'Always add a few words: they are kept in the audit list for the next admin.',
      'Shared addresses lists accounts that made or joined bouts from the same place, those that stake together first. It changes nothing.',
    ],
  },
  health: {
    title: 'Health',
    summary: 'Is the platform itself well: the services it depends on, the server’s vitals and its recent errors.',
    points: [
      'Providers are the outside services (database, video, storage, email, venues). A down provider usually explains a user-facing problem.',
      'Performance shows memory and how late the server’s timers fire; a rising line before a restart is the thing to watch.',
      'Errors are the server’s own record of what went wrong lately. It empties when the server restarts; the logs keep the full record.',
    ],
  },
  audit: {
    title: 'Audit',
    summary: 'Every change an admin made, who made it, when, and why.',
    points: [
      'Append-only: nothing here can be edited or removed. A failed attempt is recorded too.',
      'Filter by admin, by kind of action, or by words in the target or the reason. Export the filtered list as a CSV.',
    ],
  },
  admins: {
    title: 'Admins',
    summary: 'Who can sign in to this area and what each may do. Super admins only.',
    points: [
      'The super admin is set in the server settings and cannot be removed here. Everyone else is invited by email and sets their own passcode.',
      'Changes (role, disable, reset, end sessions, remove) apply on the person’s next click.',
    ],
  },
  guide: {
    title: 'Guide',
    summary: 'What everything means, who may do what, and what to do when something goes wrong.',
    points: ['Search the glossary, read what an audit action means, or follow a runbook step by step.'],
  },
};

/* ---------------- the glossary ---------------- */
export interface Term {
  title: string;
  body: string;
}

export const GLOSSARY = {
  /* room states */
  'state.draft': {
    title: 'Draft',
    body: 'The room is set up but the doors are closed. Nobody can join yet. The host can still change its settings, including whether it is broadcast.',
  },
  'state.doors': {
    title: 'Doors open',
    body: 'The host pressed Go live: people can come in, and the broadcast (if switched on) starts. The bell has not rung yet.',
  },
  'state.live': { title: 'Live', body: 'The bell rang. The rounds are being played.' },
  'state.break': { title: 'Break', body: 'Between two rounds. The show is still on.' },
  'state.ended': { title: 'Ended', body: 'The show is over and the results are in.' },
  'state.closed': { title: 'Closed', body: 'The room is finished and put away. Nothing more happens in it.' },
  /* broadcast states */
  'bc.off': {
    title: 'Off',
    body: 'No broadcast is running for this room (it was not switched on, or it was stopped).',
  },
  'bc.starting': {
    title: 'Starting',
    body: 'The recorder has been asked to join the room and start streaming. It normally goes live within seconds.',
  },
  'bc.live': {
    title: 'On air',
    body: 'The broadcast is running: viewers can watch and the recorder is making the file.',
  },
  'bc.stopping': { title: 'Stopping', body: 'The broadcast is finishing: the last seconds are being written.' },
  'bc.failed': {
    title: 'Failed',
    body: 'The broadcast could not start or stopped unexpectedly. The reason is shown. The host can try again from their console unless it was stopped on purpose or a limit was reached.',
  },
  /* words */
  duplicates: {
    title: 'Shared addresses',
    body: 'Accounts that made or joined bouts from one internet address. Only a scrambled form of the address is kept, so a short tag stands for it. Homes, offices and phone networks share addresses: it is a reason to look, not proof.',
  },
  season: {
    title: 'Season',
    body: 'Six weeks of season points. Before Season 1 starts (the pre-season) Edge and Rating count, but no season points.',
  },
  'season.excluded': {
    title: 'Off the boards',
    body: 'A person a super admin took off the public boards. Only the boards change: their own points, Rating and profile stay as they are.',
  },
  'coins.circulation': {
    title: 'In circulation',
    body: 'The sum of every wallet. Stakes and shop spending take coins out; welcome coins, the daily bonus, stakes paid back and prizes put them in.',
  },
  'coins.reconcile': {
    title: 'Wallets against the ledger',
    body: 'Every wallet must equal the sum of its own ledger rows. A wallet listed here does not: the figure is the wallet minus the ledger. Tell an engineer.',
  },
  'coins.predictions': {
    title: 'Coin predictions',
    body: 'The house seeds every coin question (200 coins a round question, 500 a market question) and can lose no more than the seed. Its losses this week plus the seeds still at risk are held to a weekly budget; past it, no new question opens until Monday 00:00 UTC, and open ones settle as normal.',
  },
  'coins.daily': {
    title: 'Daily bonus watch',
    body: 'People on the longest claiming streak, and people who claimed this week and made a bout from the same address as another claimer. A reason to look, not proof of anything.',
  },
  hidden: {
    title: 'Hidden from Live',
    body: 'An admin took this show off the public Live list. It keeps running as before, and the people in it still see it on their own pages.',
  },
  engine: {
    title: 'Engine',
    body: 'The program that runs one room: prices, trades, rounds and the clock. It lives in the server’s memory while the room is active, and is rebuilt from the saved record if the server restarts.',
  },
  evict: {
    title: 'Evict engine',
    body: 'Stop a room’s engine and let it start again from its saved state the next time someone connects. People’s connections drop and come back. An emergency control.',
  },
  sockets: {
    title: 'Live sockets',
    body: 'Open real-time connections from people’s browsers: each person watching or playing holds one.',
  },
  heap: {
    title: 'Heap',
    body: 'Memory the server’s program is using for its own data, against the limit it is allowed. The server restarts itself cleanly before reaching the limit.',
  },
  rss: {
    title: 'Memory (rss)',
    body: 'All the memory the server process holds from the machine, including what is not the heap.',
  },
  loop: {
    title: 'Event-loop delay',
    body: 'How late the server’s timers fire. When the server is overloaded, everything it does gets slower and this number rises first. Under about 50 ms is healthy.',
  },
  uptime: { title: 'Uptime', body: 'How long this server process has been running since its last restart.' },
  jobs: {
    title: 'Jobs',
    body: 'Background work such as sending emails and starting broadcasts. “pg-boss” is the real queue in the database; “inline” runs them in the same process (local only).',
  },
  store: {
    title: 'Database',
    body: '“postgres” is the real database. “pglite” is a small local one used when developing; it is not for production.',
  },
  pass: {
    title: 'Pass',
    body: 'A seat’s invitation (the boarding pass): a link, usually sent by email, that lets one person take a seat. Guests do not need an account.',
  },
  seated: {
    title: 'Seated',
    body: 'Passes that have taken a seat (joined or ready), as a count against the number of seats.',
  },
  onboarded: {
    title: 'Onboarded',
    body: 'The person finished setting up their account: chose a handle and said they are 18 or over and accept the terms. Until then they cannot host or play.',
  },
  handle: { title: 'Handle', body: 'A person’s public name (@name), unique, and the address of their profile.' },
  masked: {
    title: 'Masked email',
    body: 'Email addresses are shown as a***@example.com so an admin can tell people apart without reading their address. Revealing one needs a reason and is recorded.',
  },
  access: {
    title: 'Broadcast access',
    body: 'Permission, given by an admin, for a person to switch on “Broadcast this battle”. Without it their battles are not broadcast (they can still record on their own computer). Taking it away applies from their next battle.',
  },
  limit: {
    title: 'Monthly limit',
    body: 'The most recorder minutes one person can broadcast in a calendar month (UTC). It is checked when a broadcast starts: one already on air is never cut off. A person’s own limit overrides the server default.',
  },
  usage: {
    title: 'Recorder minutes',
    body: 'Time the broadcast recorder ran for this person’s rooms this month: the recordings kept, plus the time on air of one still running.',
  },
  void: {
    title: 'Void a result',
    body: 'Take a scored result out of the ratings, points and badges. Everything is rebuilt without it. Putting it back reverses it. Always give a reason.',
  },
  finish: { title: 'Finish', body: 'Where the person placed among everyone in the room, e.g. 2/8 is second of eight.' },
  report: {
    title: 'Report',
    body: 'A person flagged a profile or a callout. An admin reads it, then dismisses it or cancels the callout.',
  },
  emergency: {
    title: 'Emergency controls',
    body: 'Rooms run themselves, so ending a room, restarting its engine and stopping a broadcast are limited to super admins, need a typed reason, and are marked “emergency” in the audit list.',
  },
  audit: {
    title: 'Audit list',
    body: 'The permanent record of what admins did: who, what, to whom, when and why. It cannot be edited.',
  },
  goal: {
    title: 'Goal',
    body: 'The number of people we aim to have by a date, set in the code (modules/admin/goals.ts). “Needed a day” is what the remaining days must average; “projected” is where the last 7 days’ pace would land by the date.',
  },
  callout: {
    title: 'Callout',
    body: 'A one-to-one challenge from one person to another to play a battle, now or at a set time.',
  },
  dau: {
    title: 'Active people',
    body: 'People who used Callout signed in on a day. “Today” is the current UTC day, “7 days” and “30 days” count each person once. It records that someone came, not what they did. Counting began on the day shown as “since”; before it nothing is known.',
  },
  stickiness: {
    title: 'Stickiness',
    body: 'People active today as a share of people active in the last 30 days. Higher means people come back often rather than once. It shows once there is a month of data.',
  },
  funnel: {
    title: 'Funnel',
    body: 'Of the people who joined in the last 30 days: how many finished setting up their account, how many played a battle, how many hosted a room, and how many came back on a later day. Each step is a share of everyone who joined.',
  },
  retention: {
    title: 'Retention',
    body: 'Each row is a week of new people (by the Monday they joined). The columns are the share who came back within 1, 7 and 30 days of the day they joined. A column stays blank until that window is over for everyone in the week.',
  },
  source: {
    title: 'Source',
    body: 'Where a person first came from: the tag in the link they arrived by (?src= or utm_source), the site that sent them (x, youtube, search…), “referral” (a member’s share link), or “direct”. “unknown” means we never learned it (they joined before this was counted, or the browser did not say).',
  },
  viral: {
    title: 'Referral rate',
    body: 'New people who joined by a member’s share link in the last 30 days, for each person who was active in the 30 days before that. A rate of 0.2 means five active people bring one new person a month.',
  },
  visits: {
    title: 'Visits',
    body: 'Page loads on the public pages, counted as tallies per day. “Visitors” are loads that were a browser’s first of the day. There is no cookie and no address behind them, and a browser that asks not to be tracked is not counted.',
  },
  field: {
    title: 'Average field',
    body: 'The average number of players in a room that was scored, over the last 30 days.',
  },
  card: {
    title: 'Trading-pass card',
    body: 'A picture drawn like a Callout boarding pass, showing real numbers: a milestone, the week, the most active trader, or a snapshot for press. It cannot show a figure that is missing, and its QR carries a tag so its traffic is counted.',
  },
  'role.super': {
    title: 'Super admin',
    body: 'Everything an admin can do, plus the emergency controls over a live show and managing the other admins. The first one is set in the server settings.',
  },
  'role.admin': {
    title: 'Admin',
    body: 'Sees everything and makes the safe, reversible changes: broadcast access and limits, badges, reports, results, pass emails, notes.',
  },
  'role.analyst': {
    title: 'Analyst',
    body: 'Sees everything and makes cards; changes nothing. For a teammate who works on growth or reporting.',
  },
} as const satisfies Record<string, Term>;
export type TermKey = keyof typeof GLOSSARY;

/* ---------------- who may do what ---------------- */
export const ROLE_MATRIX: Array<{ what: string; analyst: boolean; admin: boolean; super: boolean }> = [
  { what: 'See every page, number and list', analyst: true, admin: true, super: true },
  { what: 'Make and download cards', analyst: true, admin: true, super: true },
  { what: 'Give or take away broadcast access, set a monthly limit', analyst: false, admin: true, super: true },
  { what: 'Give or take away badges', analyst: false, admin: true, super: true },
  { what: 'Settle reports, void or restore a result', analyst: false, admin: true, super: true },
  { what: 'Resend a pass email', analyst: false, admin: true, super: true },
  { what: 'Hide a show from Live, or put it back', analyst: false, admin: true, super: true },
  { what: 'Download a CSV export', analyst: false, admin: true, super: true },
  {
    what: 'Write notes on a person; reveal an email address (with a reason)',
    analyst: false,
    admin: true,
    super: true,
  },
  {
    what: 'End a room, restart its engine, stop a broadcast (emergency, typed reason)',
    analyst: false,
    admin: false,
    super: true,
  },
  {
    what: 'Take someone off the boards or put them back, recompute the boards',
    analyst: false,
    admin: false,
    super: true,
  },
  { what: 'Invite, change and remove admins', analyst: false, admin: false, super: true },
];

/* ---------------- the audit list ---------------- */
type AuditNote = (r: AdminTrailRow) => string;
const text = (v: unknown) => (typeof v === 'string' && v ? v : '');
const because = (v: unknown) => (text(v) ? ` — ${text(v)}` : '');

export const AUDIT: Record<AdminAction, { label: string; means: string; says: AuditNote }> = {
  'room.end.emergency': {
    label: 'Ended a room (emergency)',
    means: 'A super admin ended a room that was running. Its players are sent out and it is finished.',
    says: (r) => `ended room ${r.target}${because(r.detail.why)}`,
  },
  'engine.evict.emergency': {
    label: 'Restarted a room’s engine (emergency)',
    means: 'A super admin stopped a room’s engine so it restarts from its saved state. Connections drop and come back.',
    says: (r) => `restarted the engine of ${r.target}${because(r.detail.why)}`,
  },
  'broadcast.stop.emergency': {
    label: 'Stopped a broadcast (emergency)',
    means:
      'A super admin stopped a live broadcast. The battle carries on; the broadcast cannot be started again for that battle.',
    says: (r) => `stopped the broadcast of ${r.target}${because(r.detail.why)}`,
  },
  'pass.resend': {
    label: 'Resent a pass email',
    means: 'The pass email for a seat was sent again.',
    says: (r) => `resent a pass email (${r.target})`,
  },
  'show.hide': {
    label: 'Hid a show from Live',
    means: 'A show was taken off the public Live list. It keeps running, and its own people keep their pages.',
    says: (r) => `hid ${r.target} from Live${because(r.detail.why)}`,
  },
  'show.unhide': {
    label: 'Put a show back on Live',
    means: 'A hidden show can be listed on Live again.',
    says: (r) => `put ${r.target} back on Live${because(r.detail.why)}`,
  },
  'coins.export': {
    label: 'Exported the coin ledger',
    means: 'An admin downloaded the coin ledger as a CSV file.',
    says: (r) =>
      `exported ${r.detail.rows ?? 'the'} coin ledger rows (${text(r.detail.from) || 'the start'} to ${text(r.detail.to) || 'now'})`,
  },
  'bouts.export': {
    label: 'Exported the bouts',
    means: 'An admin downloaded the bouts list as a CSV file, one row per player.',
    says: (r) =>
      `exported ${r.detail.rows ?? 'the'} bout rows (${text(r.detail.from) || 'the start'} to ${text(r.detail.to) || 'now'})`,
  },
  'people.export': {
    label: 'Exported the people list',
    means: 'An admin downloaded the people list as a CSV file. Email addresses in it are masked.',
    says: (r) =>
      `exported ${r.detail.rows ?? 'the'} people (${text(r.detail.from) || 'the start'} to ${text(r.detail.to) || 'now'})`,
  },
  'market.create': {
    label: 'Made a USDC question (call)',
    means: 'A super admin made a real-money question from a call, with the house wallet’s seed.',
    says: (r) => `made a USDC question on call ${r.target}${because(r.detail.why)}`,
  },
  'board.exclude': {
    label: 'Took someone off the boards',
    means: 'A super admin took a person off the public boards. Their points and profile did not change.',
    says: (r) => `took ${r.target} off the boards${because(r.detail.why)}`,
  },
  'board.include': {
    label: 'Put someone back on the boards',
    means: 'A person a super admin had taken off the boards ranks again.',
    says: (r) => `put ${r.target} back on the boards${because(r.detail.why)}`,
  },
  'board.recompute': {
    label: 'Recomputed the boards',
    means: 'The stored ratings and season points were worked out again from every result.',
    says: (r) => `recomputed the boards${because(r.detail.why)}`,
  },
  'result.void': {
    label: 'Voided a result',
    means: 'A result was taken out of the ratings, points and badges, which were rebuilt without it.',
    says: (r) => `voided the result ${r.target}${because(r.detail.why)}`,
  },
  'result.unvoid': {
    label: 'Put a result back',
    means: 'A voided result counts again.',
    says: (r) => `put back the result ${r.target}${because(r.detail.why)}`,
  },
  'report.dismiss': {
    label: 'Dismissed a report',
    means: 'A report was read and closed with no action.',
    says: (r) => `dismissed ${r.target}${because(r.detail.note)}`,
  },
  'report.cancel_callout': {
    label: 'Cancelled a callout from a report',
    means: 'A report was upheld and the callout it was about was cancelled.',
    says: (r) => `cancelled the callout in ${r.target}${because(r.detail.note)}`,
  },
  'badge.grant': {
    label: 'Gave a badge',
    means: 'A person was given a badge (Verified, Verified creator or Partner).',
    says: (r) => `gave ${r.target} the ${text(r.detail.badge)} badge`,
  },
  'badge.remove': {
    label: 'Took away a badge',
    means: 'A badge was removed from a person.',
    says: (r) => `took the ${text(r.detail.badge)} badge from ${r.target}`,
  },
  'grant.broadcast': {
    label: 'Gave broadcast access',
    means: 'A person may now switch on “Broadcast this battle”.',
    says: (r) => `gave ${r.target} broadcast access${because(r.detail.note)}`,
  },
  'revoke.broadcast': {
    label: 'Took away broadcast access',
    means: 'A person can no longer broadcast their battles, from their next battle.',
    says: (r) => `took broadcast access from ${r.target}${because(r.detail.note)}`,
  },
  'limit.broadcast': {
    label: 'Set a broadcast limit',
    means: 'A person’s monthly recorder-minutes limit was set or cleared.',
    says: (r) =>
      r.detail.minutes == null
        ? `cleared the monthly broadcast limit of ${r.target}${because(r.detail.note)}`
        : `limited ${r.target} to ${String(r.detail.minutes)} broadcast minutes a month${because(r.detail.note)}`,
  },
  'note.add': {
    label: 'Wrote a note',
    means: 'A private note was added to a person for the next admin. The note itself is on the person’s sheet.',
    says: (r) => `wrote a note on ${r.target}`,
  },
  'card.make': {
    label: 'Saved a card',
    means: 'A trading-pass card was saved to post. The card and size are in the target.',
    says: (r) => `saved the ${r.target} card`,
  },
  'email.reveal': {
    label: 'Revealed an email address',
    means: 'An admin looked at a person’s full email address, with a reason.',
    says: (r) => `revealed the email of ${r.target}${because(r.detail.why)}`,
  },
  'admin.invite': {
    label: 'Invited an admin',
    means: 'A person was invited to the admin area with a role. The link works once for 48 hours.',
    says: (r) => `invited ${r.target} as ${text(r.detail.role) || 'admin'}`,
  },
  'admin.role': {
    label: 'Changed an admin’s role',
    means: 'An admin’s role was changed; it applies on their next click.',
    says: (r) => `made ${r.target} ${text(r.detail.role)}`,
  },
  'admin.disable': {
    label: 'Disabled an admin',
    means: 'An admin can no longer sign in, and their sessions ended.',
    says: (r) => `disabled ${r.target}`,
  },
  'admin.enable': {
    label: 'Enabled an admin',
    means: 'A disabled admin can sign in again.',
    says: (r) => `enabled ${r.target}`,
  },
  'admin.reset': {
    label: 'Reset an admin’s passcode',
    means: 'The old passcode stopped working and a new invite link was made.',
    says: (r) => `reset the passcode of ${r.target}`,
  },
  'admin.sessions': {
    label: 'Ended an admin’s sessions',
    means: 'Everywhere the admin was signed in is now signed out.',
    says: (r) => `ended the sessions of ${r.target}`,
  },
  'admin.remove': {
    label: 'Removed an admin',
    means: 'An admin account was deleted.',
    says: (r) => `removed ${r.target}`,
  },
  'admin.accept': {
    label: 'Accepted an invite',
    means: 'An invited admin set their passcode from the invite link.',
    says: (r) => `accepted the invite and set a passcode (${r.target})`,
  },
  'admin.passcode': {
    label: 'Changed their passcode',
    means: 'An admin changed their own passcode; all their sessions ended.',
    says: () => 'changed their own passcode',
  },
};

/** a readable sentence for an audit row, e.g. "gave @ada broadcast access — pilot host" (unknown actions fall back to the code) */
export function sentence(r: AdminTrailRow): string {
  const a = (AUDIT as Record<string, (typeof AUDIT)[AdminAction]>)[r.action];
  return a ? a.says(r) : `${r.action} ${r.target}`;
}
export const actionLabel = (action: string) =>
  (AUDIT as Record<string, (typeof AUDIT)[AdminAction]>)[action]?.label ?? action;

/* ---------------- runbooks ---------------- */
export interface Runbook {
  id: string;
  title: string;
  when: string;
  steps: string[];
}
export const RUNBOOKS: Runbook[] = [
  {
    id: 'broadcast-stuck',
    title: 'A broadcast is failed or stuck',
    when: 'Home shows “broadcast failed”, or a host says viewers see nothing.',
    steps: [
      'Open Broadcasts and read the reason next to the failed broadcast. Common ones: the video service is down, storage is not set up, the monthly limit was reached, or the host’s access was removed.',
      'Open Health → Providers. If LiveKit or storage is down, that is the cause: wait for it, or fix the provider.',
      'If the reason is the monthly limit, either leave it (it resets on the 1st) or raise that person’s limit on their sheet.',
      'Otherwise tell the host to press Try again in their console. Only if the broadcast is stuck on “starting” for minutes and the show is on, a super admin can stop it from Broadcasts and the host restarts it.',
    ],
  },
  {
    id: 'pass-email',
    title: 'A guest never got their pass email',
    when: 'A host or guest says the invitation did not arrive, or Home shows “pass emails did not send”.',
    steps: [
      'Open Rooms and find the room (search the name or the host’s handle). Open it and look at the pass: its mail status says sent, failed or not configured, and why.',
      'If it failed, press Resend email. If email is not configured on the server, fix that in Health → Providers.',
      'If it says sent, ask the guest to check spam. The pass link can also be copied by the host from their console and sent another way.',
    ],
  },
  {
    id: 'abuse',
    title: 'Someone reported abuse',
    when: 'Moderation has an open report.',
    steps: [
      'Open Moderation and read the report. Open the profile or the callout it points to.',
      'If there is nothing to act on, Dismiss it with a few words. If it is a callout that should not stand, Cancel the callout.',
      'Open the person (People) and write a note so the next admin sees the history. A pattern across several reports is worth a note.',
    ],
  },
  {
    id: 'give-access',
    title: 'Give a host broadcast access',
    when: 'A host asks to broadcast, or you want a pilot.',
    steps: [
      'Open People, search their handle, and open them.',
      'Under Broadcast, type why (a few words for the audit list) and choose “Let them broadcast”.',
      'Optionally set a monthly limit so a surprise cannot cost too much. They can switch on “Broadcast this battle” on their next battle.',
    ],
  },
  {
    id: 'limit-hit',
    title: 'A host hit their monthly limit',
    when: 'A host says their broadcast would not start, or Broadcasts shows them at 100%.',
    steps: [
      'Open Broadcasts → This month by host and find them, or open their sheet to see minutes used against the limit.',
      'Their next broadcast was refused with “monthly limit reached”; the one on air (if any) was not cut.',
      'To let them continue, raise their limit with a reason; it applies at once. Otherwise it resets on the 1st (UTC).',
    ],
  },
  {
    id: 'wrong-result',
    title: 'A result looks wrong',
    when: 'A host or player says a score is wrong, or you suspect a duplicate account.',
    steps: [
      'Open Battles and filter by the room id.',
      'Void the wrong result with a clear reason. Ratings, points and badges are rebuilt without it.',
      'If it was a mistake, press Put back. Both are in the audit list.',
    ],
  },
  {
    id: 'emergency',
    title: 'A live show must be stopped',
    when: 'Something harmful is happening in a room, or a room is stuck and hurting the server.',
    steps: [
      'Only a super admin can do this. Open Rooms, find the room and open it.',
      'Choose End room (stops the show and sends everyone out), Evict engine (restarts it from its saved state), or stop its broadcast from Broadcasts.',
      'Type a clear reason: it is recorded with your name. Rooms run themselves, so use these only when you must.',
    ],
  },
  {
    id: 'campaign',
    title: 'Track a campaign or a post',
    when: 'You are about to post a link and want to know how many people it brings.',
    steps: [
      'Open Growth and use the link builder at the bottom: choose the page and type a short tag, for example x-launch or youtube-ada.',
      'Post the link it makes. Anyone who arrives by it is counted under that tag in Sources, and again as “joined” when they make an account.',
      'A few days later, compare the tag’s “joined” with the visits to see how well the link converts. Use a different tag for each place you post.',
    ],
  },
  {
    id: 'read-growth',
    title: 'How to read the growth numbers',
    when: 'You want to know whether Callout is on track.',
    steps: [
      'Start on Home: the goal bar says whether the last week’s pace reaches the target, and how much faster it needs to be.',
      'On Growth, look at Sources for where new people come from, and the funnel for where they drop. Many joined but few onboarded means the sign-up steps are losing people.',
      'Retention tells you whether they stay. Weeks fill in as time passes; compare weeks to each other, not to a number you remember.',
    ],
  },
  {
    id: 'new-admin',
    title: 'Add or remove an admin',
    when: 'Someone joins or leaves the team.',
    steps: [
      'Super admins only: open Admins and Invite their email with a role (Admin for a person who acts, Analyst for someone who only looks).',
      'Copy the link shown once, or let the email carry it. It works once for 48 hours.',
      'When they leave: Disable (they cannot sign in and their sessions end) or Remove.',
    ],
  },
];
