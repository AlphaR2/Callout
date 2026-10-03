import re
def one(s,a,b,l):
    n=s.count(a)
    if n!=1: raise SystemExit('PATCH %s matched %d'%(l,n))
    return s.replace(a,b)
p='ed-canvas.js'; s=open(p).read()
# 1 · the widget draws no broadcast graphics: no clock, no ON AIR chip, no contest chip, no EarnDuel chip, no badge, no banner, no standings card
s=one(s,'''<span class="chip ed">EARNDUEL · VCP 1.0</span><span class="chip" id="ct">CONTEST</span><span class="air">ON AIR</span><span class="sp"></span><span class="chip" id="acct">SUB-ACCOUNT</span><span class="st" id="st">LOCKED</span><span class="led" id="led">--:--</span></div>''',
 '''<span class="sp"></span><span class="chip" id="acct">SUB-ACCOUNT</span><span class="st" id="st">LOCKED</span></div>''','top')
s=one(s,'''<div class="pos" id="pos"></div><div class="badge" id="badge">SPECTATOR</div><div class="ann" id="ann"></div>';''','''<div class="pos" id="pos"></div>';''','tail')
s=one(s,'''  var annT = 0; function announce(p){ var a = $('ann'); a.style.setProperty('--t', { volt: '#D7F04A', signal: '#4FD6C8', short: '#F0445A', long: '#3DDC84' }[p.tone] || '#D7F04A'); a.innerHTML = esc(p.head) + (p.val ? '<small>' + esc(p.val) + '</small>' : '<small>' + esc(H.venue.name.toUpperCase()) + ' · EARNDUEL</small>'); a.classList.add('on'); clearTimeout(annT); annT = setTimeout(function(){ a.classList.remove('on'); }, 3200); }\n''','','annfn')
s=one(s,"    else if (d.type === 'announce') announce(p);\n","","annmsg")
s=one(s,"    else if (d.type === 'clock.frame') { var l = $('led'); l.textContent = p.txt; l.className = 'led ' + p.tone; }\n","","clk")
s=one(s,"$('ct').textContent = String(p.session.contestName || 'CONTEST').toUpperCase(); ","","ct")
s=one(s,"W.classList.toggle('spec', p.mode === 'spectator'); $('badge').textContent = 'SPECTATOR · ' + String(p.session.seatName || '').toUpperCase() + ' · ' + p.session.delaySec + ' S LATE'; ","","badge")
# the app keeps EarnDuel's ink; the venue brings its mark (the logo tile) and nothing else (R125)
s=one(s,"var b = p.venue.brand; W.style.setProperty('--acc', b.color); W.style.setProperty('--ink', b.ink); W.style.setProperty('--panel', b.panel); W.style.setProperty('--line', b.line); W.style.setProperty('--text', b.text); W.style.setProperty('--mute', b.mute); ",
 "var b = p.venue.brand, th = p.theme || {}; W.style.setProperty('--brand', b.color); W.style.setProperty('--acc', th.signal || '#4FD6C8'); W.style.setProperty('--ink', th.ink || '#0B0C0E'); W.style.setProperty('--panel', '#121316'); W.style.setProperty('--line', '#2A2D33'); W.style.setProperty('--text', th.paper || '#F3F3EE'); W.style.setProperty('--mute', '#A2A6B0'); ","palette")
s=one(s,"x.fillStyle = H.venue ? H.venue.brand.color : '#fff';","x.fillStyle = '#4FD6C8';","pxtag")
s=one(s,".lg{width:30px;height:30px;border-radius:50%;background:var(--acc);color:var(--ink)",".lg{width:30px;height:30px;border-radius:50%;background:var(--brand,var(--acc));color:#0B0C0E","lgcss")
# the standings card leaves the widget: EarnDuel's leaderboard is the only standings on screen
s=s.replace("'</div>' + lbHTML();","'</div>';").replace("+ lbHTML();\n","+ '';\n")
s=one(s,"  function lbHTML(){","  function lbHTML(){ return ''; }\n  function lbOld(){","lbfn")
# the host no longer asks the widget to announce: the bell and the round are EarnDuel's L5 (C4, C18)
s=one(s,"  function announce(kind, head, val, tone){ post('announce', { kind, head, val: val || '', tone: tone || 'volt' }); emit('announce', { kind, head }); }",
 "  /* R125: announcements are EarnDuel's L5 alerts (C4 at the bell, C18 at time), never a banner inside the venue's app.\n     The venue still receives the event on its webhook so its own systems can react. */\n  function announce(kind, head, val, tone){ emit('announce', { kind, head }); }","hostann")
# the brand chip carries the venue's mark
s=one(s,"if (bb) bb.textContent = 'VENUE CANVAS · ' + m.name.toUpperCase()","if (bb) bb.innerHTML = '<span class=\"lt\" data-brand style=\"--vc:' + m.brand.color + '\">' + m.brand.letter + '</span>' + ('ON ' + m.name.toUpperCase()","brand1")
s=one(s," + ' · SIMULATED'; }\n    post('vcp.hello'"," + ' · SIMULATED').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]); }\n    post('vcp.hello'","brand2")
# the eval: the clock check becomes the R125 check
s=one(s,"""    { if (S.ready) sendFrame(false); const F = TIME.now(); add('the canvas shows EarnDuel’s clock, not its own (R80 · R105)', !S.ready || (S.frameTxt === F.txt && S.frameTone === F.tone), 'the widget’s LED reads ' + (S.frameTxt || '—') + ' ' + (S.frameTone || '') + ' · TIME says ' + F.txt + ' ' + F.tone + ' · sent on change, every 250 ms at most'); }""",
"""    { if (S.ready) sendFrame(false); const src = VCW.toString(), drawn = ['class="led"', 'id="ann"', 'class="badge"', 'class="air"', 'EarnDuel standings', 'id="ct"'].filter(k => src.indexOf(k) >= 0), sent = S.log.filter(l => l.dir === 'out' && l.type === 'announce').length, pal = /setProperty\\('--ink', b\\.ink/.test(src);
      add('their venue, our overlays: the canvas draws no broadcast graphics and keeps EarnDuel’s ink; the venue brings its mark (R125)', !drawn.length && !sent && !pal, drawn.length ? 'the widget still draws: ' + drawn.join(', ') : sent ? sent + ' announcements were sent into the canvas' : pal ? 'the widget repaints itself in the venue palette' : 'clock, standings, alerts and on-air state come only from EarnDuel’s layers; the venue’s logo tile is the only brand in the canvas'); }""","eval")
open(p,'w').write(s)
c='ed-canvas.css'; t=open(c).read()
t+="\n/* R125 · the venue's mark in EarnDuel's brand chip */\n.vchost .vcbrand{display:inline-flex;align-items:center;gap:7px}.vchost .vcbrand .lt{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:4px;background:var(--vc);color:var(--ed-ink-950);font-family:var(--ed-font-display);font-weight:700;font-size:9px;letter-spacing:0}\n"
open(c,'w').write(t)
print('canvas ok')
