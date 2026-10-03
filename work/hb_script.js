
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

/* ---------------- tabs ---------------- */
const tabs=[...document.querySelectorAll('[role="tab"]')];
function show(id,push){
  tabs.forEach(t=>{const on=t.getAttribute('aria-controls')===id;t.setAttribute('aria-selected',on);t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on;});
  if(push){try{history.replaceState(null,'','#'+id)}catch(e){} try{localStorage.setItem('ed-tab',id)}catch(e){}}
  window.scrollTo({top:0});
}
tabs.forEach((t,i)=>{
  t.addEventListener('click',()=>show(t.getAttribute('aria-controls'),true));
  t.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const n=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];n.focus();n.click();}});
});
let start=(location.hash||'').slice(1);
if(!document.getElementById(start)){try{start=localStorage.getItem('ed-tab')||'overview'}catch(e){start='overview'}}
if(!document.getElementById(start))start='overview';
show(start,false);

/* ---------------- glossary ---------------- */
const G=[
['Bout','Show','A live contest between seated traders; the on-screen word for “contest”.'],
['The Bell','Show','The start of a round; the first bell starts the show.'],
['Corner','Show','A contestant’s seat in the bout, labelled like C-04.'],
['Ringside','Show','The spectator room and its verified chat.'],
['Slip','Show','A pass on a trade card.'],
['Combo','Show','A win streak.'],
['Tapped out','Show','Eliminated from the bout, including by breaching the drawdown cap.'],
['Belt holder','Show','The champion of a bout; enters the Hall of champions.'],
['Qualifier','Show','Free online contest that produces verified records and seeds.'],
['Seed','Show','A contestant’s ranking going into a bout, from qualifiers.'],
['Round','Show','A timed stage: quarter-final, semi-final, final.'],
['Run of show','Show','The ordered timeline: pre-show, rounds, breaks, final, results.'],
['Venues (format)','Show','The third format: a partner venue’s own trading app fills the stage and EarnDuel’s overlays frame it; built on the Venue Canvas standard.'],
['Creator subscription','Business','What a creator pays for the produced show, clips and sponsor desk: Starter $29, Pro $99, Studio $299 a month (proposed).'],
['Outcome as a service','Business','Selling the result (a produced, clipped, sponsored show) rather than the tools to make it; priced at a tenth of the market or less.'],
['Seat check','Show','The onboarding every player passes before a seat counts: sign in, photo, camera, microphone, rules, account. The same in every format.'],
['EarnDuel ID','Identity','One identity per person holding the photo, checks, record, KYC tier and payout wallet; signed in through Privy.'],
['Linked account','Identity','A venue wallet or exchange account proved by signature or OAuth and attached to an EarnDuel ID; never the ID itself.'],
['KYC tier','Identity','0 watch, 1 seat (seat check + sanctions screen), 2 payout (ID document and liveness), 3 tax (US W-9 at $2,000).'],
['Pre-flight','Show','The checklist that must pass before a show can go live; step 4 of Go live.'],
['Go live steps','Show','Show setup in four steps: Show, Partners, Sponsorship, Pre-flight; every step stays clickable, only Hold to go live is gated.'],
['Instant start','Show','The show goes live as soon as pre-flight passes and the producer holds; a two-minute pre-show, then the first bell.'],
['Scheduled start','Show','The show has a date, doors time and first bell; passes and offers carry the date.'],
['Sponsorship mode','Partners','Off (no sponsors, steps 2–3 skipped), Free (partners at $0, no funding gate) or Paid (priced offers, funding gate).'],
['Free placement','Partners','A sponsorship offer at $0: the partner accepts and uploads assets, nothing is charged.'],
['Step rail','Show','The Go live header that shows the four steps, which one you are on, and what is left in each.'],
['Funding milestone','Show','Paid sponsorship against the minimum to run and the full IRL goal; blocks Go live until met.'],
['Trade card','Trading','A sealed trade dealt to a contestant: pair, side, entry, take, stop, hold, expiry.'],
['Tear','Trading','Revealing a sealed card; animated as a foil rip.'],
['Consent sheet','Trading','The hold-to-confirm step that sizes and confirms a trade.'],
['Risk','Trading','Dollars lost if the stop is hit; the unit every trade and copy is sized in.'],
['R (reward:risk)','Trading','Distance to take divided by distance to stop, for example 1.5R.'],
['Venue','Trading','Where a trade executes: Jupiter (spot), Phoenix (perps), Che (futures).'],
['Drawdown cap','Trading','Maximum drawdown (15%) that taps a trader out of the bout.'],
['EarnDuel Score','Proof','Risk-adjusted rank from 0 to 100: return divided by max drawdown, scaled.'],
['Proof strip','Proof','Return, max drawdown, record, risk and gap, always shown together.'],
['Verified','Proof','A record produced under EarnDuel rules with real money; shown as a tick.'],
['Gap','Proof','Trader return minus median copier return; target under 1 point a month.'],
['Follow','Copy','Free subscription to a trader’s signals; no money moves.'],
['Copy','Copy','A real trade that mirrors a trader, sized in dollars, from $10.'],
['Pooled order','Copy','The trader’s and copiers’ money executed as one parent order at one price.'],
['Same order, same price','Copy','The copy promise: copiers never fill after the trader.'],
['Capacity','Copy','Cap on copied notional per card, 1–2% of the market’s liquidity.'],
['Basket','Copy','Copying 3–5 traders by score, with a 40% cap per trader.'],
['Loss cap','Copy','Maximum loss per round for auto-copy; required.'],
['Auto-copy','Copy','Copy every card a trader takes until the bell.'],
['New trades only','Copy','Late joiners copy the next card, not open positions.'],
['Copy wave','Copy','100+ copies of one trade within 60 seconds; aired as a toast.'],
['Signal','Social','An alert with the dollar size and a copy action inside.'],
['Research card','Social','Where the room is positioned on the current card, from verified positions.'],
['Share card','Social','Image of a closed copy with the result and a scan-to-copy code.'],
['Leader desk','Social','A contestant’s view of copiers, pending payout, gap and capacity.'],
['Leader payout','Social','10% of copiers’ realized profit, paid after 30 days, reversed if copiers lose it.'],
['Ladder','Social','Cadet → Contender → Champion; leader status tiers.'],
['Copier league','Social','Seasonal league of copiers ranked by risk-adjusted copy returns.'],
['Squad','Social','A team of copiers competing in the league together.'],
['Hall of champions','Social','Past belt holders, permanently copyable.'],
['Layers L0–L5','Broadcast','Program feed, frame and bug, persistent HUD, contextual, full-screen moments, alerts.'],
['Scorebug','Broadcast','Persistent L2 graphic with clock and top traders.'],
['Lower third','Broadcast','L3 caption graphic: trader, trade alert, host, caller, proof, copy call to action.'],
['Alert','Broadcast','L5 event graphic: lead change, big fill, stop hit, combo, tapped out, time.'],
['Stinger','Broadcast','Transition that covers a cut; ours is “the lock”.'],
['PGM / PVW','Broadcast','Program (on air) and preview (next up).'],
['Tally','Broadcast','Red border for on air, green for preview.'],
['Sources bar','Broadcast','Camera switcher showing every contestant by score.'],
['Take / Auto','Broadcast','Cut to air, or transition to air with the motion preset.'],
['Cryptex picker','Broadcast','Wheel picker per layer with Graphic, Size and Position drums.'],
['Motion preset','Motion','Slide, Rise, Punch, Lock, Tear, Cut.'],
['Show style','Motion','Motion speed mode: Snappy (×0.75), Standard, Cinematic (×1.4).'],
['Motion budget','Motion','At most one hero and two supporting moves on screen at once.'],
['Motion spec','Motion','JSON describing a graphic’s animation using token names.'],
['Replay buffer','Clips','Rolling 120 seconds of every source.'],
['Moment score','Clips','Rank of an auto-detected moment’s clip-worthiness.'],
['Reframe','Clips','Re-laying a clip for 16:9, 9:16, 1:1, 4:5 and watch.'],
['Complication','Watch','A watch-face widget: circular, corner, rectangular, inline.'],
['Partner library','Partners','Reusable partner records and approved assets.'],
['Presented by','Partners','Headline sponsor tab under the scorebug.'],
['Partner strip','Partners','Bottom rail of partner markets with a presented-by slot.'],
['Sponsorship offer','Partners','A priced package sent to a partner to accept and pay.'],
['Seat sponsor','Partners','Package that funds one IRL seat’s travel and stay.'],
['Boarding pass','IRL','Invite ticket in three tiers (Qualifier, Finalist, Champion), digital and print.'],
['Credential','IRL','Lanyard badge by role: Player, Crew, Press, Guest.'],
['Curl Clasp · Mono ink','Brand','The primary mark: black E fist wrapping a lime-tinted opponent hand in a lime badge.'],
['Volt · Signal · Ink · Paper','Brand','Core colours: lime accent, teal live state, near-black canvas, off-white text.'],
['Thumbnail archetype','Thumbnails','One of eight poster layouts picked by the event kind: Number, Wipeout, Takeover, Versus, Card, Crowd, Belt, Recap.'],
['Hero frame','Thumbnails','The sharpest, highest-emotion camera frame of the trader within ±3 s of the moment.'],
['Brand anchor','Thumbnails','The mark, top-left at a fixed size on every thumbnail so the channel is recognisable in a feed.'],
['120 px test','Thumbnails','Automatic check that headline, number and face still read when the thumbnail is shrunk to 120 px wide.'],
['Test & Compare','Thumbnails','YouTube’s built-in A/B test; picks among up to three thumbnails by watch time per impression.'],
['Cover frame','Thumbnails','The 9:16 thumbnail used as the Shorts, TikTok or Reels cover, also burned in as the clip’s first frame.']
];
const gAreas=['All',...new Set(G.map(g=>g[1]))];let gArea='All';
$('#g-filter').innerHTML=gAreas.map(a=>`<button type="button" aria-pressed="${a==='All'}" data-a="${a}">${a}</button>`).join('');
function renderG(){const q=$('#g-search').value.trim().toLowerCase();const rows=G.filter(g=>(gArea==='All'||g[1]===gArea)&&(!q||(g[0]+' '+g[2]).toLowerCase().includes(q)));
  $('#g-body').innerHTML=rows.map(g=>`<tr><td class="term">${esc(g[0])}</td><td><span class="tag">${g[1]}</span></td><td>${esc(g[2])}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">No terms match. Try a shorter word.</td></tr>';
  $('#g-count').textContent=rows.length+' of '+G.length;}
$('#g-search').addEventListener('input',renderG);
$('#g-filter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;gArea=b.dataset.a;[...$('#g-filter').children].forEach(x=>x.setAttribute('aria-pressed',x===b));renderG();});
renderG();

/* ---------------- flows ---------------- */
const F=[
['Contest lifecycle',['Draft','Funding','Seating','Pre-flight','Live','Settled'],[
 'Producer creates the contest in Go live: format, field, round, break, markets, colour, show style.',
 'Sponsorship offers go out; paid money must reach the minimum to run.',
 'Boarding passes go to qualifiers; seats fill as passes are claimed.',
 'Pre-flight checks funding, cameras, mics, markets, partners and the clip buffer.',
 'Hold to go live starts the pre-show; the run of show plays: intro, rounds, breaks, final, results.',
 'Settlement pays prizes, schedules leader payouts and sends partner placement reports.']],
['Trade card',['Sealed','Tearing','Exposed','Filled · Passed · Expired'],[
 'A card is dealt to a contestant with an expiry countdown.',
 'The contestant tears it open (drag or tap) to expose pair, side, levels and voice note.',
 'They pass (Slip) or take the side with a risk set on the slider.',
 'The consent sheet shows worst and best case; a hold confirms the trade.',
 'The pooled order fills; the card stamps Filled, Passed or Expired.']],
['Copy a trade',['Idle','Following','Setup','Copying','Paused','Ended'],[
 'Viewer follows a trader to receive signals; no money moves.',
 'Copy opens the sheet: this trade, auto-copy the round, or a basket.',
 'Risk is set in dollars from $10; auto-copy requires a round loss cap.',
 'A hold joins the trader’s pooled order; everyone fills at one price.',
 'Exits mirror the trader; capacity caps copied size per card.',
 'Auto-stops when the trader is tapped out, the bell rings or the loss cap is hit; a receipt lists every fill.']],
['Scoring and ranking',['Live','Final'],[
 'Every fill updates return, max drawdown and record.',
 'EarnDuel Score = return ÷ max drawdown, scaled 0–100.',
 'Standings, scorebug, leaderboard and sources bar sort by score.',
 'Breaching the 15% drawdown cap taps a trader out.',
 'Prizes go to the top 40% by score.']],
['Broadcast control',['Off','Preview','On air','Auto'],[
 'The program feed (L0) sits under five overlay layers.',
 'The sources bar picks cameras by score; Take cuts, Auto transitions.',
 'Each layer icon in the bottom nav opens a cryptex picker: Graphic, Size, Position.',
 'L2 and L3 toggle directly; L4 arms to preview first; L5 runs from the automatic queue.',
 'Traffic rules: one L5 at a time, L4 hides L3, lower thirds replace rather than stack.']],
['Motion',['Layer default','Show style','Override','Preview','Fire'],[
 'Every graphic inherits its layer preset (L2 Rise, L3 Slide, L4 Lock, L5 Punch, cards Tear).',
 'The producer sets the show style once; one variable mode re-times every duration.',
 'Any graphic can override In, Out and Speed.',
 'Preview on PVW, then take to program; Out plays at the hold time or on cue.',
 'Reduced motion replaces every preset with a 120 ms fade.']],
['Clip factory',['Buffer','Detect','Assemble','Reframe','Review','Publish','Measure'],[
 'Every source records into a rolling 120-second buffer.',
 'Game events, the Clip hotkey or a chat spike create a scored moment.',
 'Auto in/out at −8 s to +6 s, with captions and an end card.',
 'Reframed into 16:9, 9:16, 1:1, 4:5 and watch; graphics re-stack, never crop.',
 'The clipper approves; integrity checks for copier data and disclaimers.',
 'Publishes to social and the in-app feed within 60 seconds, with a copy link.',
 'Views, shares and copies per clip feed the moment score.']],
['Partners and sponsorship',['Draft','Sent','Viewed','Accepted','Paid'],[
 'Partners live in a library; assets are uploaded once and reused on every show.',
 'Asset checks: contrast, 24 px legibility, title-safe, transparent background.',
 'Partners can upload through a private link; the producer approves before air.',
 'Offers are priced packages; prices are editable until accepted, then lock.',
 'Editing a sent offer sends a revised nudge; accepted offers are paid by card, bank or USDC.',
 'Paid totals update the funding milestone in Go live.']],
['Go live steps',['1 Show','2 Partners','3 Sponsorship','4 Pre-flight','Live'],[
 'Go live opens on step 1: field, seating, format, run of show, markets, rules, preview.',
 'Step 1 also sets Start (Instant or Scheduled) and Sponsorship (Off, Free or Paid).',
 'Off skips steps 2 and 3; Free keeps them but offers are $0 and there is no funding gate; Paid adds the funding gate.',
 'Instant with Paid sponsorship is allowed only once the minimum is paid; otherwise schedule it or switch to Free or Off.',
 'Step 2 assigns partners from the library and checks their assets for air.',
 'Step 3 prices and sends sponsorship offers; paid money fills the funding bar.',
 'Step 4 runs pre-flight; anything not ready points back to its step.',
 'The rail shows done, waiting or blocked per step; every step stays clickable because offers take days.',
 'Only Hold to go live is gated: paid funding at the minimum and every pre-flight item ready or waived.']],
['Player onboarding',['Invited','Signed in','Photo','Camera','Mic','Rules','Account','Ready','Checked in','Cleared'],[
 'The boarding pass link carries the contest, seat, tier and, for Venues, the venue.',
 'The player signs in once with an EarnDuel ID (Privy: email, Google, Apple, X or a wallet); an embedded Solana and EVM wallet comes with it.',
 'In Venues, “Continue with the venue” signs a message with the venue wallet and links that account to the EarnDuel ID; it never replaces it.',
 'Photo: one face, 256 px or more; camera: real frames and enough light; microphone: a voice heard.',
 'Rules: free entry, ranked by score, recording and clip release, camera and mic on.',
 'Account: an EarnDuel contest account in Reveal and Open Floor, the linked venue account in Venues. The only step that changes.',
 'Ready: the seat counts as taken and Go live shows it green; the host’s own check blocks going live.',
 'Before any payout: a full identity check and a sanctions screen of the payout wallet.']],
['Invites and IRL',['Issued','Opened','Claimed','Checked in'],[
 'A boarding pass is issued per seat with a serial and QR.',
 'It is delivered by email, wallet pass and share cards.',
 'The trader claims the seat before the deadline or it goes to the next seed.',
 'On the day, the QR checks them in; credentials and placards are printed from the same data.']],
['Leader economics',['Pending','Payable','Paid','Reversed'],[
 'A leader earns 10% of copiers’ realized profit.',
 'Payouts hold for 30 days and reverse if copiers give the profit back.',
 'The ladder (Cadet, Contender, Champion) raises capacity and visibility.',
 'Champions stay copyable in the Hall of champions.']],
['Thumbnail automation',['Moment','Archetype','Hero frame','Fill','Render','Check','Ship'],[
 'A moment is approved in the Clip desk.',
 'The event kind picks one of eight archetypes.',
 'The best face frame within ±3 s is picked from the camera buffer.',
 'Name, number, pair, stage and rank fill the text slots from event data.',
 'Four formats × three variants are rendered from the Figma templates.',
 '120 px OCR, contrast ≥ 4.5:1, safe zones and data match must pass.',
 'Uploaded with the clip; Test & Compare picks the winner; weights update weekly.']]
];
$('#flows').innerHTML=F.map(f=>`<div class="panel"><h3>${f[0]}</h3><div class="states">${f[1].map((s,i)=>`${i?'<span class="arrow">→</span>':''}<span class="state">${s}</span>`).join('')}</div><ol class="lines">${f[2].map(s=>`<li><span>${esc(s)}</span></li>`).join('')}</ol></div>`).join('');

/* ---------------- inventory ---------------- */
const C='cur',S='sup',D='dep';
const I=[
['Identity','Mark masters board','2:2',C,'Hosts the mark components; the primary mark also sits in the 01-B masters board.'],
['Identity','Primary mark · Curl Clasp · Mono ink','95:1672',C,'The EarnDuel mark: black E fist wraps a lime-tinted opponent hand in a lime badge with ink seam and keyline.'],
['Identity','Archive · Curl Clasp (no keyline)','108:1932',S,'Earlier lime/white full-colour version of the mark.'],
['Identity','Handshake seal · fill','10:997',C,'Arm-wrestle grip on a ring; the sealed badge, champion emblem and belt plate.'],
['Identity','Handshake masters board','8:900',C,'Hosts the six handshake components.'],
['Identity','Handshake 1 Grip / 2 E-Grip / 3 Seal · line + fill','10:900 · 10:920 · 10:939 · 10:958 · 10:978',S,'Explorations of the grip in line and fill.'],
['Identity','Early marks 01 Guard · 02 Clash · 03 Bracket · 04 Tape · 05 Knockout','2:3 · 2:15 · 2:30 · 2:34 · 2:44',S,'First-round logo directions.'],
['Identity','Fist 02 Side · 03 Duel E·D · 04 Clasp · 05 Jab','6:382 · 6:392 · 6:409 · 6:432',S,'Fist-E explorations; Clasp was primary before Curl Clasp.'],
['Identity','Fist 06 Soft Clasp · 07 Interlock · 08 Wrap · 09 Wrap disc · 10 Ribbon','92:1117 · 92:1137 · 92:1159 · 92:1174 · 92:1191',S,'E + D derivatives.'],
['Identity','Fist 12 Curl E·D','95:1682',S,'Curl Clasp with a D counter; scored 90.'],
['Identity','01-B masters board','92:1116',C,'Hosts the derivatives and the primary mark component.'],
['Identity','Board 04 · Design System','3:34',C,'Header, lockups and app icon, colour, type ramp, in-context parts, fight-night lexicon.'],
['Identity','Board 00 · Contest handshake','11:900',S,'Three handshake concepts in two treatments.'],
['Identity','Board 01 · Fists that form an E','7:382',S,'Five fist marks A–E.'],
['Identity','Board 02 · Other directions','4:142',S,'Guard, Clash, Bracket, Tape, Knockout compared.'],
['Identity','Board 03 · Heuristic, scorecard and research','4:512',C,'The seven weighted criteria every mark is scored on.'],
['Identity','Board 01-B · Locked hands as E + D','93:1116',S,'Derivatives with scores.'],
['Identity','Board 01-C · Final reassessment','96:1698',C,'All nine candidates re-scored; Curl Clasp wins at 96.'],
['Identity','Board 01-D · Logo contrast system','109:2000',C,'Before/after on six backgrounds, usage variants and rules.'],
['App components','Component library board','12:1231',C,'The main library canvas.'],
['App components','Icons (28)','12:1236–12:1310',C,'20 px, 1.6 stroke: user, tape, chart, eye, ledger, layers, board, video, mic, screen, record, auto, settings, partners, regime, shape, lowerThird, ticker, pause, play, chevronDown, expand, close, arrows, voice, trophy.'],
['App components','Badge','12:1335',C,'Status chips: Done, Live, Lead, Host, Out, Voice, Rare, You.'],
['App components','P&L pill','12:1346',C,'Profit, Loss, Neutral.'],
['App components','Button','12:1374',C,'Long, Short, Pass, Primary, Reveal, Ghost, Live.'],
['App components','Stat cell','14:1137',C,'HUD number: Default, Profit, Loss, Signal.'],
['App components','Avatar','14:1154',C,'Sm, Md, Lg × You, Other.'],
['App components','Toolbar item','14:1183',C,'Nav item: Default, Active, Accent, On; icon, label, dot.'],
['App components','Ticker item','14:1203',C,'Tape event: Passed, Longed, Shorted.'],
['App components','Timeline segment','14:1218',C,'Pre, Round, Break, Final, Result.'],
['App components','Seat tile','14:1280',C,'Default, You, Lead, Out, Host, Voice.'],
['App components','Trade card','15:1806',C,'Sealed, Tearing, Exposed Short/Long, Filled, Passed, Expired.'],
['App components','Risk slider','19:1542',C,'Signal and Amber tones.'],
['App components','Voice note','19:1543',C,'Play, waveform, timestamp, TX.'],
['App components','Trade ticket','19:2056',C,'Short and Long expanded tickets.'],
['App components','Consent sheet','19:2329',C,'Default and Holding; worst/best case, hold to fill.'],
['App components','LED digit / LED colon / LED timer','21:2444 · 21:2445 · 21:2448',C,'Seven-segment clock parts.'],
['App components','Venue mark / Venue tag','29:2476 · 29:2495',C,'Jupiter, Phoenix, Che, Generic; drop real logos into the logo layer.'],
['App components','Widget · HUD bar','17:1183',C,'Balance, open, P&L, fills, at risk, return.'],
['App components','Widget · Session header','17:1210',C,'Title, LIVE, field, LED clock, Go live.'],
['App components','Widget · Ticker tape','17:1356',C,'Row of ticker items.'],
['App components','Widget · Show timeline','17:1408',C,'Stage track with playhead.'],
['App components','Widget · Toolbar dock','18:1284',C,'Producer dock; Regime and Shape removed.'],
['App components','Widget · Camera box / Position banner','18:1408 · 18:1413',C,'Self-view and open-position line.'],
['App components','Widget · Bracket match','18:1540',C,'Two-player matchup with result.'],
['App components','Widget · Lower third (app)','18:1558',C,'In-app lower third with break timer.'],
['App components','Leaderboard row','18:1467',S,'Leader, Podium, You, Field rows; replaced by Standings row V2.'],
['App components','Widget · Room panel / Room stats / Leaderboard','17:1268 · 17:1241 · 18:1468',D,'Replaced by room standings.'],
['App components','Standings row / Widget · Room standings','58:2729 · 58:2730',S,'V1 accordion; superseded by Standings row V2.'],
['App components','Example · Live room','19:2330',S,'Early live room assembled from components.'],
['App components','C0 · Copy trading pipeline','60:2935',S,'V1 copy rules; V2 pooled orders supersede its fill order.'],
['App components','C1 · Copy trading widget board','61:2935',S,'Hosts the V1 copy sheet, chip and toast.'],
['App components','Copy sheet (V1)','61:3214',S,'Five-state V1 copy flow; superseded by Copy sheet V2.'],
['App components','Copy status chip','61:3240',C,'Copying, Paused, Following.'],
['App components','Copy wave toast','61:3241',C,'“312 viewers copied Chen’s short”, with Copy.'],
['Broadcast','B0 · Broadcast pipeline','22:1130',C,'Layer stack L0–L5, traffic rules, run of show, safe areas.'],
['Broadcast','B1 · On-air components board','23:1116',C,'Hosts scorebug, lower third, alert, bug.'],
['Broadcast','Scorebug','23:1120',C,'L2 clock and top two traders.'],
['Broadcast','Lower third','23:1323',C,'L3: Trader, Trade alert, Host, Caller, Stat, Market.'],
['Broadcast','Alert','23:1393',C,'L5: Lead change, Big fill, Stop hit, Combo, Tapped out, Card torn, Time.'],
['Broadcast','Brand bug','23:1484',C,'L1: Live, Replay, Break.'],
['Broadcast','B2 · Round moments board','25:1307',C,'Countdown, round title, battle cards, versus.'],
['Broadcast','Countdown','25:1377',C,'3, 2, 1, Trade with draining ring.'],
['Broadcast','Round title','25:1438',C,'Quarter-final, Semi-final, Final.'],
['Broadcast','Battle card','25:1532',C,'Ready, Live, Winner, Eliminated.'],
['Broadcast','Versus 1v1 / 3-way / Lineup 4','25:1537 · 25:1614 · 25:1738',C,'L4 walk-out overlays.'],
['Broadcast','B3 · Infographics board','26:1620',C,'Hosts the seven infographics.'],
['Broadcast','Race bar · H2H · P&L race · Stat donut · Session recap · Trade of the round · Poll','26:1624 · 26:1643 · 26:1693 · 26:1728 · 26:1733 · 26:1756 · 26:1787',C,'Explainer graphics.'],
['Broadcast','B4 · Results board','27:1627',C,'Hosts results graphics.'],
['Broadcast','Bracket · Round results · Champion · Podium · Up next','27:1631 · 27:1768 · 27:1832 · 27:1936 · 27:1962',C,'Results and progression.'],
['Broadcast','Program feed placeholders','28:1728 · 28:1907',C,'Camera and Chart feed stand-ins.'],
['Broadcast','B5 · Styled scenes','28:1908',C,'Nine full-frame scenes from components.'],
['Broadcast','B6 · Tickers and strips board','30:3588',C,'Hosts the bottom-rail strips.'],
['Broadcast','Strip/Activity · Strip/Stack','30:3591 · 30:3723',C,'Live tape and the standard bottom rail.'],
['Broadcast','Strip/Partners','30:3696',C,'Named partner slots and open logo slots.'],
['Broadcast','Strip/Markets','30:3636',S,'Replaced by Strip/Partner markets.'],
['Broadcast','Strip/Partner markets','62:16620',C,'Partner-attributed prices with a presented-by slot.'],
['Broadcast','Sponsor tab (under scorebug)','62:16660',C,'Presented-by tab.'],
['Broadcast','B7 · Motion storyboards','31:3881',C,'Countdown, stinger, versus, lower third, alert keyframes.'],
['Screens','Trader V2 + parts','35:1117 · 35:2303',S,'Base for Trader V2.1.'],
['Screens','Producer V3 + parts','36:2257 · 36:3676',S,'Base for Producer V4.'],
['Screens','M0 · Mobile reassembly pipeline','40:3676',C,'Priority tiers, devices, 16 transform rules.'],
['Screens','Trader portrait / landscape (V1)','41:3678 · 41:4046',S,'Base for Trader V2.1 mobile.'],
['Screens','Producer portrait / landscape (V1)','43:4474 · 43:5293',S,'Base for Producer V4 mobile.'],
['Invites & IRL','I1 · Boarding pass board','45:1117',C,'Pass tiers and parts.'],
['Invites & IRL','Boarding pass','45:2754',C,'Qualifier, Finalist, Champion at 5.5 × 2 in.'],
['Invites & IRL','Ticket/QR code · Ticket/Barcode','45:1123 · 45:1360',C,'Placeholders; generate per seat.'],
['Invites & IRL','I2 · Digital invite kit board','46:2203',C,'Wallet, email, social.'],
['Invites & IRL','Wallet pass · Email · Social post 4:5 · Social story 9:16','46:2209 · 46:2492 · 46:2990 · 46:3446',C,'Digital invite kit.'],
['Invites & IRL','I3 · IRL print board','47:3398',C,'Print kit and specs.'],
['Invites & IRL','Credential (3 × 4 in)','47:4514',C,'Player, Crew, Press, Guest.'],
['Invites & IRL','Seat placard · Print spec','47:4516 · 47:4569',C,'Table tent face; dieline, bleed, safe zone.'],
['Event & merch','E1 · Venue and stage board','55:1117',C,'Stage and venue print.'],
['Event & merch','Backdrop/Stage LED · Step and repeat · Roll-up','55:1126 · 55:1271 · 55:1776',C,'Stage wall, press wall, banner.'],
['Event & merch','Wayfinding sign · Stage/Desk front','55:2198 · 55:2203',C,'Four sign variants; per-seat desk panel.'],
['Event & merch','E2 · Interviews board','56:1992',C,'Exit and winner interviews.'],
['Event & merch','Interview lower third · Run recap card','56:2026 · 56:2028',C,'Tapped out, Advances, Champion; their run.'],
['Event & merch','Social/Tapped out · Mic flag','56:2048 · 56:2103',C,'GG card; four-face mic cube.'],
['Event & merch','E3 · Merch board','57:2664',C,'All merch with production notes.'],
['Event & merch','Polo · Cap · Tee','57:2802 · 57:2912 · 57:2969',C,'Role colourways; three caps; three tee drops.'],
['Event & merch','Sticker sheet · Belt centre plate · Wristband','57:2975 · 57:3116 · 57:3305',C,'A5 kiss-cut; champion belt; access bands.'],
['Event & merch','E4 · Promo board','59:3095',C,'Run-up and results promo.'],
['Event & merch','Poster · Countdown post · Stream thumbnail · Results post','59:3101 · 59:3383 · 59:3435 · 59:3508',C,'A2 poster and social promo.'],
['Social V2','S0 · Playbook gap analysis','65:1117',C,'Five layers, scorecard, gaps, removals, pipeline, targets.'],
['Social V2','S1 · Proof and copy components board','66:1116',C,'Hosts proof and copy V2.'],
['Social V2','Verified tick · EarnDuel Score','66:1121 · 66:1133',C,'Proof primitives.'],
['Social V2','Proof strip · Copy capacity meter','66:1135 · 66:1151',C,'Return, DD, record, risk, gap; capacity used.'],
['Social V2','Standings row V2','66:1256',C,'Collapsed and expanded; ranked by score.'],
['Social V2','Copy sheet V2','66:1430',C,'This trade or Basket; same order, same price.'],
['Social V2','S2 · Content, signal, status board','67:1251',C,'Hosts social components.'],
['Social V2','Signal','67:1313',C,'Trade, Closed, Drawdown, Card.'],
['Social V2','Share card · Research card','67:1314 · 67:1618',C,'Closed-copy card; where the room is on this card.'],
['Social V2','Leader desk · Copy portfolio + league · Room chat','67:1673 · 67:1711 · 67:1778',C,'Creator economics, copier view, verified chat.'],
['Social V2','S3 · Producer on-air + control board','72:4458',C,'Producer V2 components.'],
['Social V2','Leaderboard V2 (on-air)','72:4483',C,'Ranked by score, drawdown shown.'],
['Social V2','Lower third V2 · Proof / Copy CTA','72:4595 · 72:4627',C,'Proof on air; copy at his price with QR.'],
['Social V2','Overlay V2 · Research card / Copier league','72:4872 · 72:4927',C,'On-air overlays.'],
['Social V2','Producer · Social pulse / Integrity monitor / Sponsor inventory','72:4965 · 72:5001 · 72:5037',C,'Producer panels.'],
['Social V2','Producer · Cryptex picker · L3','122:16064',C,'Graphic, Size, Position drums, preview, Take, Take out.'],
['Social V2','Producer · Funding milestone','139:18220',C,'Paid, accepted, out vs minimum and IRL goal.'],
['Social V2','Producer · Go live sheet (V1)','131:17056',S,'First adaptation of the reference; superseded.'],
['Social V2','Spectator V2 (desktop)','68:1592',S,'Superseded by V2.1.'],
['Social V2','Spectator V2.1 + other rail tabs','115:14070 · 115:14417',C,'Everything above the fold; Room, Signals, Chat, My copies.'],
['Social V2','Spectator Copy · League · Rooms · Hall of champions','106:12112 · 106:12499 · 107:12454 · 107:13269',C,'Top-nav destinations.'],
['Social V2','Spectator mobile portrait / landscape','82:6587 · 82:7123',C,'Mobile spectator.'],
['Social V2','Feed · Copy · Share (mobile)','69:3550 · 69:4078 · 69:4223',C,'One-handed social flows.'],
['Social V2','Trader V2.1 (desktop, portrait, landscape)','68:2703 · 83:7668 · 83:7955',C,'With leader desk.'],
['Social V2','Producer V4 · V4.1','72:5066 · 104:10798',S,'Social producer; V4.1 adds the sources bar.'],
['Social V2','Producer V4.2','118:16143',C,'Overlays in the bottom nav with cryptex picker; On air now.'],
['Social V2','Producer V4 mobile portrait / landscape','83:8238 · 83:9476',C,'Mobile producer.'],
['Social V2','Go live V3 · 1 Show','191:2566',C,'Step 1: field, seating, format drums, run of show, markets, house rules, preview and show style.'],
['Social V2','Go live V3 · 2 Partners','191:43729',C,'Step 2: partners on this show beside the partner asset panel (uploads, placements, checks, upload link, approve for air).'],
['Social V2','Go live V3 · 3 Sponsorship','191:44356',C,'Step 3: funding, costs, offers pipeline with editable prices, beside the partner’s offer view.'],
['Social V2','Go live V3 · 4 Pre-flight','191:45238',C,'Step 4: final preview, pre-flight checklist, funding and Hold to go live.'],
['Social V2','Producer/Go live · Start & sponsorship','195:5406',C,'Step 1 control: Start (Instant, Scheduled) × Sponsorship (Off, Free, Paid); six variants with the rule notes.'],
['Social V2','Go live V3 · Quick game (Instant, sponsorship off)','195:5439',C,'Step 4 on the fast path: steps 2–3 marked Off, no funding gate, Hold to go live ready.'],
['Social V2','Go live V3 · Free sponsorship · 3 Sponsorship','195:45112',C,'Step 3 with $0 offers that only need accepting, no funding bar, partner view says Free placement.'],
['Social V2','Producer/Go live step · Go live step rail','189:19921 · 189:42845',C,'Step item (Current, Done, Todo) and the header rail (Step=1–4) that replaces the Go live tabs; status badges per step.'],
['Social V2','Go live V2 · Show / Partners / Sponsorship tabs','133:16143 · 138:17215 · 141:18250',S,'Three-tab version with drawers; superseded by the V3 steps.'],
['Social V2','Sponsorship offer (partner view)','142:19052',C,'Offer and accepted states with Accept & pay.'],
['Production','P0 · Audit and pipelines','73:1117',C,'Audit, motion workflow, clip pipeline, formats.'],
['Production','P1 · Motion presets board','74:1116',C,'Presets and producer control.'],
['Production','Motion preset · Motion panel','74:1191 · 74:1192',C,'Six presets; producer motion controls.'],
['Production','P2 · Clip factory board','75:1140',C,'Clip components and format family.'],
['Production','Clip/Replay buffer · Clip/Moment card','75:1144 · 75:1549',C,'Buffer; Ready, Rendering, Published.'],
['Production','Format · 16:9 · 4:5 · 9:16 · 1:1','85:5319 · 85:5798 · 75:1551 · 75:1880',C,'Clip templates at full export size.'],
['Production','Format · End card 16:9 / 9:16 · Watch glance','85:6102 · 75:2415 · 75:2414',C,'End cards; Live, Copy, Alert glances.'],
['Production','Clip desk','76:2385',C,'Multiview, buffer, queue, editor, recap builder.'],
['Production','P3 · Watch board','80:4564',C,'Faces and watch-app screens.'],
['Production','Watch complication · circular / rectangular / corner','80:4650 · 80:4787 · 80:4877',C,'Full and tinted; live round, your copy, leaderboard; curved corners.'],
['Production','P4 · Motion system · P5 · Micro-animation · P6 · Motion spec','86:9106 · 87:9083 · 89:9455',C,'Grammar, 16 micro-animations, JSON spec.'],
['Production','Motion studio','89:9516',C,'Library, canvas, timeline, inspector, export.'],
['Thumbnails','T0 · Thumbnail language','175:2567',C,'Research, eight rules, event-to-archetype map, anatomy and automation pipeline.'],
['Thumbnails','Thumbnail / 16:9','176:2998',C,'Eight archetypes at 1280×720: Number, Wipeout, Takeover, Versus, Card, Crowd, Belt, Recap; duration corner kept clear.'],
['Thumbnails','Thumbnail / 1:1','176:3428',C,'Same eight archetypes at 1080×1080 for feeds, signals and X.'],
['Thumbnails','Thumbnail / 9:16','177:3598',C,'Shorts, TikTok and Reels covers at 1080×1920 with app-UI keep-clear zones.'],
['Thumbnails','Thumbnail / 4:5','177:4028',C,'Instagram feed at 1080×1350.'],
['Thumbnails','T1 · Templates board','176:2566',C,'All 32 templates; named text layers headline, number, name, context are the automation slots.'],
['Thumbnails','T2 · In use','178:3749',C,'One event in four formats, the A/B trio, the 120 px test and the 9:16 safe-zone overlay.']
];

const iPages=['All',...new Set(I.map(x=>x[0]))];let iPage='All';
$('#i-filter').innerHTML=iPages.map(a=>`<button type="button" aria-pressed="${a==='All'}" data-a="${a}">${a}</button>`).join('');
const stTag={cur:'<span class="tag cur">Current</span>',sup:'<span class="tag sup">Superseded</span>',dep:'<span class="tag dep">Deprecated</span>'};
function renderI(){const q=$('#i-search').value.trim().toLowerCase();const rows=I.filter(x=>(iPage==='All'||x[0]===iPage)&&(!q||x.join(' ').toLowerCase().includes(q)));
  $('#i-body').innerHTML=rows.map(x=>`<tr><td class="muted">${esc(x[0])}</td><td class="term">${esc(x[1])}</td><td class="mono"><a href="https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=${x[2].split(/[ ·–]/)[0].replace(':','-')}">${esc(x[2])}</a></td><td>${stTag[x[3]]}</td><td>${esc(x[4])}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Nothing matches. Try a component name.</td></tr>';
  $('#i-count').textContent=rows.length+' of '+I.length;}
$('#i-search').addEventListener('input',renderI);
$('#i-filter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;iPage=b.dataset.a;[...$('#i-filter').children].forEach(x=>x.setAttribute('aria-pressed',x===b));renderI();});
renderI();

/* ---------------- services ---------------- */
const SV=[
['Identity and KYC','Accounts, verified tick, roles (contestant, copier, producer, clipper, partner), KYC tiers.'],
['Wallets and balances','Available balance, top-up, holds for risk and loss caps.'],
['Venue adapters','Jupiter spot, Phoenix perps, Che futures: prices, parent orders, fills.'],
['Market data','Prices for cards, the partner strip and research card.'],
['Contest service','Contests, rounds, seats, run of show, pre-flight, go-live gate.'],
['Card dealer','Deals sealed cards per round with expiry.'],
['Copy engine','Pooled orders, pro-rata allocation, capacity, exit mirroring, auto-stop.'],
['Scoring','EarnDuel Score, drawdown cap, standings, gap, cohort returns.'],
['Social','Follows, signals, chat, share cards, leagues, squads.'],
['Graphics engine','Overlay state per layer, motion specs, show style, switcher tally.'],
['Media pipeline','Ingest, per-camera recording, replay buffer, clip render, reframe, publish.'],
['Partners and payments','Partner library, assets, offers, payments, funding milestone, receipts.'],
['Notifications','Push, email, wallet passes, watch complications.'],
['Analytics','Copy-first rate, gap, share rate, retention, clip performance.']
];
$('#svc-body').innerHTML=SV.map(s=>`<tr><td class="term">${s[0]}</td><td>${esc(s[1])}</td><td class="muted">To confirm</td></tr>`).join('');

/* ---------------- schemas ---------------- */
const SC=[
['Contest, round, seat',`type Contest = {
  id: string; name: string; number: number;            // "Thursday Open", 14
  mode: "irl" | "online"; venueName?: string;
  format: "bracket" | "room" | "duel" | "qualifier" | "sprint";
  fieldSize: 2 | 4 | 8 | 16 | 32;
  roundMinutes: number; breakMinutes: number;
  markets: MarketRef[];                                // venue + symbol
  roomColour: "signal" | "violet" | "amber" | "long" | "short";
  showStyle: "snappy" | "standard" | "cinematic";
  seating: "from_qualifiers" | "invite_only" | "open_lobby";
  entry: "free" | "paid";                              // default "free"
  rules: { rankBy: "earnduel_score"; drawdownCapPct: 15;
           copy: { enabled: boolean; capacityPct: number };
           prizes: "top_40" | "top_3" | "winner" };
  status: "draft" | "funding" | "seating" | "preflight" | "live" | "settled";
  start: "instant" | "scheduled";                     // instant = live when pre-flight passes
  firstBellAt?: string; doorsAt?: string;              // required when scheduled
  sponsorship: "off" | "free" | "paid";                // off skips partners + sponsorship; only paid has a funding gate
  runOfShow: Segment[];
};
type Segment = { kind: "pre" | "round" | "break" | "final" | "result";
                 label: string; startsAt: string; minutes: number };
type Seat = { id: string; contestId: string; code: string;   // "C-04"
              traderId?: string; seed?: number;
              passSerial?: string; cameraOk: boolean; micOk: boolean;
              sponsorOfferId?: string };`],
['Trade card and consent',`type TradeCard = {
  id: string; roundId: string; traderId: string;
  market: MarketRef; side: "long" | "short";
  entry: number; take: number; stop: number; holdMinutes: number;
  conviction?: number; voiceNoteUrl?: string;
  dealtAt: string; expiresAt: string;
  status: "sealed" | "tearing" | "exposed" | "filled" | "passed" | "expired";
};
type Consent = {
  id: string; cardId: string; riskCents: number;
  worstCaseCents: number; bestCaseCents: number; rMultiple: number;
  holdMs: 600; confirmedAt?: string;
};`],
['Copy and pooled orders',`type CopySubscription = {
  id: string; copierId: string;
  target: { kind: "trader"; traderId: string }
        | { kind: "basket"; traderIds: string[]; maxPerTraderPct: 40 };
  mode: "this_trade" | "auto_round";
  riskPerTradeCents: number;          // min 1000 ($10)
  roundLossCapCents?: number;         // required for auto_round
  newTradesOnly: boolean;
  firstCopyCreditCents?: number;      // "$10 on us"
  status: "idle" | "following" | "setup" | "copying" | "paused" | "ended";
};
type PooledOrder = {
  id: string; cardId: string; leaderId: string; venue: string;
  leaderNotionalCents: number; copiedNotionalCents: number;
  capacityCents: number;              // 1–2% of market liquidity
  fillPrice?: number; filledAt?: string;
  allocations: { copyId: string; notionalCents: number }[];  // pro-rata
  exit?: { price: number; at: string; reason: "take" | "stop" | "leader" | "cap" };
};
type CopyReceipt = { copyId: string; fills: CopyFill[];
                     netCents: number; skipped: { cardId: string; reason: string }[] };`],
['Proof and scoring',`type Proof = {
  traderId: string; verified: boolean;
  returnPct: number; maxDrawdownPct: number;
  record: { wins: number; losses: number };
  riskLevel: 1 | 2 | 3 | 4 | 5;
  gapPts: number;                     // leader return − median copier return
  score: number;                      // 0–100, return ÷ maxDD, scaled
  copiers: number; followers: number;
  ladder: "cadet" | "contender" | "champion";
};
type Standing = { contestId: string; traderId: string; rank: number;
                  score: number; maxDrawdownPct: number; pnlCents: number;
                  status: "live" | "tapped_out" };`],
['Social',`type Signal = { id: string; traderId: string;
  kind: "card" | "trade" | "closed" | "drawdown";
  text: string; sizeCents?: number; clipId?: string;
  action?: { label: string; deepLink: string } };
type LeaderPayout = { leaderId: string; periodEnd: string;
  copierRealizedProfitCents: number; sharePct: 10;
  status: "pending" | "payable" | "paid" | "reversed"; payableAt: string };
type LeagueEntry = { season: number; userId: string; rank: number;
  score: number; returnPct: number; maxDrawdownPct: number; squadId?: string };
type ChatMessage = { id: string; roomId: string; userId: string; verified: boolean;
  text: string; attachedPosition?: { traderId: string; pnlCents: number } };`],
['Broadcast and motion',`type OverlayState = {
  showId: string; layer: "L1" | "L2" | "L3" | "L4" | "L5";
  graphic: string;                    // "lower_third.trade_alert"
  size: "S" | "M" | "L" | "full"; position: string;
  state: "off" | "preview" | "on_air" | "auto";
  motionSpecId: string; startedAt?: string;
};
type Switcher = { showId: string; pgm: SourceId; pvw?: SourceId;
  layout: "single" | "duel" | "pip" | "quad" };
type MotionSpec = {
  id: string;                         // "alert.lead_change.in"
  layer: string; trigger: string;
  preset: "slide" | "rise" | "punch" | "lock" | "tear" | "cut";
  speed: "$showStyle"; budget: "hero" | "supporting" | "ambient";
  tracks: { target: string; prop: string; stagger?: string;
            keys: [number | string, number | string][]; ease: string }[];
  hold: string;                       // token, e.g. "hold/alert"
  out: { mirror: boolean; duration: string; ease: string };
  then?: string[]; reduced: { preset: "cut" };
};`],
['Clips',`type Moment = { id: string; showId: string;
  kind: "lead_change" | "big_fill" | "stop_hit" | "tapped_out" | "copy_wave" | "time" | "manual" | "chat_spike";
  at: string; score: number; sources: SourceId[] };
type Clip = { id: string; momentId?: string; inMs: number; outMs: number;
  caption: string; burnCaptions: boolean; endCard: boolean;
  partnerSlotId?: string; disclaimer: boolean;
  renders: { format: "16x9" | "9x16" | "1x1" | "4x5" | "watch"; url?: string;
             status: "queued" | "rendering" | "ready" }[];
  status: "ready" | "rendering" | "published";
  publishedAt?: string; channels: string[];
  createdBy: "auto" | "clipper" | "viewer"; referralCode?: string };`],
['Partners, offers, funding',`type Partner = { id: string; name: string; kind: "venue" | "brand";
  assets: PartnerAsset[]; brandColour: string; contactEmail?: string };
type PartnerAsset = { id: string;
  kind: "mark_square" | "logo_dark" | "logo_light" | "wordmark" | "sting";
  url: string; status: "uploaded" | "review" | "approved";
  checks: { contrast: number; legible24: boolean; titleSafe: boolean; transparent: boolean } };
type SponsorshipOffer = { id: string; contestId: string; partnerId?: string;
  package: "headline" | "partner_strip" | "copy_lower_third" | "seat_sponsor"
         | "break_slate" | "clip_end_card" | "prize_pool";
  seatId?: string; priceCents: number; suggestedRangeCents?: [number, number];
  includes: string[]; expiresAt: string;
  status: "draft" | "sent" | "viewed" | "accepted" | "paid";
  priceLocked: boolean };             // true once accepted; priceCents 0 = free placement (no pay step)
type Funding = { contestId: string; paidCents: number; acceptedCents: number;
  outCents: number; minToRunCents: number; fullGoalCents: number;
  costs: { label: string; cents: number; status: "covered" | "part" | "open" }[] };`],
['Identity and seat check',`type EdUser = { id: string; handle: string; photoUrl?: string;
  privyDid: string; embeddedWallets: { chain: "solana" | "evm"; address: string }[];
  payoutWallet?: string; kycTier: 0 | 1 | 2 | 3 };
type LinkedAccount = { userId: string; kind: "venue_wallet" | "coinbase_oauth" | "hl_builder" | "external_wallet";
  venue?: string; address?: string; proof: { method: "siws" | "siwe" | "oauth" | "builder_approval"; signedAt: string } };
type SeatCheck = { userId: string; contestId: string; seatId: string; format: "reveal" | "floor" | "canvas";
  signIn: boolean; photo: boolean; camera?: { w: number; h: number; light: number }; mic?: { level: number };
  rulesVersion?: string; account?: { kind: "earnduel" | "venue"; venue?: string };
  status: "invited" | "opened" | "in_progress" | "ready" | "checked_in" };`],
['Invites',`type BoardingPass = { serial: string;          // "ED-TO26-QF-0001"
  contestId: string; seatId: string; traderId: string;
  tier: "qualifier" | "finalist" | "champion";
  status: "issued" | "opened" | "claimed" | "checked_in";
  claimBy: string; qrPayload: string; walletPassUrl?: string };`],
['Thumbnail',`type ThumbnailSpec = {
  id: string; clipId: string; eventId: string;
  archetype: "number" | "wipeout" | "takeover" | "versus" | "card" | "crowd" | "belt" | "recap";
  format: "16:9" | "1:1" | "9:16" | "4:5";
  variant: "face" | "number" | "duel";
  slots: { headline: string; number?: string; name: string; context: string };
  heroFrame: { cameraId: string; tMs: number; emotion: number; sharpness: number };
  checks: { ocr120: boolean; contrast: number; safeZones: boolean; dataMatch: boolean };
  status: "rendered" | "failed_checks" | "published" | "winner";
  imageUrl: string };`]
];
function hl(code){return esc(code).replace(/(\/\/[^\n]*)/g,'<span class="c-c">$1</span>').replace(/\b(type)\b/g,'<span class="c-k">$1</span>').replace(/(&quot;|")([^"\n]*?)(")/g,'<span class="c-s">"$2"</span>');}
$('#schemas').innerHTML=SC.map((s,i)=>`<div><div class="codehead"><span class="k">${s[0]}</span><button class="copy" type="button" data-i="${i}">Copy</button></div><pre id="sc-${i}">${hl(s[1])}</pre></div>`).join('');
$('#schemas').addEventListener('click',async e=>{const b=e.target.closest('.copy');if(!b)return;const txt=SC[b.dataset.i][1];
  try{await navigator.clipboard.writeText(txt);b.textContent='Copied';}catch(err){const r=document.createRange();r.selectNodeContents(document.getElementById('sc-'+b.dataset.i));const s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selected';}
  setTimeout(()=>b.textContent='Copy',1600);});

/* ---------------- state machines ---------------- */
const SM=[
['Contest','draft → funding (paid only) → seating → preflight → live → settled','Paid: Go live needs paid funding ≥ minimum. Off or Free: no funding gate. Always: every pre-flight item ready or waived. Instant starts the pre-show on hold.'],
['Trade card','sealed → tearing → exposed → filled | passed | expired','Expiry forces expired; a fill requires a confirmed consent.'],
['Copy','idle → following → setup → copying ⇄ paused → ended','Ends on trader tapped out, the bell, or the loss cap; stop exits at market.'],
['Sponsorship offer','draft → sent → viewed → accepted → paid (free: ends at accepted)','Price editable until accepted; editing a sent offer re-sends it; free placements have no pay step.'],
['Overlay','off → preview → on_air (auto for L5)','L4 must pass through preview; L4 on air hides L3; one L5 at a time.'],
['Clip','ready → rendering → published','Publish needs clipper approval and the integrity check.'],
['Leader payout','pending → payable → paid | reversed','Payable after 30 days; reversed if copiers give the profit back.'],
['Boarding pass','issued → opened → claimed → checked_in','Unclaimed by the deadline passes the seat to the next seed.'],
['Partner asset','uploaded → review → approved','Only approved assets can air.'],
['Thumbnail','rendered → checked → published → winner','Fails any check → failed_checks; never published.']
];
$('#sm-body').innerHTML=SM.map(s=>`<tr><td class="term">${s[0]}</td><td class="mono">${esc(s[1])}</td><td>${esc(s[2])}</td></tr>`).join('');

/* ---------------- endpoints ---------------- */
const A=[
['POST','/v1/contests','Create a contest from Go live','Producer'],
['PATCH','/v1/contests/:id','Update format, field, start (instant or scheduled), sponsorship mode, markets, colour, show style','Producer'],
['GET','/v1/contests/:id/preflight','Pre-flight checklist and blocking items','Producer'],
['GET','/v1/contests/:id/steps','Per-step status for the Go live rail: done, waiting or blocked, with badge text','Producer'],
['POST','/v1/contests/:id/go-live','Start the pre-show now (instant) or arm for the scheduled bell; rejects if blocked','Producer'],
['POST','/v1/contests/:id/seats/:seat/invite','Issue a boarding pass for a seat','Producer'],
['GET','/v1/contests/:id/standings','Standings sorted by score','All'],
['POST','/v1/rounds/:id/deal','Deal sealed cards to contestants','System'],
['POST','/v1/cards/:id/tear','Expose a card','Contestant'],
['POST','/v1/cards/:id/decision','Pass or take a side with a risk; returns a consent','Contestant'],
['POST','/v1/consents/:id/confirm','Confirm after the hold; places the pooled order','Contestant'],
['GET','/v1/traders/:id/proof','Proof strip, score, ladder','All'],
['POST','/v1/follows','Follow a trader','Spectator'],
['DEL','/v1/follows/:id','Unfollow','Spectator'],
['POST','/v1/copies','Start a copy (trade, auto-copy or basket)','Spectator'],
['PATCH','/v1/copies/:id','Pause or resume','Spectator'],
['DEL','/v1/copies/:id','Stop copying; exits open copies at market','Spectator'],
['GET','/v1/copies/:id/receipt','Every fill, skip and net result','Spectator'],
['GET','/v1/leaders/:id/capacity','Capacity used on the current card','All'],
['GET','/v1/leaders/:id/payouts','Pending and paid leader payouts','Contestant'],
['GET','/v1/signals','Signals from followed traders','Spectator'],
['POST','/v1/rooms/:id/messages','Post to chat, optionally with an attached position','Spectator'],
['GET','/v1/leagues/:season/standings','Copier league standings','All'],
['POST','/v1/squads','Create a squad and invite friends','Spectator'],
['GET','/v1/shows/:id/overlays','Current state of every layer','Producer'],
['PUT','/v1/shows/:id/overlays/:layer','Take a graphic (graphic, size, position, variant)','Producer'],
['DEL','/v1/shows/:id/overlays/:layer','Take out','Producer'],
['POST','/v1/shows/:id/switch','Set PGM, PVW and layout','Producer'],
['PUT','/v1/shows/:id/motion','Show style and reduced motion','Producer'],
['GET','/v1/motion-specs','List motion specs','Motion studio'],
['PUT','/v1/motion-specs/:id','Save a motion spec','Motion studio'],
['GET','/v1/shows/:id/moments','Moment queue sorted by score','Clipper'],
['POST','/v1/clips','Create a clip from a moment or in/out range','Clipper, viewer'],
['POST','/v1/clips/:id/render','Render formats','Clipper'],
['POST','/v1/clips/:id/publish','Publish to channels and feed','Clipper'],
['POST','/v1/partners','Add a partner to the library','Producer'],
['POST','/v1/partners/:id/invite','Send a private upload link','Producer'],
['POST','/v1/partners/:id/assets','Upload an asset (multipart, kind)','Producer, partner'],
['POST','/v1/partners/:id/assets/:assetId/approve','Approve an asset for air','Producer'],
['POST','/v1/contests/:id/offers','Create a sponsorship offer','Producer'],
['PATCH','/v1/offers/:id','Edit price or terms (before accepted)','Producer'],
['POST','/v1/offers/:id/send','Send or re-send the offer','Producer'],
['POST','/v1/offers/:id/accept','Accept an offer','Partner'],
['POST','/v1/offers/:id/pay','Create a payment for an accepted offer','Partner'],
['GET','/v1/contests/:id/funding','Funding milestone totals and costs','Producer'],
['GET','/v1/passes/:serial','Load a boarding pass','Trader'],
['POST','/v1/passes/:serial/claim','Claim the seat','Trader'],
['POST','/v1/passes/:serial/check-in','Scan in at the venue','Crew'],
['POST','/v1/clips/:id/thumbnails','Render 4 formats × 3 variants for a clip','System'],
['GET','/v1/clips/:id/thumbnails','List thumbnails, checks and test results','Producer'],
['POST','/v1/thumbnails/:id/publish','Attach to the upload and start Test & Compare','Producer']
];
const mc={GET:'m-get',POST:'m-post',PATCH:'m-patch',PUT:'m-put',DEL:'m-del'};
function renderA(){const q=$('#a-search').value.trim().toLowerCase();const rows=A.filter(a=>!q||a.join(' ').toLowerCase().includes(q));
  $('#a-body').innerHTML=rows.map(a=>`<tr><td><span class="method ${mc[a[0]]}">${a[0]==='DEL'?'DELETE':a[0]}</span></td><td class="mono">${esc(a[1])}</td><td>${esc(a[2])}</td><td class="muted">${a[3]}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">No endpoints match.</td></tr>';
  $('#a-count').textContent=rows.length+' of '+A.length;}
$('#a-search').addEventListener('input',renderA);renderA();

/* ---------------- events ---------------- */
const E=[
['clock.tick','show.{id}','phase, round, secondsLeft','LED clocks, scorebug, watch'],
['standings.update','show.{id}','rows[traderId, rank, score, maxDd, pnl, copiers]','Room standings, leaderboard, sources bar'],
['card.dealt · card.torn · card.decision','show.{id}','cardId, traderId, market, side','Trade cards, research card, tape'],
['trade.filled','show.{id}','traderId, pooledOrderId, side, price, riskCents, copierCount','Tape, alerts, signals'],
['copy.filled','user.{id}','copyId, price, notionalCents','Copy sheet, copying chip, watch'],
['copy.wave','show.{id}','traderId, count, windowSec','Copy wave toast, social pulse'],
['copy.capacity','show.{id}','leaderId, cardId, usedPct','Capacity meter, integrity'],
['position.closed','show.{id}','traderId, pnlCents, reason','Share card, signals, P&L pill'],
['signal.new','user.{id}','Signal','Signal feed, push, watch notification'],
['overlay.state','show.{id}.gfx','OverlayState','Program output, On air now list, overlay icons'],
['switcher.tally','show.{id}.gfx','pgm, pvw, layout','Sources bar tally'],
['moment.detected','show.{id}.media','momentId, kind, score, at','Moment queue, replay buffer markers'],
['clip.rendered · clip.published','show.{id}.media','clipId, format, url','Clip desk, feed'],
['integrity.flag','show.{id}.ops','leaderId, gapPts, capacityPct, exitFlags','Integrity monitor, alert queue'],
['funding.updated','contest.{id}','paid, accepted, out, min, goal','Funding milestone, pre-flight, header bar'],
['offer.status','contest.{id}','offerId, status','Offers pipeline'],
['chat.message','room.{id}','ChatMessage','Ringside chat'],
['thumbnail.rendered','clip.{id}','thumbnailId, archetype, format, variant, checks','Clip desk, share sheet']
];
$('#e-body').innerHTML=E.map(e=>`<tr><td class="mono">${esc(e[0])}</td><td class="mono muted">${esc(e[1])}</td><td class="mono">${esc(e[2])}</td><td>${esc(e[3])}</td></tr>`).join('');

/* ---------------- widgets ---------------- */
const W=[
['Standings row V2','66:1256','standings.update, GET proof','Expand, Follow, Copy'],
['Copy sheet V2','66:1430','GET proof, GET capacity, wallet balance','POST copies (hold)'],
['Proof strip','66:1135','GET proof','None'],
['Capacity meter','66:1151','copy.capacity','None'],
['Signal','67:1313','signal.new','Copy at price, Forward, Share'],
['Share card','67:1314','position.closed, copy receipt','Share, scan-to-copy'],
['Research card / Now on the card','67:1618','card.dealt, standings, positions','Copy, Follow all, Open research'],
['Leader desk','67:1673','GET payouts, copy.capacity, proof','None'],
['Trade card + consent','15:1806 · 19:2329','card.*','Tear, Pass, Long/Short, hold'],
['Scorebug · Leaderboard V2','23:1120 · 72:4483','clock.tick, standings.update','None (on air)'],
['Copy wave toast','—','copy.wave','Copy'],
['Sources bar','104:10798','switcher.tally, standings.update','Preview, Take, Auto, layout'],
['Cryptex picker','122:16064','overlay.state, motion specs','PUT / DELETE overlays'],
['Integrity monitor','72:5001','integrity.flag','Review, reduce capacity'],
['Clip desk','76:2385','moment.detected, clip.*','Create, render, publish'],
['Funding milestone','139:18220','funding.updated','Open sponsorship'],
['Go live step rail','189:42845','GET steps, funding.updated, offer.status','Jump to any step'],
['Go live step 2 · Partners','191:43729','GET partner, asset checks','Upload, invite, approve'],
['Go live step 3 · Sponsorship','191:44356','offer.status, funding.updated','Create, edit price, send, nudge'],
['Go live step 4 · Pre-flight','191:45238','GET preflight, funding.updated','Hold to go live'],
['Watch complications','80:4650 · 80:4877','clock.tick, copy.filled, standings','Stop copy (app)'],
['Thumbnail sets','176:2998 · 176:3428 · 177:3598 · 177:4028','thumbnail.rendered, GET thumbnails','Pick variant, publish']
];
$('#w-body').innerHTML=W.map(w=>`<tr><td class="term">${esc(w[0])}</td><td class="mono">${esc(w[1])}</td><td class="mono">${esc(w[2])}</td><td>${esc(w[3])}</td></tr>`).join('');

/* ---------------- tokens ---------------- */
const tokens=`{
  "color": {
    "brand/volt": "#D7F04A", "brand/signal": "#4FD6C8",
    "ink/950": "#0B0C0E", "ink/900": "#121316", "ink/800": "#1A1B1F",
    "ink/700": "#2A2D33", "ink/500": "#5C606B", "ink/300": "#A2A6B0",
    "paper": "#F3F3EE",
    "market/long": "#3DDC84", "market/short": "#F0445A",
    "event/amber": "#F0AE3C", "event/violet": "#8E7CF8"
  },
  "space": [4, 8, 12, 16, 24, 32, 48],
  "radius": { "chip": 6, "card": 14, "pill": 999 },
  "type": {
    "display/xl": "Unbounded 700 72", "display/l": "Unbounded 600 40",
    "heading/m": "Geist 600 22", "body/m": "Geist 400 15",
    "label/mono": "Geist Mono 500 11", "data/m": "Geist Mono 500 16 tabular",
    "data/xl": "Geist Mono 700 40 tabular"
  },
  "motion": {
    "modes": { "snappy": 0.75, "standard": 1, "cinematic": 1.4 },
    "duration": { "xs": 90, "s": 160, "m": 240, "l": 420, "xl": 640, "xxl": 900 },
    "hold": { "alert": 4000, "lower-third": 6000, "versus": 5000, "results": 8000 },
    "stagger": { "tight": 40, "loose": 90 },
    "loop": { "pulse": 1600, "idle": 8000 },
    "distance": { "nudge": 2, "s": 8, "m": 24, "l": 64 },
    "scale": { "lift": 1.02, "pop": 1.06 }, "blur": { "enter": 12 },
    "spring": { "stiffness": 320, "damping": 26, "mass": 1 },
    "ease": {
      "enter": "cubic-bezier(0.16,1,0.3,1)", "exit": "cubic-bezier(0.7,0,0.84,0)",
      "punch": "cubic-bezier(0.34,1.56,0.64,1)", "standard": "cubic-bezier(0.2,0,0,1)",
      "anticipate": "cubic-bezier(0.36,0,0.66,-0.56)", "linear": "linear"
    }
  }
}`;
$('#tokens').innerHTML=`<div class="codehead"><span class="k">tokens.json</span><button class="copy" type="button" id="tok-copy">Copy</button></div><pre id="tok-pre">${esc(tokens)}</pre>`;
$('#tok-copy').addEventListener('click',async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(tokens);b.textContent='Copied';}catch(err){const r=document.createRange();r.selectNodeContents($('#tok-pre'));const s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selected';}setTimeout(()=>b.textContent='Copy',1600);});

/* ---------------- slides ---------------- */
const SL=[
['Title','Grow your trading audience with EarnDuel. Subline: traders duel live, and viewers copy them at their price.'],
['The thesis','Tomorrow’s trading desk is social: people trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.'],
['The problem','Venues start with trades and bolt on content; followers lose while leaders win (97% vs 43–48%).'],
['The creator problem','Trading creators juggle five tools, and clip money leaks to middlemen.'],
['The insight','The stream is the proof, the trade is the post, the clip is the ad, the copy is the call to action.'],
['The product','Just stream your trades, we’ll do the rest: the produced show, clips in every format, thumbnails, copy links, sponsors and payouts, in one app.'],
['How a show works','Qualify, boarding pass, bout, copy, clip, champion.'],
['Why it is fair','Same order, same price; ranked by risk-adjusted score; drawdown always shown.'],
['Why we win','Production inside the product; competitors are either venues or media, never both.'],
['If Bloomberg were an exchange','Bloomberg owned creators, then distribution, then venues, and would be the largest exchange group ($15B revenue). The market pays 3.2× for owning the decision (κ); EarnDuel follows the same order.'],
['Market','$310B creator economy, ~120B hours of live viewing, 10–20M copy traders.'],
['Outcome as a service','Creators and venues pay for the show, not the tools: Pro at $99 a month does what a $6,700 stack of software, a producer and clippers does; a venue’s weekly show is $4,900 against about $50,000.'],
['Business model','Creator subscriptions and the Venues plan; copy volume fees; sponsorship packages built around a $5K–$50K prize pot; the venue’s native look as a paid plan; creators paid on copier outcomes.'],
['Why the burn is low','Every job is a pipeline with rules and checks. One founder built what a traditional team would have spent $4M+ on, so prices can sit a tenth under the market.'],
['Go-to-market','A weekly Thursday Open, campus squads, clips carrying invite links.'],
['Metrics and ask','30% copy-first, gap under 1 point, 20% share rate; what the raise unlocks.']
];
$('#slides').innerHTML=SL.map((s,i)=>`<div class="slide"><span class="no">SLIDE ${String(i+1).padStart(2,'0')}</span><h4>${esc(s[0])}</h4><p>${esc(s[1])}</p></div>`).join('');

/* ---------------- design system ---------------- */
const SW=[
['Brand','brand/volt','#D7F04A','Primary brand. “You”, the E, primary CTA focus. Never body text on paper.'],
['Brand','brand/signal','#4FD6C8','Selection, live state, active seat border, progress.'],
['Ink','ink/950','#0B0C0E','Canvas and stage background.'],
['Ink','ink/900','#121316','Surface: panels, cards.'],
['Ink','ink/800','#1A1B1F','Raised surface, hover.'],
['Ink','ink/700','#2A2D33','Hairlines.'],
['Ink','ink/500','#5C606B','Disabled, tertiary labels.'],
['Ink','ink/300','#A2A6B0','Secondary text.'],
['Ink','paper','#F3F3EE','Primary text on dark; light-mode canvas.'],
['Market','market/long','#3DDC84','Long, profit, positive P&L. Money only.'],
['Market','market/short','#F0445A','Short, loss, live and record. Money only.'],
['Event','event/amber','#F0AE3C','Timers, expiry, results stage.'],
['Event','event/violet','#8E7CF8','Voice, callers, partners, guests.']
];
const light=h=>{const n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150;};
$('#swatches').innerHTML=SW.map(s=>`<div class="sw"><div class="chipc" style="background:${s[2]};color:${light(s[2])?'#0B0C0E':'#F3F3EE'}">${s[2]}</div><div class="swt"><span class="k">${s[0]}</span><b>${s[1]}</b><span>${esc(s[3])}</span></div></div>`).join('');

const TY=[
['Display/XL','Unbounded','700',72,'-3%','100%','Wordmark, win screens, broadcast titles','Belt holder',"var(--display)"],
['Display/L','Unbounded','600',40,'-2%','110%','Section titles, bracket stage names','Semi-final',"var(--display)"],
['Heading/M','Geist','600',22,'-1%','130%','Panel headings, player names','Chen Wu',"var(--body)"],
['Body/M','Geist','400',15,'0%','150%','Copy, descriptions','Copies fill in the same order, at the same price.',"var(--body)"],
['Label/Mono','Geist Mono','500',11,'8%','140%','Eyebrows, stat labels, ticker','EXPIRES IN · SEMI-FINAL',"var(--mono)"],
['Data/M','Geist Mono','500',16,'0%','130%','Prices, P&L, balances (tabular)','+$2,166 · 0.873',"var(--mono)"],
['Data/XL','Geist Mono','700',40,'-2%','100%','Clocks, round timers','25:37',"var(--mono)"]
];
$('#types').innerHTML=TY.map(t=>`<div class="ty"><div class="tym"><b>${t[0]}</b><span class="k">${t[1]} ${t[2]} · ${t[3]} px · tracking ${t[4]} · line ${t[5]}</span><span class="muted">${t[6]}</span></div><div class="tys" style="font-family:${t[8]};font-weight:${t[2]};font-size:min(${t[3]}px,${t[3]>30?'9vw':t[3]+'px'});letter-spacing:${parseFloat(t[4])/100}em;line-height:${t[5]};${t[0]==='Label/Mono'?'text-transform:uppercase;':''}font-variant-numeric:tabular-nums">${esc(t[7])}</div></div>`).join('');

$('#spaces').innerHTML=[4,8,12,16,24,32,48].map(v=>`<div class="sp"><span class="k">space/${v}</span><i style="width:${v*3}px"></i></div>`).join('');

const MT=[
['duration/xs',68,90,126,'Digit ticks, colour flashes (ms)'],['duration/s',120,160,224,'Toggles, hovers, chip changes'],['duration/m',180,240,336,'Exits, value swaps'],['duration/l · duration/in',315,420,588,'Panel entrances'],['duration/xl',480,640,896,'Arc sweeps, rank reshuffles'],['duration/xxl',675,900,1260,'Stingers, champion moments'],['duration/out',180,240,336,'Exit is always faster than enter'],['duration/punch',135,180,252,'Scale punch on ticks and alerts'],['duration/stagger',45,60,84,'Delay between list items'],['stagger/tight',30,40,56,'Avatar stacks, list cascades'],['stagger/loose',68,90,126,'Lineups, bracket columns'],['duration/tick',750,1000,1400,'Countdown digit interval'],['hold/alert',3400,4000,5000,'L5 alerts auto-dismiss'],['hold/lower-third',5100,6000,7500,'L3 lower thirds auto-dismiss'],['hold/versus',4250,5000,6250,'Versus card on screen'],['hold/results',6800,8000,10000,'Round results'],['loop/pulse',1200,1600,2240,'LIVE dot pulse period'],['loop/idle',6000,8000,11200,'Idle brand loop period'],['distance nudge · s · m · l','2 · 8 · 24 · 64','same','same','Value nudge to full-screen travel (px)'],['scale lift · pop','102 · 106%','same','same','Row lift, punch peak'],['blur/enter','12 px','same','same','Motion blur at entrance start'],['spring','320 / 26 / 1','same','same','Stiffness, damping, mass']
];
$('#motion-body').innerHTML=MT.map(m=>`<tr><td class="mono">${m[0]}</td><td class="mono">${m[1]}</td><td class="mono"><b>${m[2]}</b></td><td class="mono">${m[3]}</td><td class="muted">${m[4]}</td></tr>`).join('');

const EZ=[['ease/enter',[0.16,1,0.3,1],'Entrances'],['ease/exit',[0.7,0,0.84,0],'Exits'],['ease/punch',[0.34,1.56,0.64,1],'Impact, overshoot'],['ease/standard',[0.2,0,0,1],'Neutral moves'],['ease/anticipate',[0.36,0,0.66,-0.56],'Wind-up'],['ease/linear',[0,0,1,1],'Progress, crawls']];
$('#curves').innerHTML=EZ.map(e=>{const [a,b,c,d]=e[1],x0=14,y0=94,W=112,H=64;return `<div class="curve"><svg viewBox="0 0 140 120" aria-hidden="true"><path d="M${x0} ${y0-H}V${y0}H${x0+W}" fill="none" stroke="var(--line)"/><line x1="${x0}" y1="${y0}" x2="${x0+a*W}" y2="${y0-b*H}" stroke="var(--faint)" stroke-dasharray="2 2"/><line x1="${x0+W}" y1="${y0-H}" x2="${x0+c*W}" y2="${y0-d*H}" stroke="var(--faint)" stroke-dasharray="2 2"/><path d="M${x0} ${y0}C${x0+a*W} ${y0-b*H} ${x0+c*W} ${y0-d*H} ${x0+W} ${y0-H}" fill="none" stroke="var(--signal)" stroke-width="2.5" stroke-linecap="round"/></svg><b class="mono">${e[0]}</b><span class="k">${e[1].join(', ')}</span><span class="muted">${e[2]}</span></div>`}).join('');

const IC={
user:'<circle cx="10" cy="7" r="2.4"/><path d="M4 17C4 12.5 16 12.5 16 17"/>',
tape:'<rect x="3.8" y="4.8" width="12.4" height="10.4" rx="1.2"/><path d="M10 4V16"/>',
chart:'<path d="M3 14L7 9L11 12L17 5"/>',
eye:'<path d="M2 10C5 5 15 5 18 10C15 15 5 15 2 10Z"/><circle cx="10" cy="10" r="1.7"/>',
ledger:'<rect x="5.8" y="3.8" width="8.4" height="12.4" rx="1.2"/><path d="M8 7H12M8 10H12M8 13H11"/>',
layers:'<path d="M10 3L17 7L10 11L3 7L10 3Z"/><path d="M3 11L10 15L17 11"/>',
board:'<path d="M4 17H16M6 14V9M10 14V5M14 14V11"/>',
video:'<rect x="3.8" y="6.8" width="8.4" height="6.4" rx="1.2"/><path d="M13 9L17 7V13L13 11V9Z"/>',
mic:'<rect x="8.8" y="3.8" width="2.4" height="6.4" rx="1.2"/><path d="M5 10C5 14.5 15 14.5 15 10M10 14V17"/>',
screen:'<rect x="3.8" y="4.8" width="12.4" height="8.4" rx="1.2"/><path d="M7 17H13M10 14V17"/>',
record:'<circle cx="10" cy="10" r="5.7"/><circle cx="10" cy="10" r="2.8" fill="currentColor" stroke="none"/>',
auto:'<path d="M16 8C14 4 7 4 5 8"/><path d="M4 12C6 16 13 16 15 12"/><path d="M16 4V8H12"/><path d="M4 16V12H8"/>',
settings:'<path d="M3 6H17M3 14H17"/><circle cx="7" cy="6" r="1.2"/><circle cx="13" cy="14" r="1.2"/>',
partners:'<rect x="3.8" y="3.8" width="4.4" height="4.4" rx=".6"/><rect x="11.8" y="3.8" width="4.4" height="4.4" rx=".6"/><rect x="3.8" y="11.8" width="4.4" height="4.4" rx=".6"/><rect x="11.8" y="11.8" width="4.4" height="4.4" rx=".6"/>',
regime:'<path d="M4 14C4 7 16 7 16 14"/><path d="M10 14L13 9"/>',
shape:'<path d="M4 16V11M8 16V6M12 16V9M16 16V4"/>',
lowerThird:'<rect x="3.8" y="5.8" width="12.4" height="8.4" rx="1.2"/><path d="M5 12H12"/>',
ticker:'<path d="M3 8H17"/><path d="M3 12H6M8 12H11M13 12H17"/>',
pause:'<path d="M8 5V15M12 5V15"/>',
play:'<path d="M7 5L15 10L7 15V5Z" fill="currentColor" stroke="none"/>',
chevronDown:'<path d="M6 8L10 12L14 8"/>',
expand:'<path d="M4 8V4H8M12 4H16V8M16 12V16H12M8 16H4V12"/>',
close:'<path d="M6 6L14 14M14 6L6 14"/>',
arrowRight:'<path d="M4 10H16M12 14L16 10L12 6"/>',
arrowUp:'<path d="M10 16V4M14 8L10 4L6 8"/>',
arrowDown:'<path d="M10 4V16M14 12L10 16L6 12"/>',
voice:'<path d="M4 9V11M7 7V13M10 4V16M13 7V13M16 9V11"/>',
trophy:'<path d="M6 3H14V8C14 11 6 11 6 8V3Z"/><path d="M10 11V15M7 17H13"/><path d="M6 5H3C3 8 5 9 6 9M14 5H17C17 8 15 9 14 9"/>'
};
$('#icons').innerHTML=Object.entries(IC).map(([n,p])=>`<div class="ic"><svg viewBox="0 0 20 20" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg><span class="k">${n}</span></div>`).join('');

const BD=[['DONE','#A2A6B0','#1A1B1F'],['LIVE','#F3F3EE','#F0445A'],['LEAD','#0B0C0E','#F0AE3C'],['HOST','#8E7CF8','rgba(142,124,248,.16)'],['OUT','#F0445A','rgba(240,68,90,.14)'],['VOICE','#0B0C0E','#8E7CF8'],['RARE','#0B0C0E','#4FD6C8'],['YOU','#0B0C0E','#D7F04A']];
$('#badges').innerHTML=BD.map(b=>`<span class="badge" style="color:${b[1]};background:${b[2]}">${b[0]}</span>`).join('');

const SEG={a:[3,0,14,4],b:[17,3,4,16],c:[17,21,4,16],d:[3,36,14,4],e:[-1,21,4,16],f:[-1,3,4,16],g:[3,18,14,4]};
const MAP={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcfgd'};
const dig=d=>`<svg viewBox="-2 -1 25 42" width="26" height="44" aria-hidden="true"><g transform="skewX(-7)">${Object.entries(SEG).map(([k,[x,y,w,h]])=>`<rect x="${x+2}" y="${y}" width="${w}" height="${h}" rx="2" fill="#4FD6C8" opacity="${MAP[d].includes(k)?1:.12}"/>`).join('')}</g></svg>`;
$('#led').innerHTML=dig(2)+dig(5)+'<span class="colon"><i></i><i></i></span>'+dig(3)+dig(7);

const BIG=[
['Trade card','15:1806','Sealed, Tearing, Exposed Short, Exposed Long, Filled, Passed, Expired'],
['Consent sheet','19:2329','Default, Holding'],
['Trade ticket','19:2056','Short, Long'],
['Standings row V2','66:1256','Collapsed, Expanded'],
['Copy sheet V2','66:1430','This trade, Basket'],
['Signal','67:1313','Trade, Closed, Drawdown, Card'],
['Scorebug','23:1120','Single'],
['Lower third','23:1323','Trader, Trade alert, Host, Caller, Stat, Market'],
['Alert','23:1393','Lead change, Big fill, Stop hit, Combo, Tapped out, Card torn, Time'],
['Battle card','25:1532','Ready, Live, Winner, Eliminated'],
['Boarding pass','45:2754','Qualifier, Finalist, Champion'],
['Cryptex picker · L3','122:16064','Single'],
['Funding milestone','139:18220','Single'],
['Go live step rail','189:42845','Step=1, 2, 3, 4 (items: Current, Done, Todo)'],
['Motion preset','74:1191','Slide, Rise, Punch, Lock, Tear, Cut'],
['Watch complications','80:4650 · 80:4787 · 80:4877','Circular ×8, rectangular ×3, corner ×4']
];
const fl=id=>`https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=${id.split(' ')[0].replace(':','-')}`;
$('#bigcomps').innerHTML=BIG.map(b=>`<tr><td class="term">${b[0]}</td><td class="mono"><a href="${fl(b[1])}">${b[1]}</a></td><td>${b[2]}</td></tr>`).join('');

/* ---------------- thumbnails ---------------- */
const TA={
 Number:{g:'#3DDC84',h:'ONE CARD',n:'+$2,166',nc:'#3DDC84',nm:'CHEN WU · SEMI-FINAL',ch:'JUP/USDC · SHORT'},
 Wipeout:{g:'#F0445A',h:'TAPPED OUT',n:'−11%',nc:'#F0445A',nm:'GUS MENSAH · SEMI-FINAL',ch:'DRAWDOWN CAP HIT',dim:1},
 Takeover:{g:'#D7F04A',h:'TAKEOVER',n:'#1',nc:'#D7F04A',nm:'CHEN WU · 03 → 01',ch:'LEAD CHANGE'},
 Versus:{g:'#4FD6C8',h:'THE FINAL',n:'',nc:'#D7F04A',nm:'CHEN VS ADA',ch:'THURSDAY OPEN #14'},
 Card:{g:'#F0445A',h:'SHORT JUP',n:'',nc:'#F3F3EE',nm:'CHEN WU · CARD #14',ch:'CONVICTION 55'},
 Crowd:{g:'#4FD6C8',h:'COPIED',n:'312',nc:'#D7F04A',nm:'CHEN’S SHORT · IN 60 S',ch:'SAME PRICE'},
 Belt:{g:'#D7F04A',h:'BELT HOLDER',n:'3–0',nc:'#F3F3EE',nm:'CHEN WU',ch:'THURSDAY OPEN #14'},
 Recap:{g:'#8E7CF8',h:'THURSDAY OPEN',n:'#14',nc:'#D7F04A',nm:'FULL FINAL · 8 TRADERS',ch:'FULL EPISODE'}
};
const sil=(g,dim)=>`<div class="th-hero" style="--g:${g};opacity:${dim?0.55:1}"><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="50" cy="44" r="14" fill="#2F3238"/><path d="M16 104C16 74 33 63 50 63C67 63 84 74 84 104Z" fill="#2F3238"/></svg></div>`;
function thumb(k,fmt){const a=TA[k];const wide=fmt==='16/9',tall=fmt==='9/16';const cls='th '+(wide?'th-w':tall?'th-t':'th-s');
 let hero='';
 if(k==='Versus')hero=`<div class="th-hz th-vs">${sil('#4FD6C8')}${sil('#8E7CF8')}<i class="th-split"></i><b class="th-vsb">VS</b></div>`;
 else if(k==='Recap')hero=`<div class="th-hz th-line">${[0,1,2,3].map(i=>`<div class="th-l ${i?'':'on'}">${sil(i?'#2A2D33':'#D7F04A',i)}</div>`).join('')}</div>`;
 else hero=`<div class="th-hz">${sil(a.g,a.dim)}<i class="th-rim" style="background:${a.g}"></i></div>`;
 let extra='';
 if(k==='Card')extra=`<div class="th-card"><span>SHORT</span><b>JUP/USDC</b><em>01:12</em></div>`;
 if(k==='Crowd')extra=`<div class="th-av">${['AB','KO','TM','NA','DM'].map(x=>`<span>${x}</span>`).join('')}</div>`;
 if(k==='Belt')extra=`<div class="th-seal"><svg viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg></div>`;
 if(k==='Wipeout')extra=`<i class="th-loss"></i>`;
 const arrow=k==='Number'?`<svg class="th-arrow" viewBox="0 0 60 110" aria-hidden="true"><path d="M0 60L30 0L60 60M30 0V110" fill="none" stroke="#3DDC84" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`:'';
 return `<div class="${cls}" style="aspect-ratio:${fmt};--glow:${a.g}"><i class="th-glow"></i>${hero}${extra}${tall?'<i class="th-ui th-ui-t"></i><i class="th-ui th-ui-b"></i>':''}
  <svg class="th-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span class="th-chip" style="${a.g==='#D7F04A'?'color:#D7F04A;border-color:#D7F04A':''}">${a.ch}</span>
  <div class="th-claim ${k==='Versus'?'th-claim-vs':''}"><b class="th-h">${a.h}${arrow}</b>${a.n?`<b class="th-n" style="color:${a.nc}">${a.n}</b>`:''}<span class="th-nm">${a.nm}</span></div></div>`;}
$('#th-169').innerHTML=Object.keys(TA).map(k=>`<figure class="thf">${thumb(k,'16/9')}<figcaption><b>${k}</b></figcaption></figure>`).join('');
$('#th-fmts').innerHTML=[['16/9','YouTube · 16:9'],['9/16','Shorts · TikTok · Reels · 9:16'],['1/1','Feed · 1:1'],['4/5','Instagram · 4:5']].map(([f,l])=>`<figure class="thf thf-${f.replace('/','x')}">${thumb('Number',f)}<figcaption>${l}</figcaption></figure>`).join('');
$('#th-small').innerHTML=Object.keys(TA).map(k=>`<figure class="thf thf-sm">${thumb(k,'16/9')}<figcaption>${k}</figcaption></figure>`).join('')+'<p class="muted" style="flex-basis:100%">Every template at 120 px wide. Pass rule: headline and number still readable, face still a face.</p>';

/* ---------------- framing ---------------- */
const FR=[
['Clear at a glance',15,5,3,4,'A is one plain sentence; C opens with five words; B needs a second read.'],
['Speaks to the crowd',20,5,2,3,'A says “your”; C talks about people like the reader; B talks about venues.'],
['Promises an outcome',15,5,2,3,'A promises growth; C promises a future the reader can join; B explains a design choice.'],
['Only we can say it',20,2,5,5,'Any copy-trading venue could claim A; B and C describe how EarnDuel is built.'],
['Memorable and repeatable',10,4,2,4,'A fits a bio; C’s first sentence is quotable on its own; B is 23 words.'],
['Product can prove it',10,4,5,4,'A: clips and copy links grow audiences. C is a forecast, backed by copy-first adoption.'],
['On brand',10,2,3,3,'None uses the fight-night voice; B and C keep the trade as the action.']
];
const frT=i=>FR.reduce((a,r)=>a+r[1]*r[i],0)/5;
const frC=(r,i)=>`<td class="mono"${r[i]===Math.max(r[2],r[3],r[4])?' style="color:var(--long);font-weight:600"':''}>${r[i]}</td>`;
$('#fr-body').innerHTML=FR.map(r=>`<tr><td class="term">${r[0]}</td><td class="mono">${r[1]}</td>${frC(r,2)}${frC(r,3)}${frC(r,4)}<td class="muted">${esc(r[5])}</td></tr>`).join('')+`<tr><td class="term">Weighted score</td><td class="mono">100</td><td class="mono"><b>${frT(2)}</b></td><td class="mono"><b>${frT(3)}</b></td><td class="mono"><b>${frT(4)}</b></td><td class="muted">A leads; C is the supporting line; B is retired.</td></tr>`;

/* ---------------- decisions ---------------- */
const DL=[
['28 Sep · 15:55','Onboarding','Every seat passes one seat check before it counts: sign in, photo, camera, microphone, rules, account, the same in every format; only the account step changes. One EarnDuel ID per person through Privy; venue accounts are links; full KYC only before payouts (R140–R147).','The stream needs every player on camera and on mic; one identity keeps a player’s record whole across EarnDuel’s formats and every venue; KYC where money moves keeps sign-up light.'],
['28 Sep · 15:25','Business model','Creators pay a subscription for the outcome (Starter $29, Pro $99, Studio $299 a month); venues pay $4,900 a month for a weekly show or $1,500 a pilot. Every plan sits at a tenth of the market or less; players never pay to enter.','A creator buys a result, not a tool stack; automation keeps the cost to serve at compute, so the price can undercut the market by an order of magnitude and still make money.'],
['28 Sep · 15:05','Formats','The third format is called Venues on screen (Reveal stays Reveal). The partner integration standard keeps the name Venue Canvas.','Short names for the Format wheel; the technical name stays where developers read it.'],
['28 Sep · 14:40','Strategy','“If Bloomberg were an exchange” added to the Overview and the Pitch, with a rubric ranking 19 listed and onchain venues and the EarnDuel coefficient κ.','It is the question that made EarnDuel: owning the audience first is what makes a venue valuable.'],
['28 Sep · 14:35','Sponsorship','A Paid show has a prize pot from $5K to $50K, escrowed onchain in USDC before the bell, paid by score, never by chance (R128–R134).','A prize is the story on air; escrow keeps EarnDuel out of custody; free entry and no draws keep it a skill contest.'],
['28 Sep · 14:20','Venues','The venue brings its app and its logo; EarnDuel brings every overlay. The venue’s own look inside the canvas is a paid plan (R125–R126).','The overlays are what make EarnDuel recognisable; the native look is worth paying for.'],
['23:58','Go live','Step 1 adds Start (Instant or Scheduled) and Sponsorship (Off, Free or Paid). Only Paid has a funding gate; Off skips steps 2–3; Instant with Paid waits for the minimum.','Lets games run as fast as possible or unsponsored, while funded IRL shows keep the gate.'],
['23:47','Go live','Go live becomes four steps (Show, Partners, Sponsorship, Pre-flight) with a clickable step rail; pre-flight moves to its own final step. Replaces the three tabs.','The setup has a real order, and pre-flight checks the later steps; the rail stays open because offers take days to be paid.'],
['19:15','Pitch','Promise shortened to “Grow your trading audience with EarnDuel.”','“Social” was redundant with “audience”, read as exchange jargon, and repeated the supporting line; the shorter line speaks to every trading creator.'],
['18:36','Pitch','Offer line reworded to “Just stream your trades, we’ll do the rest.”','One action instead of two; “your” pairs with the promise and says the trading they already do is the content.'],
['17:42','Pitch','“Just trade and stream. We’ll do the rest.” is the offer line: subhead under the promise, sign-up and onboarding, creator ads and the product slide.','It turns “production is inside the product” into what the creator does and doesn’t have to do; it completes a three-line message house.'],
['15:33','Pitch','Supporting line: “Tomorrow’s trading desk is social. People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.” It replaces the old thesis and becomes the pitch headline.','Adds why now to why us; scores 75 vs 63 for the old thesis while keeping the differentiation.'],
['15:26','Pitch','“Grow your social trading audience with EarnDuel.” leads the Overview and the deck; the content-first thesis stays underneath as the proof.','Scored 78 vs 63 for a crowd, but the thesis is the only line competitors cannot copy, so the two work as promise and proof.'],
['14:39','Process','The handbook is updated with every Figma change.','Keeps the handoff doc and the design file in step.'],
['14:39','Thumbnails','Every clip ships with auto-generated thumbnails: eight event archetypes in 16:9, 1:1, 9:16 and 4:5, three variants each.','Thumbnails decide clicks where clips are watched; faces, one number and few words win.'],
['13:40','Handbook','Handbook uses the primary Curl Clasp · Mono ink mark and gains a Design system tab; inventory re-taken from Figma.','The header showed an old stand-in mark; the inventory had gaps and one mislabelled node.'],
['06:23','Go live','Offer prices are editable until accepted; accepted and paid prices lock.','Price follows pulling power; partners need certainty once they agree.'],
['06:23','Go live','Go live has three tabs: Show, Partners, Sponsorship, with live badges and a header funding bar.','Partner and sponsorship views were only reachable from buried buttons.'],
['06:05','Funding','Sponsorship offers work like invites; paid funding must reach the minimum before Go live.','IRL seats cost real money; the show should not start unfunded.'],
['05:59','Partners','Partners register and upload once to a library, then get assigned per show.','Avoids re-uploading assets before every show.'],
['05:52','Go live','Go live is a production pre-flight built from our own components.','The first version copied the reference layout instead of our system.'],
['05:27','Producer','Overlays are controlled by a cryptex (wheel) picker per layer.','Compact, works without looking, maps to hardware dials.'],
['05:24','Producer','V4.2 simplified: layer icons in the bottom nav; graphics deck removed.','The first V4.2 added too many controls.'],
['05:19','Producer','Regime and Shape removed from the dock.','They controlled nothing on air.'],
['05:15','Spectator','Spectator V2.1 keeps everything above the fold in a tabbed rail.','The below-fold row was invisible while watching and duplicated the rail.'],
['04:54','Brand','Mono ink lime badge is the primary mark everywhere.','Holds on any background; founder’s preferred look.'],
['04:50','Brand','The mark carries its own contrast (ink seam and keyline).','Lime and white are almost the same brightness (1.15:1).'],
['04:43','Producer','Sources bar restored as an always-visible camera switcher.','Choosing who is on screen is the director’s core job.'],
['04:25','Brand','Curl Clasp replaces Clasp.','Removes the straight palm edge; fluid seam; scored 96.'],
['03:40','Clips','Five clip formats at full export size: 16:9, 4:5, 9:16, 1:1, watch.','Landscape and 4:5 were missing.'],
['03:33','Watch','Watch designed with complications, faces, Always On and a crown copy flow.','The first watch glance was a shrunken phone card.'],
['03:26','Production','Motion is producer-selectable: presets, three speed modes, per-graphic override.','The product is the video; motion must be directed.'],
['03:19','Producer','Producer V4 added: score leaderboard, copy lower third, integrity, sponsors.','The stream is the content layer of the playbook.'],
['03:07','Social','Copy V2 uses pooled orders: same order, same price.','V1 filled copiers after the leader, making them exit liquidity.'],
['03:07','Social','Rank by EarnDuel Score, not P&L; drawdown shown next to return.','Raw P&L rewards gambling.'],
['02:58','Room','Card preview and Watch removed from the expanded row.','Non-actionable buttons and duplicate controls.'],
['02:54','Copy','Follow and Copy are separate actions.','Follow is free and social; Copy is money and needs consent.'],
['02:54','Broadcast','Partner markets replace markets on the strip.','The live tape already tells the contest story; partners pay.'],
['02:45','Room','Room panel and leaderboard merged into one accordion.','They showed the same people twice.'],
['02:09','IRL','Boarding pass designed at print size with digital versions.','One design for email, wallet, social and print.']
];
$('#d-body').innerHTML=DL.map(d=>`<tr><td class="mono">${d[0]}</td><td><span class="tag">${esc(d[1])}</span></td><td>${esc(d[2])}</td><td class="muted">${esc(d[3])}</td></tr>`).join('');
