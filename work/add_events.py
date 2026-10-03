import base64,io
from PIL import Image
T='/root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-'
def b64(f):
    im=Image.open(T+f+'.png').convert('RGB'); bio=io.BytesIO(); im.save(bio,'JPEG',quality=82); return base64.b64encode(bio.getvalue()).decode()
L=[
('DUEL','Two traders · cameras either side of a head-to-head','The last 5 minutes when 2nd and 3rd are close, and every final rivalry.','1790971822420-owfks2','1790971844493-fzkyc3',
 'Duel: Dara and Ben on either side of the H2H comparison and race bar',
 ['<b>Used for</b>The cut-line fight in a heat’s last 5 minutes (2nd vs 3rd within the gap set in the drum), a semi or final where two players separate from the field.',
  '<b>Zones</b>CAM-A (x 64) and CAM-B (x 1376), 480 × 720 each, in the players’ corner colours · C-MID x 576, 768 × 720: the H2H comparison above, the race bar at its foot.',
  '<b>Overlays</b>AL carries the N2 Cut Line alert with the clock; each camera has only its own NP and TAG (THROUGH, CUT LINE).',
  '<b>Length</b>Held while the gap stays under the threshold; drops back to Quad when a third player comes within it, or at the bell.']),
('BELL','The countdown · four small tiles around a 3-2-1','The 10 seconds before a heat starts, and the bell at its end.','1790971824124-37lck6','1790971846566-phwshv',
 'Bell: four small tiles around the HEAT 2 STARTS IN countdown',
 ['<b>Used for</b>The start of every heat (3-2-1, GO) and the closing bell (TIME).',
  '<b>Zones</b>S1–S4 small tiles 256 × 384 (x 64, 332, 1332, 1600; y 348) · CD the countdown, x 600, 720 × 720.',
  '<b>Overlays</b>TAG shows seeds before the start, final rank at the bell; NP shows $0 before the start. AL stays quiet so the countdown is the only moving thing.',
  '<b>Length</b>10 s at the start, 5 s at the bell, then Quad (start) or Split · Results (bell).']),
('SPOTLIGHT','One trader large · the race and the rest of the field','A lead change, a big fill, a surge: one player’s moment with the field still on screen.','1790971825097-wd2kub','1790971847327-psc5up',
 'Spotlight: Kofi large with the race bar and three tiles for the rest of the heat',
 ['<b>Used for</b>NEW LEADER, a big fill, a three-trade surge, a comeback through the cut line. Unlike Solo, the heat keeps running on screen.',
  '<b>Zones</b>CAM x 64, 480 × 720 · RB race bar x 576, y 180, 1280 × 160 · T-ROW x 576, y 364, 1280 × 516 holding three 344 × 516 tiles.',
  '<b>Overlays</b>AL carries the alert that caused the cut (Lead change, Big fill); RB shows the leader against 2nd; TAG on every tile.',
  '<b>Length</b>8–20 s like any cut (R189), then back to Quad.']),
('WALK-IN','The heat card · title above four ready tiles','Doors for each heat: who is in it, the venue, the format and the length.','1790971825910-26bl34','1790971848743-3h7dyk',
 'Walk-in: the HEAT 2 round title above four tiles tagged READY',
 ['<b>Used for</b>The minute before each heat opens, after the break; the semi-finals and final get it too.',
  '<b>Zones</b>TITLE x 64, y 180, 1792 × 340 (the Round title with heat, field, cut, length, venue, format) · W-ROW x 64, y 544, 1792 × 356 holding four 237 × 356 tiles.',
  '<b>Overlays</b>TAG shows seed and READY once each player’s check-in passes; NP shows record and $0. SB reads DOORS OPEN; AL quiet.',
  '<b>Length</b>Until all four are READY and the host hands over, then Bell.']),
]
h='\n<h3 class="acc-g">Event layouts</h3>\n<p>Four more layouts for moments the first six didn’t cover. They use the same bands and the same components; only the stage is cut differently. Each is chosen by an event, not by the segment.</p>\n'
for code,nm,jb,g,c,alt,dl in L:
    h+=f'''
<details class="acc sgacc"><summary><span class="lay">{code}</span><span class="nm">{nm}</span><span class="jb">{jb}</span><span class="pill new">NEW</span><span class="chev" aria-hidden="true"></span></summary><div class="accb sg">
<div class="sgv fig"><img class="g" alt="{alt}, with zone guides" src="data:image/jpeg;base64,{b64(g)}"><img class="c" alt="{alt}" src="data:image/jpeg;base64,{b64(c)}"></div>
<dl class="sgk">
'''+''.join(f'<div>{d}</div>\n' for d in dl)+'</dl></div></details>\n'
s=open('sg_section.html').read()
assert 'Event layouts' not in s
s=s.replace('\n<h3>How the brain uses the grid',h+'\n<h3>How the brain uses the grid',1)
s=s.replace('<h3 class="acc-g">The four layouts','<h3 class="acc-g">The base layouts',1)
s=s.replace('The frame has four layouts, each made of named zones.','The frame has a set of layouts, each made of named zones: four base layouts (Quad, Split, Full, Solo, six views) and four event layouts (Duel, Bell, Spotlight, Walk-in).',1)
z='''<tr><td><b>CAM-A, CAM-B</b> duel cameras (Duel)</td><td>x 64 and x 1376, y 180 · 480 × 720</td><td>One player each, in their corner colour, with NP and TAG</td><td>Any other graphic</td></tr>
<tr><td><b>C-MID</b> duel centre (Duel)</td><td>x 576, y 180 · 768 × 720</td><td>H2H comparison, race bar between the two</td><td>A camera</td></tr>
<tr><td><b>S1–S4</b> small tiles (Bell)</td><td>x 64, 332, 1332, 1600; y 348 · 256 × 384</td><td>The camera tile at 0.6 scale with NP and TAG</td><td>Any other graphic</td></tr>
<tr><td><b>CD</b> countdown (Bell)</td><td>x 600, y 180 · 720 × 720</td><td>Countdown 3-2-1, GO, TIME</td><td>Anything else</td></tr>
<tr><td><b>RB</b> race band (Spotlight)</td><td>x 576, y 180 · 1280 × 160</td><td>Race bar, leader against 2nd</td><td>Alerts (they stay in AL)</td></tr>
<tr><td><b>T-ROW</b> field row (Spotlight)</td><td>x 576, y 364 · 1280 × 516</td><td>Three camera tiles 344 × 516</td><td>Any other graphic</td></tr>
<tr><td><b>TITLE</b> heat card (Walk-in)</td><td>x 64, y 180 · 1792 × 340</td><td>Round title: heat, field, cut, length, venue, format</td><td>A camera</td></tr>
<tr><td><b>W-ROW</b> ready row (Walk-in)</td><td>x 64, y 544 · 1792 × 356</td><td>Four camera tiles 237 × 356, tagged READY</td><td>Any other graphic</td></tr>
<tr><td><b>STRIP</b> foot</td>'''
s=s.replace('<tr><td><b>STRIP</b> foot</td>',z,1)
s=s.replace('<tr><td>Doors and pre-show</td>','<tr><td>Doors for each heat</td><td>Walk-in</td><td>TITLE: the heat card · W-ROW: four tiles turning READY · SB: DOORS OPEN</td></tr>\n<tr><td>Heat start and closing bell</td><td>Bell</td><td>CD: 3-2-1, GO or TIME · S1–S4: seeds, then final ranks · AL quiet</td></tr>\n<tr><td>Lead change, big fill, surge (event)</td><td>Spotlight, 8–20 s</td><td>CAM: the player · RB: leader vs 2nd · T-ROW: the rest · AL: the alert</td></tr>\n<tr><td>Cut-line fight in the last 5 minutes, final rivalry (event)</td><td>Duel</td><td>CAM-A, CAM-B: 2nd and 3rd · C-MID: H2H and race bar · AL: N2 Cut Line</td></tr>\n<tr><td>Doors and pre-show</td>',1)
s=s.replace('The program has four layouts (Quad, Split, Full, Solo) made of fixed zones','The program has eight layouts made of fixed zones: four base layouts picked by segment (Quad, Split, Full, Solo) and four event layouts picked by an event (Duel, Bell, Spotlight, Walk-in)',1)
assert s.count('Event layouts')==1 and 'eight layouts' in s
open('sg_section.html','w').write(s)
