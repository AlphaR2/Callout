import base64, io, re
from PIL import Image
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
def img(name):
    im=Image.open(S+'ovshots/'+name+'.png').convert('RGB'); w,h=im.size; im=im.crop((4,4,w-4,h-4)).resize((1120,630), Image.LANCZOS)
    b=io.BytesIO(); im.save(b,'JPEG',quality=82,optimize=True,progressive=True); return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
# (shot, layer, name, job, when (cue / storyline), status, brain note)
OK,SQ,UN='<span class="pill ok">SEEN</span>','<span class="pill am">SQUEEZED</span>','<span class="pill no">UNUSED</span>'
G=[('L1 · L2 · always-on and standing graphics',[
 ('L12_bug','L1','Bug','The brand and the show state: LIVE, BREAK or HELD.','Goes up at go-live (C1) and stays for the whole show.',OK,'Unchanged.'),
 ('L12_sb','L2','Scorebug','The clock, the round and the top two with their P&amp;L. It is the anchor every other graphic sits around.','Up from go-live (C1/C4) to the result.',OK,'Adds the streak tag (N7).'),
 ('L12_tk','L2','Tape strip','The running feed: every seat’s actions on the card, crawling.','Up from the first bell (C4).',OK,'Carries the play-by-play for small beats that don’t earn a lower third.'),
 ('L12_ms','L2','Markets strip','Prices of the show’s instruments.','Pre-show and breaks.',SQ,'Used when the market is the story (regime changes).'),
 ('L12_pt','L2','Partners strip','The partners with their logos and markets.','Breaks, when sponsorship is on (C19).',OK,'Breaks only; never over a beat.'),
 ('L12_ps','L2','Partners strip (slim)','A quieter partners strip for the pre-show.','Pre-show with sponsorship on.',SQ,'Pre-show.'),
 ('L12_lb','L3','Leaderboard sidebar','The whole board with sparklines and who is copying whom.','Break (C19) and the quiet rotation.',SQ,'Must fit in every break’s rundown; the quiet rotation at build tension.'),
 ('L12_sh','L3','Final shape','How the field is positioned: balance, short, long.','Quiet rotation.',UN,'Colour for the market storyline.'),
 ('L12_rg','L3','Regime card','The market’s current regime.','When the regime changes (C25).',SQ,'The market storyline.'),
 ('L12_xp','L3','Split poll','The crowd’s pick, beside the picture.','Mid-round quiet (C20).',SQ,'The quiet rotation, once a round.'),
 ('L12_xc','L3','Split caller','The caller’s read, beside the picture.','When a caller reads (C23), Reveal only.',OK,'Unchanged.'),
 ('L12_xr','L3','Split race bar','The two seats either side of the cut, as a tug of war.','The bubble.',SQ,'The BUBBLE storyline in the last 5 minutes.')]),
('L3 · lower thirds · who and what',[
 ('L3_trader','L3','Trader','Introduces who is on air: name, seed, record, P&amp;L.','After a lead change (C12) or a comeback (C27).',SQ,'After every event cut to a new seat.'),
 ('L3_trade','L3','Trade alert','What the seat on air just did, with its size.','A fill by the seat on air (C8).',SQ,'Play-by-play for a fill.'),
 ('L3_market','L3','Market','The instrument and its price.','A new card (C5) or the quiet rotation.',OK,'Round open, once per instrument.'),
 ('L3_stat','L3','Stat','One number about the seat on air.','Quiet rotation.',SQ,'Colour: a stat that explains the moment.'),
 ('L3_proof','L3','Proof','Verified record and copy count: why this trader is trusted.','Not called by the director today.',UN,'The trader intro in the pre-show, and after an upset.'),
 ('L3_copy','L3','Copy CTA','The copy promise: same price, capped, with the QR code.','A copy wave (C16), Reveal.',OK,'Once per seat every 3 minutes.'),
 ('L3_racebar','L3','Race bar','Two seats in a tug of war.','A close finish at the cut (C15).',SQ,'Bubble and rivalry.'),
 ('L3_poll','L3','Poll','The crowd’s pick.','The break (C20) and the quiet rotation.',SQ,'Break rundown, time permitting.'),
 ('L3_upnext','L3','Up next','What comes after this segment, with the clock.','The last minute (C17).',SQ,'Last 5 minutes and the break.'),
 ('L3_host','L3','Host','The host’s name card.','Not called by the director today.',UN,'Pre-show and the break, on the host camera.'),
 ('L3_caller','L3','Caller','The caller of the card on the line.','A caller reading (C23), Reveal.',OK,'Unchanged.')]),
('L4 · moments · the big pictures',[
 ('L4_soon','L4','Starting soon','The pre-show card with the LED clock to the first bell.','Pre-show (scene 1).',OK,'Pre-show, when more than 60 s remain.'),
 ('L4_lineup','L4','Lineup · the field','Everyone in the round, seeded.','Walk-out (C1) and round titles with 4 or more seats (C2).',OK,'The opener.'),
 ('L4_versus','L4','Versus','Two seats, head to head.','The opener with 2 seats.',OK,'The opener.'),
 ('L4_threeway','L4','Three-way','Three seats.','The opener with 3 seats.',OK,'The opener.'),
 ('L4_battle','L4','Battle card','A single seat’s card.','The solo opener.',OK,'The solo opener.'),
 ('L4_round','L4','Round title','The round’s name and format.','Before each round (C2).',OK,'Reserved from the bell.'),
 ('L4_countdown','L4','Countdown 3-2-1-TRADE','The bell.','3 s before each round (C3).',OK,'Always. Drawn natively in the recording (R196).'),
 ('L4_h2h','L4','Head-to-head','Two seats compared stat by stat.','Quiet rotation only.',UN,'The RIVALRY storyline.'),
 ('L4_race','L4','P&amp;L race','Everyone’s P&amp;L over the round.','Quiet rotation after half-time.',UN,'Colour in the second half.'),
 ('L4_results','L4','Round results','Who went through and who went home, with the round winner.','The bell (C18).',SQ,'Must-air at every bell, redesigned as N6.'),
 ('L4_bracket','L4','Bracket','The path to the final.','Pre-show reveal and the bell (C18), 4 or more seats.',SQ,'Must-air at the bell.'),
 ('L4_tor','L4','Trade of the round','The best trade of the round, charted.','The break (C19).',SQ,'Break rundown.'),
 ('L4_clip','L4','Replay','The round’s best moment, replayed with its copy count.','The break (C19).',SQ,'Break rundown, first to drop when short.'),
 ('L4_breakcard','L4','Break card','The break: clock, trade of the round, board, up next.','Break (scene 8).',SQ,'The break’s home picture.'),
 ('L4_recap','L4','Recap','The show in numbers.','The result (C21).',OK,'Result.'),
 ('L4_podium','L4','Podium','The top three.','The result (C21).',OK,'Result.'),
 ('L4_champion','L4','Champion · belt holder','The winner.','The result (C21), stays up.',OK,'Result.')]),
('L5 · alerts · the beats',[
 ('L5_lead','L5','New leader','A new #1.','A lead change held for 3 ticks (C12).',OK,'LEADER storyline, then the trader lower third.'),
 ('L5_fill','L5','Big fill','A big winning close.','A large fill (C9).',OK,'BIG FILL, with a cut to the seat.'),
 ('L5_stop','L5','Stopped out','A big losing close.','A stop (C10).',OK,'BIG FILL, never mocking.'),
 ('L5_combo','L5','Combo','Winners in a row.','A combo (C11).',OK,'Joins the STREAK storyline.'),
 ('L5_out','L5','Tapped out','A seat hits the 15% cap.','A tap-out (C14).',OK,'DANGER, P0.'),
 ('L5_time','L5','TIME','The bell.','Round end (C18).',OK,'First beat at every bell.'),
 ('L5_torn','L5','Card torn','The flip: the card and how the room split.','The flip (C7), Reveal.',OK,'Unchanged.')])]
parts=[]
for title, items in G:
    parts.append('<h3 class="acc-g">%s</h3>' % title)
    for shot,layer,name,job,when,status,brain in items:
        parts.append('<details class="acc"><summary><span class="lay">%s</span><span class="nm">%s</span><span class="jb">%s</span>%s<span class="chev" aria-hidden="true"></span></summary><div class="accb"><img loading="lazy" src="%s" alt="%s as it airs on the EarnDuel program" width="1120" height="630"><dl><dt>Its job</dt><dd>%s</dd><dt>When it airs today</dt><dd>%s</dd><dt>With the brain</dt><dd>%s</dd></dl></div></details>' % (layer,name,job,status,img(shot),re.sub('&amp;','and',name),job,when,brain))
open(S+'acc.html','w').write('\n'.join(parts)); print(len('\n'.join(parts)))
