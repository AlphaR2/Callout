# Callout UI checklist: his UI, our data (review of 27 Nov 2026)

## The rule (Daniel, 27 Nov 2026)

Callout is two parts: how his UI looks, and the data it shows. **The UI is his, exactly. The data is ours, real.** His
build is full of made-up data only because he had no server; every made-up value is replaced by ours, and nothing else
changes. So each part of his UI is judged by one question: does ours look and behave like his, with our real data in
the place of his fake data?

A part fails that test in one of three ways:

- **Wrong data**: it still shows his fake data, or shows ours wrongly.
- **Hidden**: we switched his part off because we had no real data, instead of feeding it real data.
- **Not his**: the part shows, but differs from his look, his wording or his rules where they are not data.

Where his build never shows a state (loading, or nothing to show yet, because his simulation was always full), we add
it in his style and his inks, as quietly as possible, and it gives way to his part as soon as our data is there.

Checked: the app in Chrome at 1536×784 and on a phone (375×812), against his handover
(`callout-library-handover.html`: Inventory, Trade, Live, Engine, Data structures) and his screenshots
(`/Users/mac/callout/callout-lib/handover/shots`). All 112 of his parts are in the page (the parity check proves it).

## 1. Trade

| His part                                              | His data                                                                     | Ours                                                                | Same?                | To do                                                                                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Header: market, price, change                         | his simulated BTC                                                            | his simulated BTC, frozen                                           | **Wrong data**       | [x] Point the chosen market at ours once our list arrives (it is picked before; the header said 98,105 with BTC at 61,632) |
| Price chart: candles, volume, price line, live candle | his random walk                                                              | his walk, stopped: last candle an hour old, "Back to live" showing  | **Wrong data**       | [x] Same fix: our candles, our live price                                                                                  |
| Zuby's forecast cone on the chart                     | his forecast on his candles                                                  | gone with the frozen chart                                          | **Wrong data**       | [x] Same fix: the server's forecast on our candles                                                                         |
| Rail                                                  | about a dozen items: shows on air, a few markets, new calls, the daily bonus | all 51 of our markets (PUMP 0.0026, MON, CHIP…) and the daily bonus | **Not his**          | [x] His mix and length: our shows and calls as they exist, your coins, then the majors                                     |
| Markets sheet                                         | his six coins, BTC first                                                     | our 51, in the server's order (SOL, BTC, ETH, ZEC, NEAR…)           | **Not his**          | [x] Majors first, BTC first, then the rest                                                                                 |
| The read (wide) and memo bar (phone)                  | his seeded calls with voice and video                                        | our calls (none posted yet)                                         | Same                 | Fills as analysts post                                                                                                     |
| "No calls on BTC yet. Zuby's read is below."          | never shown (always calls)                                                   | shown over a tall empty column; nothing is below                    | **Not his**          | [x] With no call, show Zuby's read on this market there, in his words, from the server's forecast                          |
| Order ticket, Edge line, account block                | his account                                                                  | ours                                                                | Same                 | —                                                                                                                          |
| "Paper money · simulated prices · not advice"         | true for his build                                                           | not true: our prices are live                                       | **Not his** (a fact) | [x] "live prices", in all 6 places (ticket, side panel, settings, share card, bout page, Live stage)                       |
| Scroll click (sound and buzz on each candle)          | on                                                                           | on                                                                  | Same                 | [x] Off by default (Daniel, 27 Nov); the buzz follows the same switch                                                      |

## 2. Live

