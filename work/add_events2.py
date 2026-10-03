import base64,io
from PIL import Image
T='/root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-'
def b64(f):
    im=Image.open(T+f+'.png').convert('RGB'); bio=io.BytesIO(); im.save(bio,'JPEG',quality=82); return base64.b64encode(bio.getvalue()).decode()
L=[
('TAPPED OUT','One player out · the grid holds','A player hits the loss limit mid-heat; the other three keep trading in place.','1790972545685-omg4j5','1790972531433-f1vcrm',
 'Tapped out: Taro’s tile greyed with a TAPPED OUT card, three players still trading',
 ['<b>Used for</b>A player tapping out (loss limit) before the bell. It is the Quad, changed in one tile, so nothing moves.',
  '<b>Zones</b>The Quad zones. T-OUT is the tapped-out tile’s state: a 72% dim over the camera, a card centred on it (TAPPED OUT, the time, final P&amp;L), TAG reads TAPPED OUT in the short colour, NP P&amp;L frozen.',
  '<b>Overlays</b>AL runs the Tapped out alert once (R74). The tile stays on screen, greyed, until the bell; it is not removed or resized.',
  '<b>Why not cut away</b>Removing the tile would reflow three cameras mid-heat. Keeping the grid still is the point.']),
('HOLD','Technical hold · a player’s feed drops','A camera drops mid-heat; trading and the clock go on.','1790972547637-24j2zs','1790972533115-3syhwy',
 'Technical hold: Mira’s tile dimmed with a reconnect card and timer',
 ['<b>Used for</b>One player’s camera or stream dropping. (A venue or whole-show failure is the separate HELD state on the bug.)',
  '<b>Zones</b>The Quad zones. T-HOLD is the tile’s state: the last frame dimmed, a card with FEED LOST, Reconnecting and a count-up timer; TAG reads HOLD in amber; NP P&amp;L stays live from the venue, not the camera.',
  '<b>Overlays</b>AL carries the TECHNICAL HOLD alert with the same timer. The heat clock does not stop for one feed.',
  '<b>Timing</b>At 1:00 the tile swaps to the player’s Trader Focus card (N1) until the camera returns; the card returns to the camera at once when it does.']),
('CALLER DESK','The break · host, two players and a caller','The break between heats: the host talks to the two who went through and takes a caller.','1790972549810-tk15vs','1790972534811-rtbuj9',
 'Caller desk: host camera, two guest tiles, a caller lower third and the replay desk',
 ['<b>Used for</b>The break after a heat, while the next heat’s players check in; also the break before the final.',
  '<b>Zones</b>CAM x 64, 480 × 720 (the host, with HOST tag and the back-in time) · G1, G2 x 568 and 912, y 180, 320 × 480 (the two through) · CALL x 568, y 684, 664 × 216 (the Caller lower third) · DESK x 1256, y 180, 600 × 720 (Trade of the heat, the heat’s P&amp;L race, Up next).',
  '<b>Overlays</b>AL quiet; BUG reads BREAK; SB counts down to the next heat.',
  '<b>Length</b>The break (D10: 5 minutes); hands over to Walk-in for the next heat.']),
]
h='\n<h3 class="acc-g">Incident and desk layouts</h3>\n<p>Three more for things that go wrong or slow down: a player tapping out, a feed dropping, and the break. The first two are the Quad with one tile changed, so the grid never jumps; the third is its own stage.</p>\n'
for code,nm,jb,g,c,alt,dl in L:
    h+=f'''
<details class="acc sgacc"><summary><span class="lay">{code}</span><span class="nm">{nm}</span><span class="jb">{jb}</span><span class="pill new">NEW</span><span class="chev" aria-hidden="true"></span></summary><div class="accb sg">
<div class="sgv fig"><img class="g" alt="{alt}, with zone guides" src="data:image/jpeg;base64,{b64(g)}"><img class="c" alt="{alt}" src="data:image/jpeg;base64,{b64(c)}"></div>
<dl class="sgk">
'''+''.join(f'<div>{d}</div>\n' for d in dl)+'</dl></div></details>\n'
s=open('sg_section.html').read()
assert 'Incident and desk layouts' not in s
s=s.replace('\n<h3>How the brain uses the grid',h+'\n<h3>How the brain uses the grid',1)
s=s.replace('and four event layouts (Duel, Bell, Spotlight, Walk-in).','four event layouts (Duel, Bell, Spotlight, Walk-in) and three incident and desk layouts (Tapped out, Technical hold, Caller desk).',1)
z='''<tr><td><b>T-OUT, T-HOLD</b> tile states (Quad)</td><td>inside a T zone, over the camera, above NP</td><td>That player’s own state card: TAPPED OUT with final P&amp;L, or FEED LOST with the reconnect timer</td><td>Another player’s data; moving or resizing the tile</td></tr>
<tr><td><b>G1, G2</b> guest tiles (Caller desk)</td><td>x 568 and 912, y 180 · 320 × 480</td><td>The camera tile at 0.74 scale with NP and TAG</td><td>Any other graphic</td></tr>
<tr><td><b>CALL</b> caller line (Caller desk)</td><td>x 568, y 684 · 664 × 216</td><td>L3 caller: handle and question</td><td>A camera</td></tr>
<tr><td><b>DESK</b> replay desk (Caller desk)</td><td>x 1256, y 180 · 600 × 720</td><td>Trade of the heat, P&amp;L race, up next, stacked</td><td>A camera</td></tr>
<tr><td><b>STRIP</b> foot</td>'''
assert s.count('<tr><td><b>STRIP</b> foot</td>')==1
s=s.replace('<tr><td><b>STRIP</b> foot</td>',z,1)
s=s.replace('<tr><td>Doors and pre-show</td>','<tr><td>A player taps out (event)</td><td>Quad with T-OUT</td><td>That tile greyed with its card to the bell · AL: Tapped out once</td></tr>\n<tr><td>A player’s feed drops (event)</td><td>Quad with T-HOLD</td><td>Last frame dimmed, reconnect timer · AL: TECHNICAL HOLD · Trader Focus card at 1:00</td></tr>\n<tr><td>Break between heats</td><td>Caller desk, then Walk-in</td><td>CAM: host · G1, G2: the two through · CALL: a caller · DESK: trade of the heat, P&amp;L race, up next</td></tr>\n<tr><td>Doors and pre-show</td>',1)
s=s.replace('The program has eight layouts made of fixed zones: four base layouts picked by segment (Quad, Split, Full, Solo) and four event layouts picked by an event (Duel, Bell, Spotlight, Walk-in)','The program has eleven layouts made of fixed zones: four base layouts picked by segment (Quad, Split, Full, Solo), four event layouts picked by an event (Duel, Bell, Spotlight, Walk-in), and three incident and desk layouts (Tapped out and Technical hold, which change one Quad tile’s state without moving the grid, and Caller desk for the break)',1)
s=s.replace('Inside a camera zone only that person’s nameplate and tag may appear.','Inside a camera zone only that person’s nameplate, tag and own state card (tapped out, hold) may appear.',1)
assert 'eleven layouts' in s and 'own state card' in s
open('sg_section.html','w').write(s)
