def ed(f,pairs):
    s=open(f).read()
    for a,b in pairs:
        assert a in s,(f,a[:70]); s=s.replace(a,b,1)
    open(f,'w').write(s)
INC='three incident and desk layouts: Tapped out (the tapped-out player’s tile greyed in place with a TAPPED OUT card and frozen P&L to the bell; the grid never moves), Technical hold (a dropped feed shows the last frame dimmed with a reconnect timer, P&L stays live, the clock doesn’t stop, the Trader Focus card replaces it at 1:00) and Caller desk (the break: host camera, the two who went through, a caller line and a replay desk)'
ed('live-rooms.src.html',[
 ('eight layouts of fixed zones, four base (Quad, Split, Full, Solo) picked by segment and four event layouts (Duel, Bell, Spotlight, Walk-in) picked by an event;','eleven layouts of fixed zones: four base (Quad, Split, Full, Solo) picked by segment, four event layouts (Duel, Bell, Spotlight, Walk-in) picked by an event, and three incident and desk layouts (Tapped out, Technical hold, Caller desk);'),
 ('<td>Eight layouts of fixed zones with the same top and bottom bands: Quad, Split, Full and Solo by segment; Duel, Bell, Spotlight and Walk-in by event.','<td>Eleven layouts of fixed zones with the same top and bottom bands: Quad, Split, Full and Solo by segment; Duel, Bell, Spotlight and Walk-in by event; Tapped out, Technical hold and Caller desk for incidents and the break.'),
 ('Inside a camera zone only that person’s nameplate and tag may appear.</td>','Inside a camera zone only that person’s nameplate, tag and own state card (tapped out, hold) may appear.</td>'),
])
p=open('live-rooms.prompt.md').read()
a='chosen when the event fires and held under the cut dwell rules (R189),'
assert a in p; p=p.replace(a,a[:-1]+'; and '+INC+',',1)
p=p.replace('the eight layouts:','the eleven layouts:',1).replace('All eight layouts already exist in Figma','All eleven layouts already exist in Figma',1)
p=p.replace("only a person's own nameplate and tag inside a camera zone","only a person's own nameplate, tag and state card (tapped out, hold) inside a camera zone",1)
assert 'eleven layouts' in p and 'All eleven' in p and 'state card (tapped out' in p
open('live-rooms.prompt.md','w').write(p)
ed('v5/rb_v2.html',[('The program has eight layouts: four base layouts,','The program has eleven layouts: four base layouts,'),('; all made of fixed zones',', plus '+INC+'; all made of fixed zones'),("only that person's nameplate (NP) and tag (TAG) may appear.","only that person's nameplate (NP), tag (TAG) and own state card (tapped out, hold) may appear.")])
ed('v5/ho_v2.html',[('Same bands, same components; zone table, segment map and R248 updated to eight layouts. Build: Live Rooms P5.</p>','Same bands, same components; zone table, segment map and R248 updated to eight layouts. <b>Incident and desk layouts (2 Oct):</b> Tapped out (Quad with the out tile dimmed 72%, a TAPPED OUT card, red TAG, frozen P&amp;L, AL Tapped out once; the grid never moves), Technical hold (Quad with the dropped tile’s last frame dimmed, FEED LOST card and count-up timer, amber HOLD tag, P&amp;L live, AL TECHNICAL HOLD; Trader Focus card at 1:00) and Caller desk (CAM host 480×720, G1/G2 guests 320×480, CALL 664×216 with the Caller lower third, DESK 600×720 with Trade of the heat, P&amp;L race and Up next; BUG BREAK). R248 now eleven layouts; R249 allows a player’s own state card in their tile. Build: Live Rooms P5.</p>')])
ed('v5/ap_body.html',[('and Walk-in at each heat’s doors until all four are READY.','and Walk-in at each heat’s doors until all four are READY. Incidents keep the grid still: a tapped-out player’s tile greys in place with a TAPPED OUT card to the bell, a dropped feed shows its last frame with a reconnect timer (Trader Focus card at 1:00) while trading and the clock go on, and the break runs on the Caller desk (host, the two through, a caller, the replay desk).')])
print('ok')
