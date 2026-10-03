# PERCH Arena — six ways the turn could work (with audience copy trading)

## Context (how it works today)
- PERCH Arena is a live, streamed trading contest. 2–16 players sit at a "table". A tape (market feed) runs; 7 AI agents read it and propose **calls** (e.g. "LONG ESZ6 5641.25, stop 3 pts, target 1.5R, hold 40 min").
- Each call lands as a sealed card on a scrolling tape. Players tear it open and have a **90-second window** to Back it (choose a $ size, hold to confirm), Pass, or (at a live table) Fade.
- Calls are **shared**: every call goes to every player; several can back the same call; the market settles it identically for all.
- Today's "turn" is **first look**: for each new call one seated player (rotating in fixed order) gets 20 seconds where only they can back it; others see "ADA HAS FIRST LOOK · 12S" with the Long/Short button dimmed; after 20s it's open to all. Passing is never blocked. Users find this confusing ("someone else has taken a turn").
- Other rules: max 3 open calls per player; $10,000 start, eliminated at $5,000; rounds of 30 tape-minutes; at each round end the field halves by that round's P&L; ranking by return on risk. A separate points pot per call rewards the best-calibrated confidence.
- **New requirement:** the audience watching the stream will be able to **copy trade** — follow what players do with their own money.

## Rubric (score each criterion 1–5; weights in brackets)
1. **Clarity** [25%] — could a first-time viewer or player explain "whose turn is it / what can I do now" in one sentence after 30 seconds of watching?
2. **Copy-trading fit** [20%] — is it obvious what the audience copies, can they do it in one tap, and do copiers get a fair price relative to the player?
3. **Fairness & integrity** [20%] — no click-speed race, no front-running (players or copiers), no information leak that lets someone game it, resistant to collusion.
4. **Broadcast drama** [15%] — does it create moments worth watching and talking about?
5. **Player skill expression** [10%] — do good traders separate from bad ones?
6. **Build cost from today's code** [10%] — 5 = small change to what exists, 1 = rebuild.

---

## Option A — The Dealer's Button (first look, made explicit)
- **The turn:** Every call is dealt to one player: the one holding the **button**, which moves one seat clockwise every call, like poker. The button-holder is shown full-screen on the broadcast ("ADA'S CALL · 15s").
- **Flow:** 15s: only the button-holder decides, on camera, with their size shown. Then the call opens to the table for 60s; anyone may also back or pass.
- **Audience copy:** One button on every viewer's screen: **"Ride with Ada"** — copies the button-holder's decision and proportional size the moment they lock. Viewers can also copy anyone who backs in the open phase.
- **Screen:** a big dealer chip beside the player on the button; a 15s ring countdown; then "OPEN TO THE TABLE".

## Option B — Sealed Reveal (no turns at all)
- **The turn:** There is no turn. Every player decides **secretly and simultaneously** within the window (back/pass/fade + size). Nobody can see anyone else's choice.
- **Flow:** When the window closes, all decisions are **revealed at once** on air, game-show style ("4 BACK · 2 FADE · 2 PASS"). All backs fill at the same **reveal print**.
- **Audience copy:** Before the reveal, each viewer picks **whom to follow on this call** ("I'm riding Ben"). At reveal, the viewer's copy fills at the same reveal print as Ben — nobody front-runs anyone, and the audience's picks are themselves a live stat ("62% of viewers rode Ben").
- **Screen:** a row of face-down cards per player during the window, flipping at the reveal.

## Option C — Snake Draft (calls are claimed, not shared)
- **The turn:** Calls are **owned**. Players take turns claiming calls in **snake-draft order** (1-2-3-4-4-3-2-1). On your turn you claim the call in front of you or pass it down the line.
- **Flow:** A claimed call is yours alone; nobody else can back it. Each player can hold up to 3.
- **Audience copy:** Viewers copy **the owner** of a call — every call has exactly one person behind it, so "Copy Chen's call" is unambiguous.
- **Screen:** a draft board: whose pick it is, what's been claimed by whom.

## Option D — The Hot Seat (time-sliced turns)
- **The turn:** One player at a time is **in the hot seat** for a 5-tape-minute shift. Only the hot-seat player can trade; every call during their shift is theirs to take or pass. Then the seat passes to the next player. Everyone else watches and the table scores the hot seat.
- **Flow:** Like a relay or darts: clear on-air focus, one decision-maker at a time.
- **Audience copy:** Viewers switch on **"Copy the hot seat"** — they mirror whoever is in the seat, automatically, shift after shift.
- **Screen:** the hot-seat player full-frame with a shift clock; the rest of the table as small tiles.

## Option E — Three Tickets (a budget, not a turn)
- **The turn:** No turns and no first look. Every call is open to everyone for the whole window. Instead each player gets **3 tickets per round** — each back costs a ticket. Scarcity replaces the queue: the skill is choosing which calls to spend tickets on.
- **Flow:** Tickets shown under each player's face (●●○). Passing is free. Tickets refill at each round.
- **Audience copy:** Viewers **mirror a player's whole book** — one tap "Follow Dara" and every ticket Dara spends is copied for them, sized by a cap the viewer sets, with a short delay.
- **Screen:** ticket lights under each face; a "spent a ticket" flash when someone commits.

## Option F — The Crowd Seat (the audience plays)
- **The turn:** No player turns. Players decide simultaneously. The **audience is one extra seat at the table**: during each call's window, viewers vote Back / Pass; the Crowd Seat trades the majority, sized by participation.
- **Flow:** Players compete against each other *and* against the crowd; the Crowd Seat has a place on the leaderboard.
- **Audience copy:** Each viewer's money follows either **the Crowd Seat** (default) or a player they choose. "Beat the crowd" becomes the players' storyline.
- **Screen:** a live vote bar during each window; the Crowd Seat tile with its own P&L.
