# PERCH Arena V3 + Producer V3 — feature inventory (for a re-skin at parity)

Sources (read-only): `/Users/nzubechukwuezudo/Downloads/earnduel/home/arena-v3.html` (Arena, 2956 lines) · `/Users/nzubechukwuezudo/Downloads/earnduel/home/v3.html` (Producer, 4423 lines).
Line numbers are `L####` in the named file. `A:` = Arena, `P:` = Producer.

## 0. File map

| Block | Arena | Producer |
|---|---|---|
| base CSS | L10–572 | L10–581 |
| skin CSS | `#ar2-skin` L573–918 | `#v2` L582–685, `#v3-skin` L687–1950 |
| static markup | L921–986 | L1952–2015 |
| Spine `window.Spine` (SP.*) | L987–1408 | L2016–2434 |
| ContestStore (`window.ContestStore`, CS) | — | L2435–2556 |
| app IIFE | L1409–2689 | L2557–3877 |
| skin JS | AR2 (V2 console shell) L2690–2950 | v2 editor shell L3878–3972, v3 console L3976–4401 |
| late eval wrapper | — | L4406–4420 |

Spine (shared, both files): scriptedSession/sessionFromCSV, stateAt/idxAt, readers (readLevels/readStruct/readShape/readFlow/readAll), REGIMES, INSTRUMENTS/MARKETS/registerInstrument/marketOf/instrumentOf/scaleSession, EVIDENCE, AGENTS/LADDER, proposeCalls, judgeTicket/ticketOutcomeAt, RULES (A:L1305 `startBalance 10000, floor .5, maxLever 5, maxOpen 3, slipTicks 1, slipCap .10 …`), qtyFor, seatBook, standings/leader/resetLeader, simulateSeat, spoken*/marketFacts/tourFacts/memo, candlesAt. Producer's spine adds `scriptedSession(seed,{rotate})` (P:L2575).

Shared app layer (identical or near-identical in both): Identity/LedgerStore (localStorage `perch.identity`, `perch.ledger.<sess>`), CALLS, SEAT_DEFS (s1–s7), CONTEST, ROLE/LINK/SESSION/rights(), contestSchedule/segmentAt/nextTouch/contestState(+Raw), standingsLive, readerScores/readerConf, FIELD, actAs, UI clock, toast, CAM/camWhy/toggleCam (R55), renderStudio chart, CM chartmax, Lake island HUD (setHudState/notify/nextNotice), TAPE ticker/deck, CALLER voice, cardHTML/sealCard (tear)/reveal, VENUE orders+fills, makeRuler, PAY consent sheet, board/crawl, TABLE pot, ledger, agents, account/wallet, LIVEST/PEOPLE/CHANNELS, CARDS/ENGINE beats/PREFS, OVER overlay route (`#overlay` + BroadcastChannel `perch-studio`), PROGRAM/PRODUCTION, seatPending/seatJustActed/seatBandHTML/drawSeatScreen/seatPanel, setProgram/renderSwitch/renderMulti, DIRECTORY/CONTEST_API/attachTo, INTENT pipeline + simulateIntent, runEvals, render/loop, COMP compositor, REC take recorder + saveTake/shareTake/recFinish.

---

# A. ARENA V3 (`arena-v3.html`)

## A1. Surfaces

The V2 skin `AR2.build()` (L2802, invoked L2949) wraps everything in `#ar2 .chassis` and MOVES (never copies) Arena nodes: `MOVED` L2795 = screen:[`aband`], hot:[`stage`,`program`,`stageCards`,`progbar`,`caller`,`empty`,`deckwrap`,`hem`,`hud`] (+ `.crawl`), cap:[`hemTx`], room:[`bdTot`]. CSS hides `#atop #board #bnav #logo #onair #userbtn .regime` (A skin L588).

| Region | id / where | Purpose · data |
|---|---|---|
| Console chassis | `#ar2` → `.lcol` (screen, timeline, icon row) + `.rcol` (HUD, room) | layout |
| Screen | `#ar2screen` | holds `#aband` (seat band) above `#ar2hot` |
| Seat band | `#aband` ← `seatBandHTML(ME,t,true)` L2278 via `renderTop` L1617 | avatar+`YOU #rank`; BALANCE $; OPEN `n · ±$unreal`; P&L ±$ (— if no trades); FILLS `n · x.x CT`; AT RISK $; RETURN / RISK `x.x%` (cells 5–7 hidden on phone, skin L827) |
| Hot zone | `#ar2hot` | stage + deck + island + crawl |
| Tally | `#ar2tally` "Live" red frame | on when air state live/held |
| Stage | `#stage` (`#stageVid`, host silhouette, caption "THE STAGE IS YOU · CAMERA OFF"), `#floorBadge` "ON AIR · 60 S DELAY" (shown only `#stage.scr`) | host camera (class `cam`) or shared window (class `scr`) |
| Host badge | `#hostbadge` `#hostAv` `#hostNm` "NAME · HOSTING" | |
| Program overlay | `#program` (svg), `#progbar` (`#progWho`, `#progKind` "RECONSTRUCTED SCREEN"), `#stageCards` | producer-only (unreachable, see A7) |
| Crawl | `.crawl #crawl` | FEED of last 14 actions: `WHO ↑ LONGED / ↓ SHORTED / ✕ PASSED / · MISSED agent $amt × lev`; "THE DESK IS QUIET" |
| Caller strip | `#caller` (`cWho`,`cClock`,`cTx`) | hidden |
| Empty state | `#empty` "The tape is quiet. Press play in the producer, or go live." / Open Floor text (L1740) | |
| Tape / deck | `#deckwrap` `#deck` (cards) | live calls, sealed packs → revealed cards |
| Hem lamp | `#hem #hemLamp` | lamp under the card being read |
| Island (HUD) | `#hud` layers `#hlNotify` (`nGlyph`,`nHead`,`nSub`), `#hlExpanded` (`xheroLab`,`xBal`,`x1l/xPnl`,`x2l/xOpen`,`x3l/xMiss`,`xChips`,`hudUp` CLOSE) | see A4 |
| Chart max | `#chartmax` (`cmInfo` i, `cmTf` select, `cmCall`, `cmReg`, `cmClock`, `cmClose` ✕, `cmSvg`, `cmAct`, `cmTip` legend) | full-frame Studio chart, decision actions |
| Timeline strip | `#ar2tl`: `#ar2clk` (HH:MM ET), `#hemTx` (caller line, center), `#ar2st` status, `#ar2rule` (segments + `#ar2fill` + `#ar2head`) | run of show |
| Icon row | `#ar2rail` (`.cr-stop[data-door]`) | DOORS, see A2 |
| HUD | `#ar2hud[data-state=idle|break|held|done|last|round]`: `#ar2name` (contest name ▾), `#ar2chip` phase, `#ar2reg`, `#ar2field` + `#ar2fcap`, `#ar2led` (7-seg) + `#ar2lcap` + `#ar2bar`, air control `#ar2air` (`#ar2hold`, `#ar2go` track, `#ar2golbl`, `#ar2gosub`) | see A4 |
| The room | `section.room`: `#ar2roomcap`, `#ar2tiles` (`.tile`), `#bdTot` (moved in place of `#ar2tot`) | per-seat tiles + room totals |
| Sheets (`.sheet`, `open(id)`/`close(id)` L2597) | `#shPay` CONSENT, `#shTrade` TRADE · OPEN FLOOR, `#shBoard` BOARD, `#shTable` THE TABLE, `#shLedger` LEDGER (`#lTabs`,`#lBody`), `#shAgents` AGENTS · THE LADDER, `#shAccount` ACCOUNT, `#shLive` Go live, `#shTake` THE TAKE | |
| Producer rail | `#prodRail` (`#recBtn`, `#prodClose` ARENA, `#pTabs`: CONTESTS/SWITCHBOARD/MULTIVIEW/BEATS/REPLAY · SIM/STANDINGS/READERS/EVALS/BUILD, `#prodBody`) | **dead in Arena**: `body:not(.v2) #prodRail{display:none!important}` A:L426; Arena never sets `.v2` |
| Overlay route | `#overlayOnly #ovl` (`#overlay` hash) | on-air cards only, fed by BroadcastChannel |
| Toast | `#toast` | 1.8 s |
| Hidden legacy | `#atop` (`aName`,`aRegime`,`aPhase`,`aband`,`aState`), `#board` (`bdRound`,`bdClock`,`bdBar`,`bdrows`,`bdTot`), `#bnav` (userbtn2, tape/chart/table/ledger/agents, `#hemTx`, `#glswipe` STREAM), `#logo`, `#onair`, `#userbtn` | still rendered (ids used by AR2/evals); `aRegime` text feeds `#ar2reg` |

## A2. Controls