| His part                                                             | His data                                                                                         | Ours                                                                | Same?                | To do                                                                                                                                                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The feed of shows                                                    | four public shows always on (The Bout, Meme Hour, Majors Only, Rookie Night) with seated traders | only bouts real people are playing; usually none, so a black screen | **Hidden**           | [x] **Your call**: run his four as real public bouts on the server on a timetable (real players take the seats, empty seats stay empty), or Live shows real bouts and hosted shows only, with a "nobody is live" page in his style |
| Stage, seat cells, clock, pot, cues, race, standings, winner's chair | his bots' numbers                                                                                | our rooms' numbers                                                  | Same (fed by seam 5) | [ ] Look at it together once a bout runs Waits for a bout to look at together.                                                                                                                                                     |
| Zuby's ghost on the stage                                            | his forecast                                                                                     | the server's ghost                                                  | Same                 | —                                                                                                                                                                                                                                  |
| Chat dock (wide), chat row (phone), chat sheet                       | his crowd's lines                                                                                | empty ("Chat is not open yet")                                      | **Hidden**           | Waits on seam 6 (parked with Panta). Real chat can open before predictions if you want                                                                                                                                             |
| Predictions: pinned cards, Panta button                              | his crowd's bets                                                                                 | none                                                                | **Hidden**           | Waits on seam 6 (parked)                                                                                                                                                                                                           |
| Swipe hint, page dots, show chips                                    | his four shows                                                                                   | none                                                                | Follows the feed     | —                                                                                                                                                                                                                                  |

## 3. You

| His part                                                      | His data                                                     | Ours                                                                                  | Same?                | To do                                                                                                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Avatar                                                        | "YU" (his demo you)                                          | "YU"                                                                                  | **Wrong data**       | [x] Your photo, else your initials                                                                                                    |
| Equity, open, live count                                      | his account                                                  | ours                                                                                  | Same                 | —                                                                                                                                     |
| Rating chip                                                   | his history                                                  | ours                                                                                  | Same                 | —                                                                                                                                     |
| Season chip                                                   | "37 pts · #24"                                               | "0 pts · #0"                                                                          | **Wrong data**       | [x] Not on the board yet: "unranked" in place of #0                                                                                   |
| Coins chip, Vs Zuby, listens                                  | his                                                          | ours                                                                                  | Same                 | —                                                                                                                                     |
| Bouts card                                                    | "2 played · 1 belt"                                          | "Call out your fr…" (cut off on the phone)                                            | **Not his**          | [x] His line with our numbers ("0 played") **Kept as his** (27 Nov): "Call out your friends" is his own empty line, so it stays.      |
| Positions, history, your calls, library                       | his seeded trades                                            | ours                                                                                  | Same                 | —                                                                                                                                     |
| Bouts list: "Predictions · Open a show in Live and tap Panta" | his predictions                                              | our coin balance, with a line about a feature that is parked                          | **Not his** (a fact) | [x] Hide the predictions block until seam 6 **Kept as his** (27 Nov): this block is his own empty state for predictions, so it stays. |
| Bouts list: results, invitations                              | his seeded                                                   | ours                                                                                  | Same                 | —                                                                                                                                     |
| Boards: Skill, Season, Rising, Zuby row                       | his crowd and bots                                           | real people, Zuby's real row                                                          | Same                 | —                                                                                                                                     |
| Boards: best-week card                                        | his best analyst's week                                      | switched off                                                                          | **Hidden**           | [x] Feed it from the server (the best last seven days of a ranked analyst)                                                            |
| Wallet, shop, daily bonus                                     | his                                                          | ours                                                                                  | Same                 | —                                                                                                                                     |
| Notifications                                                 | his seeded                                                   | ours                                                                                  | Same                 | —                                                                                                                                     |
| Settings                                                      | his switches                                                 | his switches                                                                          | Same                 | [x] Add Profile and Sign out rows (see 6)                                                                                             |
| New bout › Who                                                | his eight friends                                            | your mutual follows (none yet: blank)                                                 | Same, but blank      | [x] With none: "Follow each other to call out a friend", and Find people                                                              |
| New bout › round length                                       | his 1/2/5/10 min, shown for Solo only; friends fixed at 2:00 | ours (5/10/15/30) for Solo only; with friends it says 2:00 but the server makes 5 min | **Wrong data**       | [x] Round length for friends too, sent to the server and shown in the summary                                                         |
| New bout › summary                                            | his rules: 10×, 15%                                          | his rules (ours are 50× cap from 5×, 25%), no stake shown                             | **Wrong data**       | [x] Our rules, and the stake                                                                                                          |

## 4. Shared

