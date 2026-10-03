import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
st = 'Proposed · Live Rooms build doc (batch 44)'
R = [('R232','Fours.','A bracket is heats of four. The top two of each heat go through; the final is four (16 players: four heats, two semi-finals of four, a final of four). Ties by R20.'),
('R233','Four on air.','A room has at most four players live at once, plus the host.'),
('R234','The timeline waits for the bell.','Doors are an open segment that counts up; each round is anchored to the moment its bell is rung; each heat has its own doors and bell. The timeline and the LED still move in unison (R84).'),
('R235','The story reads the room.','The story brain (R188–R199) runs on the room\'s event stream. In Fours the bubble is second against third, and who goes through is the storyline of every heat.'),
('R236','The server keeps the book.','Paper fills, risk, bells and the clock run on the server. Clients send orders and receive fills; every event stays stamped simulated (R210).'),
('R237','One room contract.','Every app reads rooms through the contract and its client (ROOM). The fixture dataset (a live four-seat Paper duel, an eight-player Fours bracket between heats, a finished show) is part of the contract.'),
('R238','The watch link is a page.','/w/{id}, rendered by the server with og: and twitter: tags and a 1200×630 image per room. A link carries an id and nothing else; the hash form redirects.'),
('R239','Identity is checked on the server.','A Privy access token is verified by the API and mapped to one EarnDuel ID (R141); roles (host, producer, seat, viewer) come only from the server.'),
('R240','Viewers never touch the host.','The program goes out once over WHIP; viewers are served LL-HLS (or WHEP for small rooms) and room state by the CDN.'),
('R241','Only what ships is shipped.','The repo and every deploy carry release builds only. CI fails if the test seat appears in a shipped file.'),
('R242','No secret in a browser.','Stream, realtime and API keys stay on the server; browsers get short-lived tokens scoped to one room and one role.'),
('R243','A seat comes back.','A dropped seat rejoins the same seat with its position within 15 s; a dropped host does not end the show.'),
('R244','Load before invites.','No public link goes out until the 10,000-viewer load test and the integrity tests pass.')]
rb = open(P('rb_v2.html')).read()
if 'R232</b>' not in rb:
    i = rb.index('    <tr><td><b>R231</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % (a, b, c, st) for a, b, c in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'Batch 44 · Live Rooms' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'
    ho = ho.replace(a, '<p><b>Batch 44 · Live Rooms (build doc, nothing built; R232–R244 proposed).</b> The founder\'s next list (overlay storytelling, the timeline with the bell, a Fours bracket, four concurrent players on the release build, 10k+ watch-link load and integrity, finishing Paper, a room data structure and API with a test dataset, security, Privy identity, rich share links, 10–50k viewers, GitHub and Vercel with shipping parts only, four real traders) is planned in <code>earnduel-live-rooms-build.html</code> as one build in eight phases: P0 repo and release pipeline; P1 the room contract, fixtures and the ROOM client; P2 security and Privy; P3 realtime rooms and seats on other devices; P4 Paper with the book on the server; P5 Fours, the timeline bell and the story brain; P6 the /w/{id} watch page and CDN fan-out; P7 load, integrity and the four-trader session pack. It closes the open items of V7.2 (remote seats, seat gate, V6 graphics on Paper data), V7.6 (real readiness) and V7.7 (ledger endpoints). The build doc holds the paste-ready prompt for the new system; defaults D1–D6 (viewers not rooms, top two per heat, heats in sequence, services, tape feed until Phoenix confirms, US$200 load budget) are for the founder to confirm.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R232'" not in b:
    b = b.replace("<li><b>Batch 43 · the rail.</b>", "<li><b>Batch 44 · Live Rooms (proposed).</b> R232–R244: Fours, the timeline waits for the bell, the server keeps the book, one room contract, the watch link is a page, identity on the server, load before invites.</li>\n<li><b>Batch 43 · the rail.</b>", 1)
    i = b.index("('R231', 'The rail: the side pane folds into four icons')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [" + ', '.join("('%s', '%s')" % (a, n.rstrip('.').replace("'", "\\'")) for a, n, _ in R) + "]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
ap = open(P('ap_body.html')).read()
if 'Live Rooms' not in ap:
    a = '<p><b>Build valuation.</b>'
    ap = ap.replace(a, '<p><b>Live Rooms (batch 44, proposed).</b> The next build moves the show off one browser: a server-side room with four live seats at most (R233), the Fours bracket of heats of four with the top two through (R232), a timeline whose doors count up until the host rings each bell (R234), and the story brain reading the room\'s event stream (R235). See the Live Rooms build doc.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
