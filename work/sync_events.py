import re
def ed(f,pairs):
    s=open(f).read()
    for a,b in pairs:
        assert a in s,(f,a[:60]); s=s.replace(a,b,1)
    open(f,'w').write(s)
EV='four event layouts picked by an event: Duel (two cameras either side of a head-to-head, for the cut-line fight and final rivalries), Bell (four small tiles around the countdown, at each start and bell), Spotlight (one trader large with the race bar and the rest of the field, on a lead change, big fill or surge) and Walk-in (the heat card above four tiles turning READY, at each heat’s doors)'
ed('live-rooms.src.html',[
 ('four layouts (Quad, Split, Full, Solo) of fixed zones; every overlay clipped to its zone; cameras never covered; the brain picks the layout per segment;','eight layouts of fixed zones, four base (Quad, Split, Full, Solo) picked by segment and four event layouts (Duel, Bell, Spotlight, Walk-in) picked by an event; every overlay clipped to its zone; cameras never covered;'),
 ('<td>Four layouts (Quad, Split, Full, Solo) of fixed zones with the same top and bottom bands.','<td>Eight layouts of fixed zones with the same top and bottom bands: Quad, Split, Full and Solo by segment; Duel, Bell, Spotlight and Walk-in by event.'),
])
p=open('live-rooms.prompt.md').read()
p=p.replace('the four layouts Quad (four 2:3 tiles), Split (16:9 content + 2:3 camera, R212 geometry), Full and Solo,','the eight layouts: four base layouts Quad (four 2:3 tiles), Split (16:9 content + 2:3 camera, R212 geometry), Full and Solo, chosen per segment, and '+EV+', chosen when the event fires and held under the cut dwell rules (R189),',1)
p=p.replace('The four layouts already exist in Figma','All eight layouts already exist in Figma',1)
assert 'eight layouts' in p and 'All eight layouts' in p
open('live-rooms.prompt.md','w').write(p)
ed('v5/rb_v2.html',[('Solo (one 2:3 camera between two panels), made of fixed zones','Solo (one 2:3 camera between two panels), chosen per segment, plus '+EV+'; all made of fixed zones'),('The program has four layouts,','The program has eight layouts: four base layouts,')])
ed('v5/ho_v2.html',[('Overlay Sequencing §14 now shows the Figma exports. Build: Live Rooms P5.</p>','Overlay Sequencing §14 now shows the Figma exports. <b>Event layouts (2 Oct):</b> four more frames on B8, for moments the base four did not cover: Duel (CAM-A and CAM-B 480×720 either side of C-MID 768×720 with the H2H comparison and race bar; the cut-line fight in the last 5 minutes and final rivalries), Bell (S1–S4 256×384 tiles around CD 720×720, Countdown 3-2-1; each start and bell), Spotlight (CAM 480×720, RB race bar 1280×160, T-ROW three 344×516 tiles; lead change, big fill, surge, 8–20 s) and Walk-in (TITLE 1792×340 Round title, W-ROW four 237×356 tiles tagged READY; each heat’s doors). Same bands, same components; zone table, segment map and R248 updated to eight layouts. Build: Live Rooms P5.</p>')])
ed('v5/ap_body.html',[('Solo for one trader. Every cue names its zone,','Solo for one trader. Events can cut to four more: Duel when 2nd and 3rd fight for the cut line or two finalists separate, Bell for each start and closing bell, Spotlight on a lead change, big fill or surge (8–20 s, then back to Quad), and Walk-in at each heat’s doors until all four are READY. Every cue names its zone,')])
print('ok')
