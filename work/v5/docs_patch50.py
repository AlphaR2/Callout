import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
st = 'Proposed · Overlay Sequencing §14 (2 Oct)'
R = [('R248','The stage grid.','The program has four layouts, Quad (four 2:3 camera tiles), Split (16:9 content beside a 2:3 camera, R212 geometry), Full (the whole stage) and Solo (one 2:3 camera between two panels), made of fixed zones with the same top band (scorebug SB, alert rail AL, brand bug BUG) and foot (STRIP). Every overlay declares its zone and is clipped to it; nothing is positioned against the frame. The recording draws from the same zone map (R157). Zone sizes: Overlay Sequencing §14.'),
('R249','A camera is never covered.','Inside a camera zone only that person\'s nameplate (NP) and tag (TAG) may appear. An alert, a lower third or a moment that needs space goes to its own zone or waits.'),
('R250','The layout is part of the rundown.','The brain picks a layout for every segment and every cut; the traffic rules count per zone (one graphic per zone at a time). Changing layout is a cut, with the same dwell rules (R189).')]
rb = open(P('rb_v2.html')).read()
if 'R248</b>' not in rb:
    i = rb.index('    <tr><td><b>R247</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % (a, b, c, st) for a, b, c in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
k = '8 players about 1 h 20 min.</p>'
if 'Stage grid (2 Oct' not in ho:
    ho = ho.replace(k, k + '\n<p><b>Stage grid (2 Oct; R248–R250 proposed).</b> From the founder\'s reference frames (four 2:3 players with nameplates; a 16:9 panel beside a 2:3 camera; a full-width lineup), Overlay Sequencing gains §14: four layouts (Quad, Split, Full, Solo) drawn with the EarnDuel kit, a zone table (SB 600×96, AL 880×96, BUG 272×96, T1–T4 430×645, NP 104 px, C 1280×720 with C-L3, CAM 480×720, F 1792×720, P-L/P-R 624×720, STRIP 1792×96 at 1920×1080), the segment-to-layout map, and a containment check. Build: Live Rooms P5; the layouts go into Figma as frames first.</p>', 1)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R248'" not in b:
    i = b.index("('R247', 'Venues are proved on a sandbox first')"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R248', 'The stage grid'), ('R249', 'A camera is never covered'), ('R250', 'The layout is part of the rundown')]]\n" + b[j:]
    b = b.replace("R232–R247: Fours,", "R232–R250: Fours,", 1)
open(P('build_docs.py'), 'w').write(b)
ap = open(P('ap_body.html')).read()
if 'stage grid' not in ap:
    a = '<p><b>Reveal shelved (batch 44, proposed R245).</b>'
    ap = ap.replace(a, '<p><b>The stage grid (proposed R248–R250).</b> The director now chooses a layout as well as a source: Quad (four 2:3 cameras) while a heat trades, Split (16:9 content beside a 2:3 camera) for screens, results and breaks, Full for the lineup and bracket, Solo for one trader. Every cue names its zone, the traffic controller counts graphics per zone, and nothing is drawn over a camera except that person\'s nameplate and tag. See Overlay Sequencing §14.</p>\n' + a, 1)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