| Control | Where | Does (function) |
|---|---|---|
| Door **You** | rail | `$('userbtn2').click()` → `renderAccount(); open('shAccount')` L2607 |
| Door **Tape** | rail | closes all sheets + chartmax, presses nav tape (L2782) |
| Door **Chart** | rail | nav chart → `openChartMax(null)` |
| Door **Table** | rail | `renderTable(); open('shTable')` |
| Door **Ledger** | rail | `renderLedger(); open('shLedger')` |
| Door **Agents** | rail | `renderAgents(); open('shAgents')` |
| Door **Trade** | rail (after divider) | `FLOOR.ticket()` L2032 (refuses in Reveal: toast) |
| Door **Screen** | rail | `SCREEN.toggle()` L2079 (Open Floor only); lamp = `!!SCREEN.stream` |
| Door **Camera** | rail | `toggleCam(!camStream)` L1538; lamp = `!!camStream` |
| Door **Board** | rail | `renderBoard(); open('shBoard')` |
| Door **Contest** | rail | `renderLive(); open('shLive')` |
| Rail lamps | `paintRail()` L2919 | lit when its sheet is open / its `on()`; Tape lit when nothing open |
| Contest name ▾ | `#ar2name` | `renderLive(); open('shLive')` L2833 |
| Room tile (self) | `#ar2tiles .tile` | ledger OPEN tab; other seat → board sheet; open seat → Go-live sheet (L2834) |
| Air control slide | `#ar2go` | `wireAir()` L2843: drag >0.7 → `setLive(true)`; while live drag <0.3 → `setLive(false)`; tap while idle → Go-live sheet; else nudge + toast "SLIDE ALL THE WAY TO GO LIVE" / "SLIDE BACK TO END THE CONTEST"; Enter/Space: live→end, else open sheet |
| Hold | `#ar2hold` | toggles `UI.playing` (toast "HELD · THE TAPE IS PAUSED" / "BACK ON AIR"); enabled only live/held |
| Island tap | `#hud` | compact→expanded; notify→dismiss + ledger OPEN; any tap also opens ledger OPEN (L2607); CLOSE `#hudUp`; hover expands (desktop); outside tap collapses |
| Sealed pack | `.rip` on card | drag right ≥55% → tear (`sealCard` L1719, sfxRip, flakes, `reveal(c)`); tap = nudge animation; `el._tear()` programmatic |
| Card confidence | `.cconf` | cycles CONF [.55,.70,.85,.95] (L1753) |
| Memo | `.cmemo` (▶ wave, time) | play/stop caller read (`CALLER.read`), `.mread` TX toggles transcript `.mtext` |
| Chart expand | `.chmax` | `openChartMax(c)` |
| Dismiss ✕ | `.cclose` | `SEAL.lock(c,{verdict:'pass',conf:.7})` |
| Size/lev ruler | `.rface[data-r=size|lev]` | `makeRuler` L1796; spot: $50..cap step 50, anchor $500; perp: PERP_RUNGS × stops, anchor = call lev |
| PASS | `.ctab.no` | `SEAL.lock(c,{verdict:'pass',conf})` |
| ↑ LONG / ↓ SHORT `$amt`/`n×` | `.ctab.yes` | `openPay(c)` |
| CHANGE | `.sealchg` (seal bar) | `SEAL.unlock(c)` |
| Chart max actions | `#cmAct` | open window: ruler + PASS + LONG/SHORT; held: CHANGE (unlock) / DONE; decided: DONE/CLOSE + KEEP WATCHING |
| Chart | `#cmSvg` drag = pan back (5 min per step), dblclick = now; `#cmTf` 1/2/5/15/30/60 min; `#cmInfo` legend; `#cmClose`/Esc/backdrop close |
| Pay: ruler | `#pRuler` | amount ($50..cap) or leverage stops |
| Pay: HOLD | `#pHold` | press-and-hold 900 ms → `consent()` L1831 |
| Pay: TOP UP +$500 | `#pTop` | pushes `{kind:'topup',amt:500}` entry |
| Trade ticket | `#tradeBody [data-side]` ↓ SHORT / ↑ LONG | `FLOOR.trade(side)` → `openPay(ownCall)` |
| Ledger tabs | `#lTabs` OPEN/BOOKED/MISSED/RECORD/SAID/SEATS/TERMS | `renderLedger()` L2115 |
| ACT AS / ACTING | ledger SEATS rows `.actbtn` | `actAs(seat)` L1524 (dev) |
| Account | `#nameIn` (change → rename), `#walletIn` (base58 32–44), `#wRuler` range $50..balance step 50, `#wHold` HOLD TO SEND 1000 ms (transfer entry), `#wipe` RESET MY LEDGER |
| Go-live sheet (A2L, `renderLive` override L2703) | table seats `.pseat` (tap open→seat next roster player; tap taken→free; host fixed; locked after start), `#cname` name, `data-copy=seat|producer` "Copy seat link"/"Copy producer link" (after live), Colour swatches `.tsw` (THUMB_BG ×6), Format `.fmtpick [data-play=reveal|floor]` (`FLOOR.setPlay`, disabled once started), ruled sliders `#rl_size` Field [1,2,4,8,16], `#rl_round` Round length [5,10,15,20,30,45,60] min, `#rl_break` Break [0,1,2,3,5,10] min, Run of show `.runline`, `#goBtn` "Go live" / `#standBtn` "End the contest" |
| Keyboard | Esc closes chart; Enter/Space on air track | |
| Unreachable in Arena UI | `#glswipe` (hidden), `#hemBtn` (absent), `#cambtn` (absent), `#prodRail` + `#recBtn` + all producer tabs, `#mode` (absent) | |

## A3. Flows

