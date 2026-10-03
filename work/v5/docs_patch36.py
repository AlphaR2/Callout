import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R213', 'The split never flickers: style rules place it, not a timer.', 'The first split moved the tiles from a 200 ms timer and took the split off whenever V6 re-rendered the program (a cut puts in a new screen element; the camera tile is rebuilt as its feed changes). Between ticks the old camera box showed over the screen, then the split returned: a flicker on screen and in a take recorded by element capture, and the 2:3 camera seen over the 16:9 screen. Now CSS rules decide when the split applies and where each tile sits; the script only measures the program and writes the tile sizes as CSS variables when the size changes. A new element is in its tile in the same task it is inserted. Checked: 0 overlapping frames and 0 jumps over 6 s of frames; a freshly inserted screen and a rebuilt camera tile read 837 × 471 beside 314 × 471 before any timer runs; no inline position on any tile.', 'Built · V7 (R213 check)')]
rb = open(P('rb_v2.html')).read()
if 'R213</b>' not in rb:
    i = rb.index('    <tr><td><b>R212</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.4 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.4 update · the flicker, again, and why (R213).</b> The founder’s V7 test flickered and showed the trader’s camera over the screen. Cause: <code>ed-split.js</code> placed the tiles with inline styles from a 200 ms timer and cleared them whenever the camera tile or the program was re-rendered, so V6’s camera box showed for up to 200 ms at a time. Fix: <code>ed-split.css</code> now places both tiles with rules keyed on V6’s own state (<code>#program.on</code>, <code>#v2pip:not([hidden])</code>, not <code>data-src=camera|camslate</code>, not <code>body.nopip</code>), sizes come from CSS variables written by a ResizeObserver. Lesson for every future layout change in V7: never place broadcast elements from a timer; let style rules do it so the first frame is already right.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R213'" not in b:
    b = b.replace("<li><b>Batch 33 · the split tile.</b>", "<li><b>Batch 34 · no flicker.</b> The split is placed by style rules, never a timer (R213).</li>\n<li><b>Batch 33 · the split tile.</b>", 1)
    i = b.index("('R212', 'The split tile')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R213', 'The split never flickers')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
