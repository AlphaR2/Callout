import sys
D = '/Users/nzubechukwuezudo/Downloads/earnduel/work/'
s = open('/Users/nzubechukwuezudo/Downloads/earnduel/home/arena-v3.bak1.html').read()
def rep(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: sys.exit('COUNT %d != %d for: %s' % (c, n, old[:100]))
    s = s.replace(old, new)

# ---- spine: memo tolerates a seat's own trade; the scoring rule for Open Floor; simulated seats carry simulated venue fills
rep("side = c.side.toLowerCase(), a = AGENTS[c.agent];", "side = c.side.toLowerCase(), a = AGENTS[c.agent] || { rung: 'OWN TRADE' };")
rep("if (e.kind === 'back') { trades++;", "if (e.kind === 'back') { if (RULES.verifiedOnly && !(e.fills && e.fills.length && e.fills.every(f => f.verified))) continue; /* R60 · Open Floor scores only venue-confirmed fills */ trades++;")
rep("seat.entries.sort((a, b) => a.t - b.t);\n  // equity", "seat.entries.sort((a, b) => a.t - b.t);\n  /* R36 · a simulated seat's trade is a simulated venue fill, marked as such; its fee is the fee the book charged before */\n  seat.entries.forEach(e => { if (e.kind === 'back' && !e.fills) { const inst = instrumentOf(e.call), qty = qtyFor(e.call, e.amt, e.lev); e.fills = [{ px: e.call.px, fee: 2 * qty * e.call.px * inst.pointValue * (((inst.feeBps && inst.feeBps.taker) || 0) / 1e4), verified: true, source: 'sim' }]; } });\n  // equity")

# ---- FLOOR and SCREEN
rep("const TABLE = { on: false,", open(D + 'floor.js').read().rstrip('\n') + "\nconst TABLE = { on: false,")
rep("  deal(c){ const field = FIELD()", "  deal(c){ if (FLOOR.on()) return; /* R62 · no riders in Open Floor */ const field = FIELD()")
rep("function renderDeck(t, st){ ", "function renderDeck(t, st){ const em = $('empty'); if (em && !em.dataset.base) em.dataset.base = em.textContent; if (FLOOR.on()) { if (Object.keys(DECK).length) { SEAL.releaseAll(); Object.keys(DECK).forEach(k => { DECK[k].el.remove(); delete DECK[k]; }); } if (em) { em.textContent = SCREEN.stream ? '' : 'Open Floor · no calls are dealt. Trade from the Trade key; share your trading window from the Screen key.'; em.style.display = SCREEN.stream ? 'none' : ''; } return; } /* R59 · Open Floor deals nothing */ if (em && em.textContent !== em.dataset.base) em.textContent = em.dataset.base; ")
rep("function renderTable(){ const body = $('tableBody');", "function renderTable(){ const body = $('tableBody'); if (FLOOR.on()) { body.innerHTML = FLOOR.tableHTML(); return; }")
rep("const c = PAY.c, book = SP.seatBook(M, ME, UI.t), dd = DECK[c.id];", "const c = PAY.c, book = SP.seatBook(M, ME, UI.t), dd = DECK[c.id]; if (c.own) return FLOOR.fill(c);")
rep("PAY.tick = setInterval(() => { if (!PAY.c) return; const d = DECK[c.id],", "PAY.tick = setInterval(() => { if (!PAY.c) return; if (c.own) { $('pClock').textContent = 'AT THE PRINT'; $('pClock').classList.remove('hot'); return; } const d = DECK[c.id],")

# ---- R61 · the crawl, the board and the room read other seats late
rep("SEATS.forEach(s => s.entries.forEach(e => { if (e.t <= UI.t && e.t > UI.t - 30 * 60000 && e.kind !== 'judge'", "const tvw = FLOOR.viewT(); SEATS.forEach(s => s.entries.forEach(e => { if (s !== ME && e.t <= tvw && e.t > tvw - 30 * 60000 && e.kind !== 'judge'")
rep("function renderBoard(){ if (!rows) return;", "function renderBoard(){ if (!FLOOR.on() || !rows) return renderBoard0(); const keep = rows; rows = FLOOR.roomRows(); try { renderBoard0(); } finally { rows = keep; } }\nfunction renderBoard0(){ if (!rows) return;")
rep("const rs = rows || standingsLive(UI.t)", "const rs = FLOOR.roomRows()", 2)

# ---- the stage carries the shared window; the camera never takes the stage from it
rep('<video id="stageVid" muted playsinline></video>', '<video id="stageVid" muted playsinline></video><span id="floorBadge">ON AIR · 60 S DELAY</span>')
rep("camStream = s; CAM.why = ''; v.srcObject = s;", "camStream = s; CAM.why = ''; if (!SCREEN.stream) v.srcObject = s;")
rep("camStream = null; CAM.byLive = false; v.srcObject = null;", "camStream = null; CAM.byLive = false; v.srcObject = SCREEN.stream || null;")
rep("} else { CONTEST.endedAt = UI.t; if (REC.on) recStop();", "} else { CONTEST.endedAt = UI.t; if (REC.on) recStop(); if (SCREEN.stream) SCREEN.stop();")
rep("#stage.cam .hostcap{display:none}", "#stage.cam .hostcap{display:none} #stage.scr #stageVid{display:block;transform:none;object-fit:contain;background:#000} #stage.scr::before,#stage.scr .hostsil,#stage.scr .hostcap{display:none} #floorBadge{position:absolute;left:14px;top:14px;z-index:3;display:none;font:700 10px var(--mono);letter-spacing:.14em;color:#fff;background:rgba(255,59,92,.92);padding:5px 8px;border-radius:6px} #stage.scr #floorBadge{display:block}")

# ---- the icon row: Trade and Screen
rep("    cam: '<rect x=\"3\" y=\"7\" width=\"13\" height=\"10\" rx=\"2\"/><path d=\"M16 11l5-3v8l-5-3\"/>' };",
    "    cam: '<rect x=\"3\" y=\"7\" width=\"13\" height=\"10\" rx=\"2\"/><path d=\"M16 11l5-3v8l-5-3\"/>',\n    trade: '<path d=\"M3 16l5-5 4 4 8-8\"/><path d=\"M15 7h5v5\"/>',\n    screen: '<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M8 20h8M12 16v4\"/>' };")
rep("    { k: 'cam',    lbl: 'Camera', c: '#AC8CEC', sheet: null, on: () => !!camStream, go: () => toggleCam(!camStream) },",
    "    { k: 'trade',  lbl: 'Trade',  c: '#46D17E', sheet: 'shTrade', go: () => FLOOR.ticket() },\n    { k: 'screen', lbl: 'Screen', c: '#5B8DB8', sheet: null, on: () => !!SCREEN.stream, go: () => SCREEN.toggle().then(() => paintRail()) },\n    { k: 'cam',    lbl: 'Camera', c: '#AC8CEC', sheet: null, on: () => !!camStream, go: () => toggleCam(!camStream) },")
rep("['shAccount', 'shTable', 'shLedger', 'shAgents', 'shBoard', 'shLive']", "['shAccount', 'shTable', 'shLedger', 'shAgents', 'shBoard', 'shLive', 'shTrade']")
rep('<div class="sheet" id="shBoard">', '<div class="sheet" id="shTrade"><div class="pane"><div class="ph"><b>TRADE · OPEN FLOOR</b><button class="close" data-close>CLOSE</button></div><div class="pb" id="tradeBody"></div></div></div>\n  <div class="sheet" id="shBoard">')

# ---- R59 · the Go-live sheet picks the format
rep("    + ['size', 'round', 'break'].map(k => '<div class=\"lrow\"><div class=\"lh\"><span>' + A2L[k].label",
    "    + '<div class=\"lrow fmtrow\"><div class=\"lh\"><span>Format</span><b id=\"lv_fmt\">' + (FLOOR.on() ? 'Open Floor' : 'Reveal') + '</b></div><div class=\"fmtpick\">' + [['reveal', 'Reveal'], ['floor', 'Open Floor']].map(p => '<button data-play=\"' + p[0] + '\" aria-pressed=\"' + (CONTEST.play === p[0]) + '\"' + (locked ? ' disabled' : '') + '>' + p[1] + '</button>').join('') + '</div><p class=\"fmtnote\">' + (FLOOR.on() ? 'Everyone trades their own ideas and shares a window. The board counts venue-confirmed fills; the room is 60 s late; no live copying.' : 'The agents deal the calls; everyone decides face down; one lock, one price, one flip. Viewers can ride a player.') + '</p></div>'\n    + ['size', 'round', 'break'].map(k => '<div class=\"lrow\"><div class=\"lh\"><span>' + A2L[k].label")
rep("  const gb = $('goBtn'); if (gb) gb.addEventListener('click', () => setLive(true)); };",
    "  $('liveBody').querySelectorAll('.fmtpick button').forEach(b => b.addEventListener('click', () => { if (!FLOOR.setPlay(CONTEST, b.dataset.play)) { toast('THE FORMAT IS FIXED ONCE THE CONTEST STARTS'); return; } if (b.dataset.play === 'floor') FEED.splice(0); renderLive(); render(true); }));\n  const gb = $('goBtn'); if (gb) gb.addEventListener('click', () => setLive(true)); };")
rep("#ar2 .tile.feat::after{", ".fmtpick{display:flex;gap:6px;margin-top:6px} .fmtpick button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;text-align:center;padding:9px 10px;border:1px solid #2c2c36;border-radius:8px;font:600 12px Archivo,system-ui,sans-serif;color:#c9c9d1} .fmtpick button[aria-pressed=\"true\"]{border-color:#35E1D0;color:#35E1D0;background:rgba(53,225,208,.08)} .fmtpick button:disabled{opacity:.45;cursor:default} .fmtnote{margin:6px 0 0;font:400 12px/1.45 system-ui,sans-serif;color:#8e8e98} #tradeBody .ftcta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0} #tradeBody .ftcta .ctab{min-height:48px;border-radius:10px;border:1px solid #2c2c36;font:700 13px var(--mono);letter-spacing:.1em;color:#e6e6ea;background:transparent;cursor:pointer} #tradeBody .ftcta .ctab.yes{background:#35E1D0;color:#060607;border-color:#35E1D0} #tradeBody .ftcta .ctab.no{color:#FF5C78;border-color:rgba(255,92,120,.5)}\n#ar2 .tile.feat::after{")

# ---- the Terms say which format is in play
rep("The featured seat is only the camera\\'s choice (R58).</p>", "The featured seat is only the camera\\'s choice (R58).</p><p class=\"note\"><b>Format in play: ' + (FLOOR.on() ? 'Open Floor' : 'Reveal') + '.</b> Open Floor has no calls and no turns: each seat trades its own ideas and may share one window; only venue-confirmed fills are scored (R60); other seats are shown ' + FLOOR.delaySec + ' s late (R61); live copying is off (R62); a screen is one window, Open Floor only (R63).</p>")

# ---- a sealed back fills at the lock print, simulated seats included
rep("hs.forEach(h => { h.e.t = lockT; h.e.sealed = false; h.e.lockPx = px; });", "hs.forEach(h => { h.e.t = lockT; h.e.sealed = false; h.e.lockPx = px; if (h.e.kind === 'back' && h.e.fills) h.e.fills = h.e.fills.map(f => Object.assign({}, f, { px })); });")
# ---- the evals
rep("  SEAL.evals().forEach(x => add(x.name, x.ok, x.detail));", "  SEAL.evals().forEach(x => add(x.name, x.ok, x.detail));\n  // 9b · R59–R63 · Open Floor\n  FLOOR.evals().forEach(x => add(x.name, x.ok, x.detail));")

open('/Users/nzubechukwuezudo/Downloads/earnduel/home/arena-v3.html', 'w').write(s)
print('written', len(s))
print(len(FAILS)); [print(' ',x) for x in FAILS]