| His part                                             | His data                                    | Ours                                           | Same?       | To do                                                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------- | ---------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell, tabs, rail on the phone, sheets, scrim, toast | —                                           | —                                              | Same        | —                                                                                                                                                                                                    |
| Zuby panel and thread                                | his record (seeded)                         | the server's record (0 graded after a restart) | Same        | [x] "0% right over 0 forecasts": say "No forecasts graded yet" until there is one **Resolved by the history fill**: Zuby grades from the filled record at once, so the count is real within minutes. |
| Zuby's answers                                       | his brain in the browser                    | his brain on the server                        | Same        | —                                                                                                                                                                                                    |
| Reel: calls                                          | his seeded calls                            | our calls                                      | Same        | —                                                                                                                                                                                                    |
| Reel: breakdown stories (three per market)           | his templates, written as his demo analysts | switched off (they would be made up)           | **Hidden**  | [x] **Your call**: a real source for them, such as Zuby writing the weekly read and the three things to watch from our real candles, signed as Zuby; or leave them off                               |
| Analyst page, comments, pools                        | his                                         | ours                                           | Same        | —                                                                                                                                                                                                    |
| Tab title                                            | —                                           | "Callout · Callout"                            | **Not his** | [x] "Callout"                                                                                                                                                                                        |

## 5. What his build never shows (added in his style)

- [x] **Start-up**: today a grey "Loading Callout…" line on black for up to 8 s. Show his shell (rail or tab bar, the
      Trade layout as quiet blocks in his inks) with his mark, until the data is in.
- [ ] **Lists before the first answer** (positions, history, calls, boards, bouts) flash their empty sentence. Show
      quiet placeholder rows until the first answer, then his list or his empty sentence.
- [ ] **The chart before its candles load**: axes and a quiet placeholder, not a blank panel.
- [x] **Charts after a server restart start short** (our record only grows while the server runs, as decided in seam
      1), and Zuby needs 24+ minutes for its first grade. **Your call**: fill the record from the price source's free
      candle history at start-up, so the chart opens as full as his.

## 6. What his build has no screen for (EarnDuel's, in his style)

- [x] **Sign out**: a row in his Settings sheet.
- [x] **Profile** (photo, name, handle, privacy): a row in his Settings sheet that opens it.
- [x] **Find people to follow** (bouts need mutual follows): from New bout › Who, and Settings.
- [x] **Your contests** (hosts): a row in Settings for people who host, opening `/console`.

## 7. Our pages around his app

- [x] **Old EarnDuel header** on `/welcome`, `/me`, `/me/settings` and the host pages ("Contests · Play · Leaderboard ·
      Find people"; Play and Leaderboard are retired). Trim it to what is real, with a way back to `/home`.
- [x] **`/me` opens the contests console.** Point it at `/home` › You.
- [x] **Sign-in page** says "Host contests, play in rooms…" (EarnDuel's line): use Callout's.
- [x] **Landing page scroll lag**: a solid header, animations that pause off screen, glows drawn once. Measure before
      and after, in a production build too.
- [x] **Landing page copy** still sells hosted shows. **Your call**: describe Callout (Trade, calls, Zuby, bouts)?

## 8. Still open from the code review (27 Nov 2026)

The review's bigger findings are fixed (pool bets settling, fades checked on the server, one call per trade, the stake
taken after saving, indexes, duels never counted as losses by mistake, amber retired). These smaller ones are left:

- [ ] **Run the full check** (`pnpm check`) after those fixes: not run yet.
- [ ] **Old `/x/<callout>` invite links** land on You › Bouts, not on the invite they were for.
- [ ] **A voice clip's length** is what the browser reports (capped at 60 s), not measured on the server.
- [ ] **The calls screen asks the server every 5 seconds** instead of hearing changes on the live socket. Fine at
      today's numbers; move it to the socket before many people use it.
- [ ] **To recheck:** in Chrome, after closing Settings with Escape, the first tap on the notifications bell did not open
      it (the second did). Not reproduced yet.

## 9. Asked for after the review (27 Nov 2026)

- [x] **The side rail** on wide screens: tidied in our CSS over his (`app/home/rail.css`); the Live icon was off centre
      in his build too.

## 11. Second review (27 Nov 2026, from Daniel's screenshots)

Decided:

- **Voice calls:** if you edit the transcript, the recording is dropped and the call plays your final text read aloud;
  untouched, your real recording plays. Text and audio always match. Read aloud by the device's voice for now (Daniel,
  28 Nov 2026); a voice service later (`docs/DEPLOY.md`, providers).