**Card: tear → decide (Reveal format, R56–R58)**
1. `renderDeck()` L1740 deals up to `gate` (2–4) sealed cards; each new card → `SEAL.open(c)` (window opens: every other seat's entries for c hidden `e.t=Infinity`, FEED purged, `RIDERS.deal(c)`), `INTENT.raise('arrived')`, `sealCard()`.
2. Sealed pack shows venue, kind (+lev), agent sigil, tier (MYTHIC/RARE/UNCOMMON/COMMON by agent rung), "LOCKS IN mm:ss" clock, "TEAR TO REVEAL".
3. Drag to tear → `reveal(c)` L1752: card face (`cardHTML` L1702): header (instrument, side, venue·kind/PERP n×, confidence chip, lever readout `crlever`, ✕, LED "LOCKS IN mm:ss"), mini chart (+expand), thesis, evidence chips (code, RGM, POC), contract ENTRY/TAKE/STOP/HOLD m, memo, transcript, ruler, seal row, seal bar, PASS / LONG|SHORT.
4. PASS or ✕ → `SEAL.lock(c,{verdict:'pass'})` (toast "LOCKED FACE DOWN · PASS · CHANGE IT UNTIL THE LOCK").
5. LONG/SHORT → `openPay(c)` → sheet CONSENT: token line, window clock (`pClock`, hot <10 s, "CLOSED"), ruler, `−$risk if the stop is hit · x contracts | $exposure`, `+$target if it takes`, cap line "$X AVAILABLE" / "$margin MARGIN · $bal AVAILABLE", HOLD · LOCK BACK $amt.
6. Hold 900 ms → `consent()` guards: producer, window closed, tape decided, OUT, gate law (3 open), over cap, margin > balance → `SEAL.lock(c,{verdict:'back',amt,lev,asked:500,lever,perp})`; notify "LOCKED FACE DOWN · BACK $amt / NOBODY SEES IT · FILLS AT THE LOCK PRINT WITH EVERY SEAT · FLIPS IN mm:ss".
7. While open: seal bar "LOCKED · BACK $500 · 70%"; CHANGE → `SEAL.unlock` ("UNLOCKED · DECIDE AGAIN BEFORE THE LOCK"). Seal row shows first 4 seats' initials, lit when locked (`SEAL.lockedFor` — sims lock at a hashed fraction of the window), "+n", "k/N LOCKED". Card gets `.sealed` when mine locked.
8. Lock: `SEAL.tick` each frame → at `landed + c.consent s` or when tape decides → `SEAL.reveal(c)` L1908: lockT=UI.t, px=`printAt` (next print); every seat's held entries settle at lockT/px (`settleSeat`, void/out/gate → pass); my decision → judge entry + back (filled at px) or pass; no decision while live → pass `missed`. Result `R{tally back/pass, seats[], riders}`; stamp "FLIPPED"/"VOID"; notify "THE FLIP · n BACK · m PASS / EVERY BACK FILLED AT px · THE SAME PRINT FOR EVERY SEAT"; after 5 s "x% RODE NAME / n RIDERS · $filled FILLED AT px (· CAPPED, EVERY RIDER AT y%)".
9. After flip: seal row shows `NAM B|P` + "n BACK · m PASS"; stamp BACKED ±$ / TOOK / STOPPED / PASS / MISSED / VOID / GATED / OUT; card held 5 s (`SEAL.flip`), then dissolves. If tape decides first with no entry: "DECIDED · TOOK|STOPPED".
Constants: `SEAL.window 60`, `warn 10`, `flip 5000` ms; RIDERS `ticket $25`, `capX 10` (pro-rata above cap); FEATURE = field[`c.seq % n`] (camera-only, "On camera: X").

**Chart-max decision**: same actions from `cmActions()` L1580 (PASS locks pass; LONG/SHORT opens pay; held → CHANGE/DONE).

**Going live** (`setLive(true)` L2187): create id if needed (`contestId`), auto camera (`toggleCam(true)`, `CAM.byLive`), size = 1 + invited, bracket = `bracketOf`, `startedAt = UI.t`, playing; notify "THE CONTEST IS LIVE / YOUR SEAT IS AT THE TABLE · SHARE THE PRODUCER LINK TO PUT IT ON AIR"; staggered "SEATED · NAME / SEAT i OF n · THE TABLE IS FILLING"; "ROUND 1 OF N / 30 MINUTES OF TAPE · k SEATS SURVIVE THE CUT"; toast "LIVE · ROUND 1 · 30 MIN". `TABLE.on = UI.table = true`.
Entry points: air slide, Go-live sheet `#goBtn`.

**Ending** (`setLive(false)`): `endedAt`, stop REC (if any), stop SCREEN, stop camera if started by live; notify "ENDED / THE TABLE STOOD UP". Air state → done ("Ended", LED `--:--`, "Ended at HH:MM ET").

**Hold/pause**: `#ar2hold` toggles `UI.playing`; LED state `held`, caption "… · held", air label "Held". (`CONTEST_API.hold(on)` same.)

**Camera** (R55): `toggleCam(on)` getUserMedia video only; errors mapped by `camWhy` (CAMERA BLOCKED / NO CAMERA FOUND / CAMERA IN USE / CAMERA DID NOT START; no mediaDevices → NO CAMERA HERE); track end → "CAMERA LOST"; stage `.cam`, body `.camon`; host tile shows live video (`paintTiles`). Screen share takes precedence on `#stageVid`.

**Mic**: Arena has no mic feed. Only the (unreachable) REC asks for a mic.

**Screen (Open Floor only, R63)**: `SCREEN.toggle()` → refuses in Reveal ("NO SCREEN IN A REVEAL CONTEST"); getDisplayMedia `{displaySurface:'window', frameRate 15, audio:false, monitorTypeSurfaces:'exclude', selfBrowserSurface:'exclude', surfaceSwitching:'exclude'}`; whole monitor → stop + "SHARE ONE WINDOW"; on → `#stage.scr`, badge "ON AIR · 60 S DELAY", notify "YOUR SCREEN IS ON THE STAGE"; ended → "SCREEN STOPPED".

**Open Floor** (FLOOR L2022; format picked in Go-live before start, `CONTEST.play='reveal'|'floor'`, sets `SP.RULES.verifiedOnly`):
1. Deck deals nothing (`renderDeck` clears DECK; empty text "Open Floor · no calls are dealt…").
2. Trade door → `FLOOR.ticket()` → sheet TRADE · OPEN FLOOR: note (instrument at last print, stop 12 ticks, target 2×, verified-only R60), ↓ SHORT / ↑ LONG, kvs OPEN n/3, BALANCE, STOP.
3. Side → `FLOOR.trade()` builds own call `{agent:'own', code:'OWN', stop 12 ticks, mult 2, hold 30 m, consent 0, size 500, own:true}` → `openPay` (clock "AT THE PRINT").
4. Hold → `consent()` → `FLOOR.fill(c)` → back entry now, venue fill verified; notify "BOUGHT|SOLD · SYM · RISK $ / FILLED px · VENUE-CONFIRMED · ON THE BOARD".
5. Everything about other seats is 60 s late (`FLOOR.viewT()`, `delayTape = 60 s × 20 × speed`): board (`renderBoard` swaps rows → `roomRows()`), crawl, tiles. No riders (R62). Table sheet shows `FLOOR.tableHTML()`.

**Board/cuts/champion**: `renderBoard0` L1840 → round change notify "CUT · ROUND n / A, B OUT · k LEFT", "ROUND n OF N / k SEATS · 30 MINUTES OF TAPE"; done → "CHAMPION · NAME / THE BRACKET IS DONE".

**Table pot (points)**: `TABLE.deal(c)` on reveal when live: blind 5 PTS, pot = 5 × seats ("DEALT · BLIND −5 · POT n"); on decision, lowest Brier seat takes the pot ("YOU TAKE THE POT · n PTS" / "NAME TAKES THE POT").

**Producer-side flows present in code but unreachable in Arena UI** (prodRail hidden; `setMode('producer')` only via a producer link L2687 or `recBtn`): program switch (`setProgram` L2321), multiview (`renderMulti` L2346), switchboard (`renderSwitch` L2332 incl. UTIL AUTO/CALLER/CAMERA/RECORD), beats queue (`renderProducer` pTab `air` L2228), replay/sim transport (scrub/⏮/▶/speed RT,1,2,4,8,16), standings table, readers table, evals, build, contests directory + attach (`DIRECTORY` hard-coded 3 records L2357, `attachTo` L2370), take recorder (`recStart` L2646: tab capture → else compositor `COMP`; mic via getUserMedia), THE TAKE sheet (`recFinish` L2674: SAVE THE FILE · MP4/WEBM, SHARE THE RECAP, OPEN THE READ LOG). A producer link on this page: notify "THIS IS THE SEAT APP / A PRODUCER LINK OPENS THE PRODUCER APP · THIS ONE SEATS PLAYERS".

## A4. Data shown (units)

- **AR2 HUD** (`paint` L2858): name (or "Untitled contest"); chip DRAFT/OPEN/LIVE/DONE; reg = "`REGIME` · STRENGTH n%" (from `#aRegime`) or "N rounds · m min each" / "Solo session"; field `n /size` cap seated | in the field | standing; LED mm:ss (idle = roundMin; countdown; break = to next; round = left; done 00:00; ended --:--), caption "Round r/N · m min show", "Starts in", "Break · next semi-final", "Round r/N · to the cut (· held)", "Champion · Name" / "Session over · Name", "Ended at HH:MM ET"; bar = round/segment progress %. Air label Go live / On air / Held / Ended; sub "R{n} · mm:ss" / "Pre-show · mm:ss" / "Break · mm:ss" / "n seated".
- **Timeline** (`paintStrip` L2888): segments colored preshow/round/break/result, round labels "R{n} · 8→4", 5-min ticks, labels every 15 m ("15m"), playhead; right status "N min show · not started" | "The bracket is done" | "Starts in mm:ss" | "SEGNAME · mm:ss".
- **Room tiles** (`paintTiles` L2904, from `FLOOR.roomRows()`): initials or live cam (self), tag Lead / Cut R{n} / Out, badge ±$P&L (or #rank pre-start), first name, "B 0.xx" Brier, `feat` class = FEATURE.now(), heat ring `--act` = INTENT heat/3, open-seat tiles "+ Open seat"; cap "n live · ranked by P&L" / "n seated · m open".
- **Room totals** `#bdTot`: CONTRACTS x.x, FILLS n, AT RISK $, NOTIONAL $ / $x.xM, OPEN NOW n, PASSED n, ROOM P&L ±$, SEATS LIVE a / n, ROOM BRIER 0.xx, YOUR PTS (when live).
- **Island expanded** (seat mode `renderHUD` L1622): BALANCE $; YOUR SESSION P&L ±$; OPEN `n · ±$`; MISSED n; chips `#r OF n`, `ARENA $risk · n FILLS`, `PTS`, `BRIER 0.xx`, `OUT|IN PLAY`. Producer-mode variant: "ROUND r OF N · mm:ss TO THE CUT"/CHAMPION/THE ARENA; CONTRACTS; FILLS · OPEN; SEATS LIVE; chips LEADER, AT RISK, PASSED, ROOM BRIER, ON PROGRAM.
- **Island notifications** (mood up ◎ / dn ◆ / wr ⏱, 3 s each, vibrate): trade outcomes "TAKE HIT|STOPPED OUT|HOLD EXPIRED · ±$ / AGENT · SIDE @ px · EXIT x"; "YOU ARE OUT / BALANCE FLOOR HIT · $5,000"; flips; cuts; camera; screen; seating.
- **Board sheet** rows (`boardRow` L1837): rank 01, name (YOU + "$gap TO 0n" / "LEADING"), ±$ session P&L, Brier or "CUT R{n}"/OUT; note "Session P&L in dollars, realised plus open … Recomputed from the ledgers at HH:MM ET". Board header (`#bdRound`/`#bdClock`, hidden legacy): LEADERBOARD / STARTS IN / ROUND r OF N · k LEFT / SOLO SESSION / CHAMPION / SESSION OVER; clock mm:ss "TO THE CUT"/"LEFT"/"NOT SET".
- **Ledger tabs** (L2115): OPEN (BALANCE $, OPEN ±$ + ledger cards), BOOKED (REALISED ±$, MAX DRAWDOWN −$ + cards), MISSED (passed/expired cards priced "AT THE CALL"), RECORD (JUDGED agent · VERDICT n%, TRANSFER $→addr, rows `agent · SIDE @ px · HH:MM · code · $amt × lev · lever x× OVER|UNDER|AT` → ±$ + outcome/PASSED/MISSED/FADED/VOID/GATED/OUT), SAID (read log: title, tape time, fact ids, spoken text, kind), SEATS (per seat: RANK, BALANCE, SESSION, OPEN, FILLS, AT RISK, CONTRACTS, PASSED, JUDGED, BRIER, MAX DD; details table time/kind/call/detail/outcome ≤40; ACT AS), TERMS (R56–R58 turn text, format in play + R59–R63, rules: seats/bracket, start $10,000, eliminated at 50%, max leverage 5×, 3 live calls, score = session P&L, ties by calibration, flat at close, disputes by replay; EVIDENCE list with traps). Ledger card = card again with LED BOOKED/OPEN P&L/AT THE CALL ±$ and foot "RISK $ × lev · FILLED px · HH:MM ET" / "NO POSITION".
- **Table sheet** (`renderTable` L2091): not live → rules note + YOUR SEASON PTS, BLIND 5; seated → POT n, PTS; round → "ROUND · agent SIDE", pot, PTS; sealed note ("Every seat is deciding face down; the table flips at the lock in mm:ss. On camera: X — a camera choice, never a head start.") or flip line; riders block (`RIDERS.html`: NAME · x% RODE → $filled, crowd note); market decided text; seats grid: name + `BACK|PASS · n% (· B 0.xx)` or "locked · face down" / "deciding…".
- **Agents sheet** (`renderAgents` L2130): per agent: rung (+ELIGIBLE), n CALLS, n BACKED, W/L, win %, 3-step ladder, exam rows BOOKED OUTCOMES ≥ 6, WIN RATE ≥ 62%, ZERO CEILING BREACHES CLEAN.
- **Account sheet** (L2133): NAME input, BALANCE $ (· OUT), SEASON PTS, CALIBRATION; Wallet note; address; WITHDRAW $ ruler; HOLD TO SEND; "Simulated transfer…"; RESET MY LEDGER.
- **Chart max**: regime label + "n% · Δ cumDelta · ABS px", call header "SYM SIDE @ px", LED "EXPIRES mm:ss"/outcome/"VIEWING HH:MM · n MIN BACK"; legend POC, value area 70%, profile, sells/buys, absorption wall, your entry/stop/take.
- **Go-live sheet**: felt table "CONTEST NAME" + "a of n seated"/"A table for one"; Format note; slider readouts ("8 seats", "30 min", "5 min"/"No break"); Run of show "N min"; CTA "a of n seated / R rounds · N min · k open".

## A5. Evals — see §E (Arena lists).

---

# B. PRODUCER V3 (`v3.html`)

Boot: `CS.boot(location.hash)` P:L2562 → local contest or a record's world `W` (tape seed/rotate/instruments, seats, invited, lobby, contest format, room, startMin/nowMin). `setMode()` is forced to `'producer'` (P:L3745). v2 CSS hides the whole seat UI: `#logo #hud #onair #userbtn #hostbadge .regime #board .crawl #deckwrap #hem #empty #bnav #mode #stage .hostcap #progbar` (P:L591). The v3 console then MOVES v2 parts into `#v3 .chassis`.

## B1. Surfaces

| Region | id | Purpose · data |
|---|---|---|
| Chassis | `#v3 .chassis` → `.lcol` (screen `.glass`, card rail `.crail`) + `.rcol` (HUD `.hud`, contestants `.faders`) | |
| HUD | `.hud[data-state=idle|round|last|break|held|done]`: `#hContest` (name ▾, opens Contests sheet) `#hName`; `.h-clock` `#hBig` (7-seg) `#hCap` `#hBar`; `.h-field` `#hIn` `#hInCap`; `.h-lead` `#hDot` `#hLead` `#hLeadCap` (**hidden** by CSS L1552); `.h-ctl` air control `#v3air` (`#v3hold`, `#v3stream` switch, `#v3tc` "Rec m:ss") | `paintRail` L4278 |
| Glass / screen | `.glass` holds `#v2top` (hidden), `#hotzone`, `#v2tl`, `#hottally`, `.snav` (hidden), `#prodRail` (drawer), `.setpanel` | |
| Hot zone (broadcast frame, 16:9) | `#hotzone` ⊃ `#v2band` + `#stage` (⊃ `#stageVid`, `#program`, `#stageCards`, `#progbar`, `#v2pip`, `#v2cons`) | exactly what the take records (R41) |
| Band | `#v2band` (`paintBand` L3957) | stage: STAGE icon + ROOM P&L ±$, OPEN n, FILLS n, AT RISK $, SEATS IN a / N; seat on program: `seatBandHTML(seat,t,true)` (BALANCE/OPEN/P&L/FILLS/AT RISK/RETURN / RISK) |
| Program | `#program` svg (`renderProgram` L3420: `drawSeatScreen` reconstructed chart, candles 56) | seat screen on program |
| Camera box | `#v2pip` (`mountPip` L3454): live video or initials slate; class = feed state (live/muted/absent); hidden with `body.nopip` | |
| Considering pill | `#v2cons` (`paintCons` L3952): VERB tag (heat idle/look/work/commit), `SIDE px`, sub (agent · detail) | hidden when idle |
| On-air cards | `#stageCards` (`cardsHTML` L3231): Regime, Final shape (bars %), Leaderboard (rank/name/±$/Brier|OUT), Lower third (who / "Leaning|Reading as SHAPE · n%" / evidence), Partners roll ("THE ARENA IS BROUGHT TO YOU BY" + 6 marks), Ticker "TAPE" = `tapeHTML` call tape | |
| Call tape ticker | `callTape` L3240 / `tapeHTML` L3247 | per call: HH:MM, ▲ LONG/▼ SHORT, SYM px, agent, "A, B +n backed"/"no one backed", "n passed", outcome LIVE/TOOK/STOPPED/… |
| Timeline | `#v2tl` → `#v2ruler` (`#v2rsvg` segments + minute ticks + boundary clocks, `#v2fill`, `#v2head`, `#v2clock` HH:MM ET, `#v2rnd` status) (`drawRuler` L3907, `paintHead` L3930) | status "NOT STARTED · RUNTIME N MIN" / "CHAMPION NAME" / "HELD · SEG · THE TAPE IS STOPPED" / "SEG · 8→4 · NEXT IN mm:ss"; clock/rnd hidden on phone |
| Tally | `#hottally` "Live"/"Rec" red frame over hot zone (`paintTally` L4272) | sibling, never in output |
| Card rail | `.crail .cr-track` `.cr-stop[data-k]` (RAIL L4102) | cards + producer switches, lamps |
| Contestants | `.faders #v3strips .strip.tile` (`paintStrips` L4047) | Stage tile, one per field seat, Caller tile |
| Settings panel | `.setpanel` "Show settings" (SET L4011) | 4 sliders |
| Drawer | `#prodRail .pb#prodBody` (body.drawer) with `.dsel` sub-tabs | CONTESTS/BEATS/REPLAY/STANDINGS/READERS/MULTIVIEW/EVALS/BUILD, SWITCH (`renderSwitch`) — **no visible opener in V3** (`.snav` hidden L733, `.pads` hidden L1421) |
| Pads / phone nav | `.pads #v3pads` (bank Controls: Camera, Mic, Auto, Settings, Screen, Record, Multiview, Standings, Beats, Evals), `.pnav` (Contestants / Controls) | **hidden** (L1421) |
| Sheets | `#shContests` (Contests), `#shLive` (Go live), `#shTake` (THE TAKE), `#shPay`, `#shBoard`, `#shTable`, `#shLedger`, `#shAgents`, `#shAccount` | only Contests, Go live, Take (and Ledger via take's "OPEN THE READ LOG") are reachable |
| Overlay route | `#overlayOnly #ovl` (`#overlay`) | |
| Hidden v2 parts | `#v2top` (`v2name`,`v2phase`,`v2role`,`v2mid`,`v2hold`,`v2tc`), `#v2lanes` (card lanes) | still painted; `v2hold` is clicked by `AIR.hold()`; `v2tc` feeds `v3tc` |
| Hidden seat UI | full seat app (deck, tear, island, bnav incl. `#cambtn`, `#hemBtn`, `#mode` ARENA/PRODUCER, `#glswipe` "SLIDE TO GO LIVE", chartmax) | code live, UI hidden |

## B2. Controls

| Control | Does |
|---|---|
| `#hContest` name ▾ | `csOpen()` L4251 → Contests sheet |
| Air slide `#v3stream` | `airSwipe` L4203: drag >0.7 → `AIR.on()`; live drag <0.3 → `AIR.off()`; tap idle (host, not started) → Go-live sheet, else nudge "Slide to go on air"/"Slide back to come off air"; Enter/Space toggles |
| `AIR.on()` L4196 | host before start: `ROOMS.gate()` must pass (else toast why + open Go-live) → `setLive(true)`; attached producer / already started: `UI.live=true; recStart()`; notify "ON AIR / NAME · YOUR PROGRAMME|THE SHOW" |
| `AIR.off()` | host local started: `setLive(false)`; else `UI.live=false`, `recStop()`, "OFF AIR / THE CONTEST CARRIES ON" |
| Hold `#v3hold` | `AIR.hold()` → `#v2hold` click: toggle `UI.playing` ("HELD · THE TAPE IS STOPPED FOR EVERYONE" / "RESUMED"; "THE CONTEST HAS NOT STARTED"); icon ❚❚ ↔ ▶ |
| Timeline drag `#v2ruler` | pointerdown/move → `seekTo` = scrub `UI.t` (live scrub on console) |
| Rail stops (click = one switch; ←/→/↑/↓ move cursor, Enter/Space flip) | Regime `rg`, Shape `sh`, Leaderboard `lb`, Lower third `l3`, Ticker `tk`, Partners `pt` → `takeAir(k)` (one graphic per zone: rg upper-left; sh+lb right; l3 lower; tk ticker; pt partners); Cam box `pip` → toggle `ENGINE.air.pip`/`body.nopip`; │ Camera → `toggleCam`; Mic → `captureMic`/`muteMic` cycle (OPEN → OPEN · LIVE → MUTED); Screen → `captureScreen(ME)` / stop; Record → `recStart`/`recStop`; Auto → auto-accept beats; Landscape (hidden) → `goLandscape`; Settings → setpanel |
| Contestant tile face | Stage tile → `setProgram(null,'stage')`; seat tile → `setProgram(seat,'screen')`; Caller tile → arm/disarm caller (`CALLER.armed`) |
| Tile mute | seat: `setMute(seat)` (own → `muteMic`); caller: `CALLERCH.muted` + `CALLER.stop()` |
| Settings sliders | Caller volume 0–100 % step 5 (`PREFS.callerVol`); Beats a minute, at most 1–12 (`PREFS.maxBeatsPerMin`); Time between regime beats 30–300 s step 10 (`PREFS.gapSec.regime`); Time between lower thirds 60–900 s step 30 (`PREFS.gapSec.levels`, shown min); Done |
| Contests sheet | filters All/Live/Open/Finished (counts); rows → `attachTo(cid, 'producer', producerKey)` (other contest → reload with its link; `__home` → `goHome()`); current row closes; paste link `#csLink` + Attach `#csAttach`; auto-refresh 1 s |
| Go-live sheet (`renderLive` L3128) | seats `.pseat` (open room: offer lobby head `offerNext/accept`; invite room: next roster; taken → `stand` (refund) + rejoin lobby); `#cname`; copy seat/producer link; **Seats** Invite only / Open lobby (`rAccess`); **Lobby** row (waiting count + faces); **Entry** Free / Paid (`rEntry`; → free refunds; paid forces size ≥2, charges seated); Colour; sliders Field, Round length, Break, (paid) Buy-in [5,10,25,50,100] + stepper `#bMinus` `#bIn` `#bPlus` (any $1–$10,000 whole cents, Enter/↑/↓, `ROOMS.reprice`), House rake [0,5,10,15,20 %]; prize pool block; paid-out block; Run of show; `#goBtn` disabled until `ROOMS.gate().ok`; `#standBtn` End the contest |
| Drawer tools (code; no visible opener) | SWITCH (`renderSwitch`: seat keys → `setProgram`, STAGE key, card keys → `takeAir`, UTIL AUTO/CALLER/CAMERA/MIC/SCREEN/RECORD), CONTESTS dir + ATTACH, BEATS (card tabs, ACCEPT/SKIP queued, tap accepted → marked read → SAID), REPLAY (scrub, ⏮, ▶/❚❚, speed RT/1×/2×/4×/8×/16×), STANDINGS, READERS, MULTIVIEW (tiles → `setProgram`, "PROGRAM · THE STAGE"), EVALS (RUN ALL), BUILD |
| Take sheet | SAVE THE FILE · MP4|WEBM (`saveTake`: `window.claude.use('downloads')` → showSaveFilePicker → anchor), SHARE THE RECAP (`shareTake`), OPEN THE READ LOG (ledger SAID) |
| Keyboard | Esc: close Contests sheet → settings → drawer → phone sheet; buy-in field keys; rail arrows |

## B3. Flows

**Decide a card (old "first look" turn, R19)** — code only; the deck is hidden in V3:
FIRST L2997: `window 20000` ms, `of(c)` = seated[`c.seq % n`], `closedToMe(c)` when table live and not my look. Card (P:L2844) has ▶ `chplay`, EXPIRES LED, conf row (table only: 55/70/85/95 %, "CONFIDENCE · FOR THE POT"), `.firstlook` banner ("YOUR FIRST LOOK" / "NAME HAS FIRST LOOK" + seconds; card `.waiting`), PASS ("NO POSITION" / "NO CALL · FOR THE POT") → `judge(c,'pass')` + pass entry immediately (table: `lockToast`), FADE (table only, "AGAINST · FOR THE POT") → judge fade + pass faded, LONG/SHORT → blocked during another's first look ("NAME HAS FIRST LOOK · Ns") → `judge(c,'back')` + `openPay`. `consent()` fills immediately at next print (no seal/flip), notify "BACKED · SIDE $ / FILLED px · RISK $ · TARGET +$". Window expiry while live → missed pass. No SEAL/RIDERS/FEATURE.

**Go live (host)**: air slide or Go-live `#goBtn` → gate (`ROOMS.gate`: "n seats still to fill" / "n players still to pay" / "A paid room needs at least two players") → `setLive(true)` P:L3198 (same as Arena + `setMode('producer')` + **auto `recStart()`**). `#trayStream` (hidden tab) does the same.

**On air (attached producer)**: `AIR.on()` only toggles `UI.live` + take; the contest clock is never restarted (eval).

**End**: host `setLive(false)` ("ENDED / THE TABLE STOOD UP", stops take, camera if auto). Producer `AIR.off()`.

**Hold**: as B2; timeline status "HELD"; HUD cap "Held · …".

**Program switch**: tile tap → `setProgram(seat,kind)` L3416 → PROGRAM.log `{at,tape,seat,kind,contest,producer}` → `PRODUCTION.save()` (localStorage `perch.production.<contest>.<producer>`) → SAID "PROGRAM · NAME" → band/pip/cons switch. `PRODUCTION.programAt(t)` replays the log. Attached non-open contest opens on the leader (L4303).

**Take / record**: `recStart` P:L3825: getDisplayMedia (tab, audio) → if `RestrictionTarget` → element-capture `#hotzone` ("hot zone · element capture") else stop tab video, compositor canvas 1280×720 @30 ("hot zone · compositor"); audio = tab audio + mic feed from FeedTransport (else getUserMedia); MediaRecorder mp4/webm 5 Mbps. HUD "Rec m:ss", tally "Rec". `recStop` → `recFinish` → THE TAKE sheet: TAKE m:ss, FILE x.x MB · EXT, CALLS READ n, SESSION ±$, notes, recap text (`recText`: "N min live … n backed, m passed · $ at risk · session ±$ · k calls read. #PERCH #agentictrading"), video preview, buttons.
Compositor `compDraw` (P:L3766) draws: band (`drawBand` from `#v2band` cells), program image/stage camera or field, camera box, on-air cards, considering pill, call-tape ticker, partners.

**Feeds (FeedTransport, 13.6)**: `FeedTransport` P:L3313 contract `use/publish/unpublish/subscribe/participants/on`; `LocalTransport` L3324 (this machine only). `FEEDS.kinds screen|camera|mic`, `states live|reconstructed|muted|absent`, `consent[seat.kind]` (R14). `toggleCam` publishes `camera`; `captureMic(seat)` L3338 publishes `mic`; `muteMic` disables track; `stopMic`; `captureScreen(seat)` L3346 publishes `screen` (getDisplayMedia video:true, any surface). `seatFeeds(seat)` L3350 → labels LIVE / RECONSTRUCTED / MUTED / NO MIC / NO SCREEN / NO CAMERA (`feedLabel`). Multiview foot "SCREEN · CAM X · MIC Y".

**Camera** (R55): same `toggleCam`/`camWhy` as Arena + FeedTransport publish; `#cambtn` hidden, so via rail Camera stop; tiles show live camera.

**Contests attach (ContestStore)**: CS records (5 seeds L2517: Lagos Late Session, Sunday Sprint, Perps Ladder, Friday Invitational, Wednesday Nightcap; + local `perch.contests.v1`), `validate` rules (size ∈1,2,4,8,16,32; roundMin 1–120; primary instrument first; paid: buy-in $1–$10,000 whole cents, rake ≤20 %, ≥2 seats; startMin on tape; ≤ 390 tape min), `phaseOf/segmentOf/summary/worldOf/boot/link`. Sheet row → `attachTo` → other contest: toast "Attaching · NAME" + reload with `#contest=…&role=producer&key=…`; boot notify "PRODUCING · NAME / PHASE · n SEATS · LOADED FROM ITS RECORD" or "PRODUCER · KEY REFUSED". Home row "Back" → `goHome()` ("Back to your contest", strip hash, reload).

**Rooms / lobby / buy-in / pot / rake** (ROOM L3060, ROOMS L3064):
- ROOM `{access invite|open, entry free|paid, buyIn 25, currency USDC, rakeBps 1000, rakeCapBps 2000, holdSec 30, lobby[], seats{}, pot[] (cents ledger: buyin/refund/rake/payout), settled, cancelled, hostId}`.
- Phases draft → open → filling → ready → live → done → settled (| cancelled) via `ROOMS.phase()`.
- `sit(id,via)` (paid → buyin line), `stand(id)` (refund), `lobbyJoin/waiting/offerNext/accept/decline` (FIFO), `gate()`, `reprice(v)` (refund + re-charge every paid seat; locked after start), `step(v,dir)` (1/5/25/100 steps), `cancel()` (refund all), `settle()` (payout by standings order; PAYOUT_TABLES 2:[1] 4:[.7,.3] 8:[.5,.3,.2] 16:[.4,.25,.15,.1,.05,.05]; rounding dust to 1st; rake line), `projected(n)`, `potOf()` {gross, rake, pool, inn, back}.
- Auto-settle when contest done (P:L4285) → toast "Pot settled — NAME wins $X"; HUD cap "Champion · Name · $X".
- Go-live pot UI: "Prize pool at a full table $pool", "n × $buyIn = $gross · house keeps $rake", place bars 1st…6th $, "In the pot now: $gross from n paid seats at $b (· re-priced)"; settled "Paid out $pool", places name $, "House rake $ · every cent of $ accounted for".

**Commentary beats queue** (ENGINE L3216): every ≥90 s of tape `render()` → `SP.marketFacts + tourFacts` → `ENGINE.step()` groups REGIME (needs 4 confirmations), HEADLINE, WHAT WOULD CHANGE IT, LEVELS, STRUCTURE, ORDER FLOW, TOURNAMENT; per-kind gap (`PREFS.gapSec`, default levels 360, tournament 540, others 90 s), `maxBeatsPerMin` 6; importance ≥.5 auto-accepted when `UI.auto`, else queued; BEATS tab: card tabs (Regime/Shape/Leaderboard/Lower third/Ticker/Partners) "w waiting · unread / accepted", beat row "TITLE (· UPDATED) · as of HH:MM ET · conf n%", spoken text, ACCEPT/SKIP; tapping accepted → status read → SAID. Taking a card to air is `takeAir` (rail).

**Caller**: Caller tile arms `CALLER` (reads revealed cards in order with count-in 3); mute tile stops it; `PREFS.callerVol`.

## B4. Data shown

- **HUD** (`paintRail` L4278): name; LED mm:ss (idle = roundMin; round = left; break/preshow = to next; done 00:00); cap "Round 1/N · N min show", "Round r/N", "Round r/N next" / "Break"…, "Held · …", "Solo · over", "Champion · Name (· $payout)"; bar %; `hIn` alive / size or seated / size, cap "in"/"seated"; lead (hidden) "Name ±$net", cap leader/final; air label Go live / On air / Held, "Rec m:ss".
- **Tiles**: Stage ("Host"), seats (±$net if trades else #rank; out class; cam video; heat ring; mute icon), Caller ("Armed"/"Voice").
- **Band**, **pip**, **cons**, **call tape**, **cards** as B1.
- **Contests sheet row**: thumb (tint + mark + lamp live/open/done), name, sub "Live · Round r/N · n min left" / "Open · a/b seated · n in lobby" / "Setting up · …" / "Finished · replay", tags "$b in · pot $X" or "Free", instruments, "Host Name", right "n/size", action On console / Back / Replay / Produce; footer note "Producing is read-only…".
- **Multiview tile** (drawer): seat band (compact + intent phrase), reconstructed chart, pip, foot "OPEN/FLAT · n FILLS" or "CONSIDERING SIDE px" / "BACKED $" / "PASSED" / "LET IT EXPIRE", feed labels.
- **Standings** (drawer): # · seat · session $ · balance · open · notional · per $ % · brier · max dd.
- **Readers**: agreement %, fact/conf/imp/spoken/refs table.
- Ledger/Table/Agents/Account/Board sheets exist with the Arena's content (Table/TERMS use first-look wording) but are unreachable in V3 except Ledger via the take.

---

# C. Lexicon occurrences (on-screen strings → new lexicon)

| Word | Arena V3 (key strings, L) | Producer V3 (key strings, L) |
|---|---|---|
| **Contest** | "THE CONTEST ENDS" 1472; "IN A REVEAL CONTEST YOU TRADE THE CALLS · OPEN FLOOR TRADES FREELY" 2032; "NO SCREEN IN A REVEAL CONTEST" 2080; "THE CONTEST IS LIVE" 2190; "The contest is live. Ending it closes the table for everyone." / "End the contest" 2730; "SLIDE BACK TO END THE CONTEST" 2851; "THE FORMAT IS FIXED ONCE THE CONTEST STARTS" 2753; rail door label "Contest" 2792; `#ar2name` aria "The contest", "Untitled contest" 2861; aria "Contest name" 2723; TERMS "A contest is N seats — a bracket of …" 2126; old sheet "STAND UP · END THE CONTEST" 2170 (overridden); prodRail tab "CONTESTS" 982 (dead); "NO CONTEST ID"/"NO SUCH CONTEST" 2370 | sheet title "Contests" 2008, aria "Open contests" 3989, tab "Contests" 4008; "End the contest" 3167; "The contest has started — the price is set" 3106/3163; "THE CONTEST HAS NOT STARTED" 3903; "OFF AIR / THE CONTEST CARRIES ON" 4201; "Back to your contest" 3478; "Every contest" sheet section 4247; "PRODUCING · NAME" 3974 |
| **Seat** | band/tiles "seated", "in the field", "standing" 2865; "Open seat" tile 2913; "n seated · m open" 2917; "SEATED · NAME / SEAT i OF n · THE TABLE IS FILLING" 2190; "a of n seated" felt 2713; "Copy seat link" 2722; `#bdTot` "SEATS LIVE a / n" 1852; ledger tab "SEATS" 974, "ACT AS"/"ACTING AS" 2124; "A PRODUCER CANNOT ACT AS A SEAT" 1524; "NOBODY SEES IT · FILLS AT THE LOCK PRINT WITH EVERY SEAT" 1831 | "seated"/"in" `hInCap` 4293; band "SEATS IN a / N" 3961; Go-live "Seats: Invite only / Open lobby" 3157; "a of n seated · k paid" 3176; contests "a/b seated" 4231; "SEATS ARE CLOSED · PHASE" 3483 |
| **Pass / PASS** | card "PASS" 1702; chart-max "PASS" 1589; toast "LOCKED FACE DOWN · PASS · CHANGE IT UNTIL THE LOCK" 1892; flip "n BACK · m PASS" 1928/1935; seal chip "NAM P" 1935; "YOU PASSED THIS ONE" 1586; stamp "PASS" 1750; ledger "PASSED" 2102/2115; crawl "✕ PASSED" 1854; totals "PASSED n" 1852; RIDERS "NAME PASSED, SO NOTHING FILLED" 2007; table "BACK|PASS · n%" 2094 | card "PASS · NO POSITION" / "NO CALL · FOR THE POT" 2844; "FADE · AGAINST · FOR THE POT"; lockToast "LOCKED · PASS AT n%" 2911; ticker "n passed" 3248; stamp "PASS"/"FADED"/"MISSED" 2891; eval summary "n OF m PASS" |
| **Eliminated / OUT** | chip "OUT"/"IN PLAY" 1646; "YOU ARE OUT / BALANCE FLOOR HIT · $5,000" 1650; "YOU ARE OUT · BALANCE FLOOR" 1831; board "OUT", "CUT R{n}", title "eliminated on the balance floor" 1837; "CUT · ROUND n / A, B OUT · k LEFT" 1846; tile tags "Cut R{n}" / "Out" 2908; account "· OUT" 2133; stamp "OUT" (gate/out pass) 1750; TERMS "Eliminated at 50% of start" 2126 | same shared strings (2788, 2792, 2976–2977, 2985, 3041, 3234 lb card "OUT", 3267 standings "· OUT") |
| **Winner / Champion** | board "CHAMPION" + name 1843–1844; notify "CHAMPION · NAME / THE BRACKET IS DONE" 1848; island "CHAMPION" 1631; LED cap "Champion · Name" / "Session over · Name" 2872; tile tag "Lead"; pot "YOU TAKE THE POT · n PTS" / "NAME TAKES THE POT" 2095 | timeline "CHAMPION NAME" 3936; HUD "Champion · Name · $payout" 4288; toast "Pot settled — NAME wins $X" 4285; `hLeadCap` "leader"/"final" 4296; settled "1st NAME $" 3151 |
| **Room** | section "The room" + cap 2818/2917; "ROOM P&L", "ROOM BRIER" 1852/1636; ticker "ROOM ±$" 2227; Open Floor note "the room is 60 s late" 2726; "THE ISLAND NOW READS THE WHOLE ROOM" 2601 (dead) | band "ROOM P&L" 3961; v2mid "ROOM ±$" 3964 (hidden); ticker "ROOM" 3250; room/pot rules ("A paid room needs at least two players" 3088); eval names (rooms) |
| **"first look"** | none (R56 eval asserts absence, L1944–1946) | "FIRST LOOK IS NOT YOURS YET" 2740/2907/2971; "NAME HAS FIRST LOOK (· Ns)" 2741/2908; banner "YOUR FIRST LOOK" 2893; Table note "First look: yours on this call / X's on this call — the button rotates every call…" 3004; Table intro "one seat gets first look for 20 seconds" 2999; TERMS 3034; eval "R19 · first look rotates evenly" 3584 |
| **Table** | sheet "THE TABLE" 972; door "Table"; "THE TABLE FLIPS IN mm:ss" 1583; "THE TABLE HAS FLIPPED · IT IS LOCKED" 1889; aria "The table, face down" 1702; table note "The table opens when you go live. A stream is a table…" 2091; "A TABLE FOR ONE"/"A table for one" 2153/2713; "THE TABLE IS FULL" 2736; "YOUR SEAT IS AT THE TABLE…", "THE TABLE STOOD UP" 2190; l3 "LIVE · THE TABLE" 2224; share "Sit down at my table on PERCH" 2139; "one print for the whole table" 1928 | same shared + "The table is full" 3172; "The table is full" gate reason 3091; "The contest is live. Ending it closes the table for everyone." 3167 |
| **Round** | ROUND_NAME "SOLO SESSION / FINAL / SEMI-FINAL / QUARTER-FINAL / ROUND OF 16 / ROUND OF 32 / ROUND i OF n" 1461; board "ROUND r OF N · k LEFT" 1843; notify "ROUND r OF N" 1847/2190; "LIVE · ROUND 1 · 30 MIN" 2190; LED "Round r/N · to the cut" 2874; strip "R{n} · 8→4" 2894; air sub "R{n} · mm:ss" 2882; slider "Round length" 2701; table "ROUND · agent SIDE", "The next revealed call deals the round." 2092/2096 | HUD "Round r/N", "Round r/N next" 4284–4290; timeline segment names 3918; slider "Round length" 3123; contests "Round r/N" (CS segmentOf "Round i/n", "Break · round n next") 2489–2490 |
| **Bell** | none | none |

---

# D. Diff

## D1. In Arena V3, missing from Producer V3
- **SEAL** sealed-reveal turn (R56): face-down lock/unlock/CHANGE, seal row + bar, one-print flip, void, `SEAL.evals` (9) — Producer still has `FIRST` (R19) + immediate fills + FADE.
- **RIDERS** (R57) crowd copies, **FEATURE** (R58) featured seat.
- **FLOOR** Open Floor format (R59–R62): format picker, Trade door/ticket `#shTrade`, own trades, verified-only scoring, 60 s delayed room, `FLOOR.evals` (5).
- **SCREEN** (R63): window-only share to the stage, `#floorBadge`. (Producer has a different `captureScreen`: any surface, feed only.)
- Card confidence chip `.cconf` (Producer uses conf row + FADE).
- AR2 console: DOORS icon row (You/Tape/Chart/Table/Ledger/Agents/Trade/Screen/Camera/Board/Contest), room tiles w/ Brier + featured + cut tags, `#bdTot` room totals, seat band `#aband` at top of screen, timeline with caller line `#hemTx`, `AR2.evals` (9). Seat-facing sheets reachable (Table, Ledger, Agents, Account, Board, Chart).
- Camera R55 is **not** missing from Producer: `CAM`/`camWhy`/`toggleCam` and both R55 evals exist in both (P: L2684–2694, L4416–4417 — only in `window.__evals`). Only Arena has the eval "V2 · the camera has a door on the rail…".

## D2. In Producer V3, missing from Arena V3
- ContestStore (records, validate, worldOf, boot from link, seeded directory, goHome); Arena's DIRECTORY is 3 hard-coded placeholders and attach never loads another world.
- **Rooms**: access invite/open, **lobby** FIFO offers, **entry free/paid**, **buy-in** (sliders + stepper, reprice), **pot** ledger in cents, **rake** (cap 20 %), payout tables, gate, cancel/refund, settle + UI (prize pool, paid out); 13 room/pot evals + 1 buy-in eval.
- **FeedTransport/LocalTransport**, FEEDS model (screen/camera/mic, states, consent), **mic** capture/mute/stop, per-seat feed labels, camera box `#v2pip`, `mountPip`, tile mute, Caller tile/mute, `PREFS.callerVol`.
- v2/v3 console: HUD with 7-seg + hold+air unit (`AIR` host vs attached producer semantics), hot zone (16:9) + tally, band `#v2band` with room stats, considering pill `#v2cons`, scrubbable timeline `#v2tl`, card rail (6 cards + Cam box + Camera/Mic/Screen/Record/Auto/Landscape/Settings), show-settings panel, contestants tiles, Contests sheet `#shContests`, landscape fit (`fitSide`, `goLandscape`), phone sheets (hidden).
- Take recorder upgrades: element capture of `#hotzone` (RestrictionTarget) / compositor of the hot zone (band, pip, cons, call tape); mic from the feed; auto-record on go-live.
- Call-tape ticker (`callTape`/`tapeHTML`).
- Producer program/multiview/switch/beats/replay/standings/readers/evals/build/contests/take exist in Arena **as code only** (`#prodRail` permanently hidden A:L426), so in UI terms they are Producer-only. Arena's multiview lacks feeds/pip; its switchboard UTIL lacks MIC/SCREEN.
- Evals only in Producer: feeds/HUD-component block (P:L3597–3606), transport contract (L3625–3633), mic (L3637–3641), production persistence (L3665–3668), `R19 · first look rotates evenly` (L3584), both `__extraEvals` blocks (L4307–4400), layout wrapper (L4411–4419). Evals only in Arena: SEAL (9), FLOOR (5), AR2 (9).

## D3. Reachability caveats (both builds)
- Arena: producer rail, `recBtn`, program switch, beats, take, contests attach — unreachable (hidden CSS); producer link only flips `body.producer` which hides the deck.
- Producer: deck/cards/decision flow, island, bnav, chartmax, Table/Ledger/Agents/Account/Board sheets — hidden; drawer tools (multiview, beats, replay, standings, readers, evals, build, switch) have no visible opener in V3 (`.snav` L733 and `.pads/.pnav` L1421 are `display:none!important`); `v3` eval text claims they sit "behind the contest's name" but `csOpen` shows only the Contests list.

---

# E. Evals (verbatim `add('…')` names, in source order; `{x}` = concatenated value)

#### Arena · runEvals core (L2448–2582; SEAL.evals() spliced at L2474, FLOOR.evals() at L2476) — 65 add() calls
- L2451 `Standings are derived, not stored`
- L2454 `Every P&L traces to that seat's entries`
- L2457 `Replay is deterministic`
- L2460 `Ticket outcomes are a pure function of the tape`
- L2463 `R5 · never more than {SP.RULES.maxOpen} live calls`
- L2466 `R6 · elimination is absorbing`
- L2469 `No seat goes below zero`
- L2472 `R18 · calls are shared, never claimed`
- L2479 `Calibration is a Brier score`
- L2482 `Every spoken fact cites a reader`
- L2486 `The bracket halves and is deterministic`
- L2487 `The bracket halves and is deterministic`
- L2490 `A contest id is deterministic and unique`
- L2491 `One contest, two links, two doors`
- L2492 `A producer key is bound to its contest`
- L2494 `A wrong producer key is refused`
- L2495 `The state machine only moves forward`
- L2496 `Seats cannot join a finished contest`
- L2497 `A producer can attach to a finished contest`
- L2498 `A producer is read-only`
- L2499 `A producer cannot open the consent sheet`
- L2501 `Attaching is logged with the contest id`
- L2502 `Producers are independent`
- L2503 `The programme log carries the contest`
- L2506 `Every back is an order with a fill`
- L2507 `A fill is priced by the venue, within reach of the quote`
- L2508 `Nothing unverified reaches the standings`
- L2510 `The book's fees are the fills' fees`
- L2512 `Net never exceeds gross`
- L2513 `Rank is on net`
- L2516 `Every reader carries a score per venue`
- L2517 `A call's reader confidence is its earned hit rate`
- L2519 `No two beats of one kind inside its gap`
- L2520 `The knobs persist`
- L2523 `The contest service answers the directory and the schedule`
- L2524 `Join is refused through the API when seats are closed`
- L2527 `Every call names an instrument in the registry`
- L2528 `Every instrument has its own tape`
- L2529 `A seat's equity is the sum of its per-instrument P&L`
- L2530 `Dollars are dollars across instruments`
- L2531 `Rank is return on risk, not raw dollars`
- L2535 `An instrument can be added without touching anything else`
- L2540 `The leaderboard loses a seat when the contest does`
- L2542 `The cut is written on the row`
- L2543 `Survivors rank above the eliminated`
- L2545 `One seat is left standing`
- L2546 `The bracket is cut from the seats that sat`
- L2551 `A schedule is rounds and the breaks between them`
- L2552 `Segments tile the runtime with no gap and no overlap`
- L2553 `Runtime is the sum of its parts`
- L2554 `Rounds are named by the field they hold`
- L2556 `Any field shape schedules itself`
- L2558 `A contest with no break has no break segment`
- L2560 `A break is a segment you can be inside`
- L2562 `The next touch point is always known`
- L2563 `The last segment has no next segment but has an end`
- L2565 `Every signal kind has a word`
- L2567 `A signal carries what raised it`
- L2569 `The pipeline does not stutter`
- L2571 `The latest signal is the state`
- L2573 `Heat rises with commitment`
- L2575 `A signal expires rather than lying`
- L2578 `The seats speak through the pipeline`
- L2579 `The strongest signals reach the read log`
- L2581 `Venue gate is in force`

#### Arena · SEAL.evals() (L1941–1984) — R56–R58 — 9 add() calls
- L1946 `R56 · no trace of the retired R19 turn`
- L1949 `R56 · every seat can lock every open call`
- L1958 `R56 · while a window is open no decision on it is visible`
- L1963 `R56 · every back on a revealed call fills at one time and one print`
- L1968 `R56 · a decision can be changed until the lock and never after`
- L1971 `R56 · the flip accounts for every seat, back or pass`
- L1975 `R56 · a call the tape decides inside the window is void for every seat`
- L1980 `R57 · riders fill at the players' print, pro-rata under the cap; the split is hidden until the flip`
- L1983 `R58 · the featured seat rotates and gates nothing`

#### Arena · FLOOR.evals() (L2051–2073) — R59–R63 — 5 add() calls
- L2054 `R59 · the format is fixed at the start, and Open Floor deals no calls`
- L2063 `R60 · in Open Floor only venue-confirmed fills are scored`
- L2066 `R61 · every surface shows other seats {this.delaySec} seconds late`
- L2069 `R62 · riders never deal or settle in Open Floor`
- L2072 `R63 · a shared screen is one window, in Open Floor only`

#### Arena · AR2.evals() (L2923–2946; appended by runEvals wrapper L2950, error fallback name `V2 · the skin evals ran`) — 9 add() calls
- L2926 `V2 · the skin moves the Arena's parts, never copies them`
- L2929 `V2 · every door of the Arena has a key on the icon row`
- L2931 `V2 · the LED is the schedule, not its own clock`
- L2933 `V2 · the tiles are the standings, in order`
- L2935 `V2 · one front door: Go live is the air control, the old swipe is retired`
- L2937 `V2 · the Go-live sheet is the console's — ruled sliders, the run of show, one door`
- L2941 `Going live puts the host on camera (R55)`
- L2942 `The camera never blames the host for a missing button`
- L2945 `V2 · the camera has a door on the rail, and its lamp tells the truth`

#### Producer · runEvals core (L3556–3727; __extraEvals spliced at L3634 with error fallback name `Console evals ran`) — 89 add() calls
- L3559 `Standings are derived, not stored`
- L3562 `Every P&L traces to that seat's entries`
- L3565 `Replay is deterministic`
- L3568 `Ticket outcomes are a pure function of the tape`
- L3571 `R5 · never more than {SP.RULES.maxOpen} live calls`
- L3574 `R6 · elimination is absorbing`
- L3577 `No seat goes below zero`
- L3580 `R18 · calls are shared, never claimed`
- L3584 `R19 · first look rotates evenly`
- L3587 `Calibration is a Brier score`
- L3590 `Every spoken fact cites a reader`
- L3594 `The bracket halves and is deterministic`
- L3595 `The bracket halves and is deterministic`
- L3597 `Every seat has two feeds`
- L3598 `A feed always has a state`
- L3599 `A screen is never missing`
- L3600 `A camera says so when it is not there`
- L3601 `Every multiview tile carries a picture-in-picture`
- L3604 `The HUD is one component`
- L3605 `Every band figure comes from the fold`
- L3606 `The programme carries the seat's camera`
- L3609 `A contest id is deterministic and unique`
- L3610 `One contest, two links, two doors`
- L3611 `A producer key is bound to its contest`
- L3613 `A wrong producer key is refused`
- L3614 `The state machine only moves forward`
- L3615 `Seats cannot join a finished contest`
- L3616 `A producer can attach to a finished contest`
- L3617 `A producer is read-only`
- L3618 `A producer cannot open the consent sheet`
- L3620 `Attaching is logged with the contest id`
- L3621 `Producers are independent`
- L3622 `The programme log carries the contest`
- L3625 `The transport contract is four calls and an event`
- L3628 `A published track is subscribable`
- L3629 `Participants list what they publish`
- L3631 `Unpublishing removes the track`
- L3632 `A seat with no publisher reads reconstructed, never black`
- L3633 `A screen is live only with consent and a track`
- L3634 `Console evals ran`
- L3637 `A seat has three feeds`
- L3638 `A camera carries no sound`
- L3639 `A mic is absent until it is consented`
- L3640 `Muting leaves the feed present but silent`
- L3641 `The take takes the mic feed, not a second microphone`
- L3644 `Every back is an order with a fill`
- L3645 `A fill is priced by the venue, within reach of the quote`
- L3646 `Nothing unverified reaches the standings`
- L3648 `The book's fees are the fills' fees`
- L3650 `Net never exceeds gross`
- L3651 `Rank is on net`
- L3654 `Every reader carries a score per venue`
- L3655 `A call's reader confidence is its earned hit rate`
- L3657 `No two beats of one kind inside its gap`
- L3658 `The knobs persist`
- L3661 `The contest service answers the directory and the schedule`
- L3662 `Join is refused through the API when seats are closed`
- L3665 `The production persists`
- L3666 `Replaying the switch log reproduces the programme`
- L3668 `A screen without consent is never live`
- L3671 `Every call names an instrument in the registry`
- L3672 `Every instrument has its own tape`
- L3673 `A seat's equity is the sum of its per-instrument P&L`
- L3674 `Dollars are dollars across instruments`
- L3675 `Rank is return on risk, not raw dollars`
- L3679 `An instrument can be added without touching anything else`
- L3684 `The leaderboard loses a seat when the contest does`
- L3686 `The cut is written on the row`
- L3687 `Survivors rank above the eliminated`
- L3689 `One seat is left standing`
- L3690 `The bracket is cut from the seats that sat`
- L3695 `A schedule is rounds and the breaks between them`
- L3696 `Segments tile the runtime with no gap and no overlap`
- L3697 `Runtime is the sum of its parts`
- L3698 `Rounds are named by the field they hold`
- L3700 `Any field shape schedules itself`
- L3702 `A contest with no break has no break segment`
- L3704 `A break is a segment you can be inside`
- L3706 `The next touch point is always known`
- L3707 `The last segment has no next segment but has an end`
- L3709 `Every signal kind has a word`
- L3711 `A signal carries what raised it`
- L3713 `The pipeline does not stutter`
- L3715 `The latest signal is the state`
- L3717 `Heat rises with commitment`
- L3719 `A signal expires rather than lying`
- L3722 `The seats speak through the pipeline`
- L3723 `The strongest signals reach the read log`
- L3725 `Venue gate is in force`

#### Producer · __extraEvals #1 (L4307–4346) — store, air, rail, tape, sheet, sideways, buy-in, R46 — 17 add() calls
- L4309 `Every contest in the store is a record the fold can boot`
- L4311 `A malformed record is refused at the door`
- L4313 `A record describes one world, every time`
- L4315 `A contest’s phase is a fold of its record and the clock`
- L4316 `The directory is the store, not placeholders`
- L4317 `An attached contest boots its own world`
- L4319 `The local contest is a world like any other`
- L4321 `Hold and the air switch are one control`
- L4323 `Going on air never restarts a running contest`
- L4327 `One tap on an icon is one switch`
- L4328 `The icon row scrolls sideways under a finger`
- L4331 `The ticker is the tape of calls`
- L4333 `Contests open in a sheet, not in the stage`
- L4336 `Sideways, the frame fills its column`
- L4341 `Any buy-in, and the pot follows it`
- L4344 `A seat the floor takes is closed out there`
- L4345 `A seat the floor takes is closed out there`

#### Producer · __extraEvals #2 (L4347–4400) — console tiles, rail, hot zone, tally, rooms/pot — 34 add() calls
- L4349 `Every seat at the table has a tile`
- L4350 `A tile is lit only when its seat is on programme`
- L4352 `A card’s icon is lit exactly when it is on air`
- L4353 `The camera box shows whenever it is switched on`
- L4355 `The camera box leaves the frame when switched off`
- L4356 `The icon switches a card, and switches it back`
- L4358 `A tile’s mute silences that seat’s voice`
- L4359 `Every v2 control is on the console`
- L4360 `The settings are the producer’s real settings`
- L4361 `On a phone, the programme keeps its shape and the controls stay in reach`
- L4362 `The screen does not change height with the programme`
- L4364 `The hot zone is the broadcast frame`
- L4365 `The tally is never in the output`
- L4366 `The tally shows exactly when something is going out`
- L4367 `The output draws the band from the band`
- L4368 `Everything in the hot zone is in the output`
- L4369 `The band shows every cell at every size`
- L4370 `The whole tab is never sent`
- L4375 `Every payout table shares out the whole pool`
- L4376 `The pot is buy-ins, less the rake, and nothing else`
- L4377 `Rounding dust goes to first place, never to nobody`
- L4378 `The rake is capped`
- L4382 `A room cannot start until it has the players it needs`
- L4383 `The lobby is first in, first out`
- L4385 `A declined offer passes to the next in line`
- L4386 `In a paid room, sitting down is paying in`
- L4388 `Leaving before the start refunds the buy-in`
- L4389 `Cancelling a room refunds everyone`
- L4393 `Every cent in is a cent out`
- L4394 `Places are paid in the standings’ order`
- L4395 `A room settles once`
- L4397 `Nothing on the console repeats another control`
- L4398 `No rehearsal control on the live console`
- L4399 `The HUD shows the contest, not the room`

#### Producer · window.__evals wrapper (L4406–4420) — only in window.__evals(), NOT in the EVALS tab — 4 add() calls
- L4411 `No stylesheet or script shares an id with the page`
- L4416 `Going live puts the host on camera (R55)`
- L4417 `The camera never blames the host for a missing button`
- L4419 `The air control never covers the clock`