- **Preview and calls:** calls always go to our server and are saved for real; preview only adds his demo calls beside
  them, read-only. (Before this, a call posted in preview stayed in the browser, with made-up listens and copies.)
- **Proper routes everywhere:** every screen gets its own Next.js URL (Trade, a market, Live, a room, You, New bout,
  profiles…), with back and forward working and links you can share.
- **One profile for everyone,** in his analyst-page design at `/u/<handle>`: their calls and record if they have any,
  their **closed** trades if their profile is public (never open positions; rule 2's third exception, 27 Nov 2026), their Rating and bouts, and EarnDuel's Follow and friends. The old
  profile page retires.

To build:

- [x] Loading: a skeleton over the chart while its candles load, placeholder rows in lists, and a loading state for
      screens and actions that wait on the server.
- [x] A market with little history (BP: not on Hyperliquid, four hourly candles) draws a few giant candles. Show a
      quiet "history builds as it trades" state below a minimum.
- [x] Analyst page: "undefined-undefined" in Record when someone has no closed calls (his empty record lacks the
      right / wrong counts; production too).
- [x] Your own calls show "You" and "YU" (his demo you) on the read, the reel and the analyst page: your name and photo.
- [x] Settings sheet: a better design (grouped, icons, clear rows for navigation and for sign out).
- [x] Segmented choices (market, rounds, length, when…) look all the same: a clear selected state.
- [x] You page reads scattered: tidy its layout.
- [x] Trade tab: make it plain that it is your own paper account (not a bout or a duel).
- [x] Proper routes, voice calls and real calls in preview, as decided above (28 Nov 2026).
- [x] One profile for everyone (`/u/<handle>`), as decided above.
- [x] **Calling someone out from their profile:** a Call out button on the profile (EarnDuel's), opening New bout with
      them picked. Today you call out from You › New bout, and only mutual follows are listed.
- [x] **Leaderboard:** his boards (Skill, Season, Rising) are the leaderboard, opened today from the Rating and Season
      chips on You. Give them their own route (`/leaderboard`) and a way in that is easy to find.
- [x] **Account menu** (EarnDuel's: your name and email, Your profile, Predictions, Settings, Sign out), in his style:
      your avatar at the bottom of the rail opens it on wide screens; on the phone it sits on You.
- [x] **Profile header** (EarnDuel's: kicker, large name, @handle, followers · following, bio) in his analyst-page
      design, at the top of the one profile.

## 12. Not working yet: the next to act on (checked 28 Nov 2026)

Checked in code and on the wide screens (Trade, Calls, Live, You, Bouts, Leaderboard), with every seam connected. What a
group of real people would hit, most blocking first. Preview's demo shows and calls are left aside: they are local only.

**Blocks a test with friends**

- [x] **No address friends can open.** Everything runs on `localhost`, which only this laptop reaches. Phones also
      refuse the camera and microphone on any address that is not https. Needs one https address for the app, the API
      and the video server (a staging deploy or a tunnel), with `APP_ORIGIN`, `NEXT_PUBLIC_API_URL`, the cookie domain and
      `LIVEKIT_URL` (wss) set for it. **Prepared (28 Nov):** staging is ready in code (`ED_STAGING`, its own cookie name, a Staging badge); every setting is in docs/DEPLOY.md, "Staging". Setting it up on Railway and Vercel is yours.
- [x] **Sign-in for other people.** Locally emails stay in the outbox (`ED_MAIL_OUTBOX=1`, read at
      `localhost:4000/dev/outbox`); nobody else receives a link. Needs Resend (`RESEND_API_KEY`, a sender on our domain)
      or Google sign-in with that address added to the Google client's redirect list. **Prepared (28 Nov):** on staging, `RESEND_API_KEY` and `ED_MAIL_FROM` (docs/DEPLOY.md, "Staging").
- [x] **Video server not running.** The bout camera and microphone need LiveKit; locally `livekit-server --dev` must be
      started by hand (it was off at this check). Online: LiveKit Cloud (the keys are in `.env`, commented out). **Prepared (28 Nov):** staging uses its own LiveKit Cloud project (docs/DEPLOY.md, "Staging").

**Missing for real people (works for one person, or not at all)**

- [x] **Live chat** between people: not served (seam 6, parked with Panta). Real shows say "Chat is not open yet".
      Chat can open before predictions if you decide so. **Done (28 Nov):** real chat on every room (`modules/chat`), the predictions still parked.
- [ ] **Live predictions (the Panta button under a show)**: parked with the chat (docs/CALLOUT.md, "Open issue").
- [x] **Live is empty for the public.** A friends' bout is seen only by its seated players (bouts are not listed); Live
      lists hosted shows only, so without preview it shows "nobody is live" nearly always. Decided earlier: real bouts
      and hosted shows only; **your call** whether bouts can be watched (listed, or watchable by friends of the players). **Done (28 Nov, decided: anyone):** a bout with others in it is listed while on air.
- [x] **Share links are dead.** His share sheet writes `callout.app/c/…`, `/t/…` and `/s/…`: a domain we do not have yet
      and pages we have no routes for. Needs our address and three public pages (a call, a trade, a bout result). **Done (28 Nov):** our own pages `/t`, `/c`, `/b` with preview images; the server makes each link.
- [x] **Some notifications never reach the bell.** Bout invites, bout results and settled calls show (his own events);
      "someone followed you" and why a bout was called off are sent by the server but nothing in Callout shows them. **Done (28 Nov):** the server's other notices come into the bell (`lib/callout/notes.ts`).

**Works, with a limit worth knowing before the test**

- [ ] **Zuby understands only his set phrases** ("what do you see", "price", "who is calling", "explain the last 30",
      "buy $100 of SOL"); anything else gets his list of what it can do. Until the language model.
- [ ] **Recording a call needs Chrome** (the browser's speech recognition); Safari and Firefox can type the thesis.
- [ ] **Updates arrive every 5 to 30 seconds** (bouts, invites, alerts, calls, Zuby are polled, not pushed); an invite
      can take up to 5 seconds to show (2 seconds in a lobby). **Fixed (28 Nov):** no bout starts without the people invited; the creator starts it.
- [ ] **Posting calls needs the analyst badge**, given in the admin area.
- [ ] **Not yet run with three real people end to end** (a bout with cameras, invites, results, points); covered by
      tests only.

## 10. Dev only

- [x] Next's dev "N" button sits on the phone tab bar, over Trade: hide it in dev (`devIndicators: false`).

## Decided (Daniel, 27 Nov 2026)

1. **Never skip his UI for want of data.** Where our server has data for a part, the part shows it. Where it has
   nothing right now, the part shows a "nothing active" state in his style, never a blank or a missing part.
2. **Preview: his simulation where we have no data.** So you can see every screen as he designed it, a part our server
   has nothing for right now runs his simulation instead: Live shows, chat and predictions, the reel's stories, the
   best-week card, and analysts' calls and friends while none exist. As soon as real data exists for a part, ours
   shows. It is switched on by `CALLOUT_PREVIEW=1` in a local `.env` only; production builds refuse it. When you say
   "switch to production", the simulated parts and the setting are removed.
3. **Chart history at start-up from Phoenix** (our live prices' own venue: free, no key today, real volume), and from
   Hyperliquid for a market Phoenix lacks (Daniel, 27 Nov 2026), until you switch to a paid provider. Our own record
   carries on from there.
4. **Landing page copy describes Callout** (Trade with live prices, analysts' calls, Zuby, bouts with friends), in the
   same layout. The text is shown to you before it goes in.
5. **Live chat** falls under 2: his simulated chat in preview, empty state otherwise, until seam 6 is decided.
