import re, sys
SRC='/Users/nzubechukwuezudo/Downloads/earnduel/home/v3.html'; DST='/Users/nzubechukwuezudo/Downloads/earnduel/work/pdry.html'; FAILS=[]
s = open(SRC).read()
def rep(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: FAILS.append('%d/%d %s' % (c,n,old[:110].replace(chr(10),' '))); return
    s = s.replace(old, new)
def cut_line_containing(marker, new):
    global s
    i = s.index(marker); a = s.rfind('\n', 0, i) + 1; b = s.index('\n', i)
    assert s.count(marker) == 1, marker
    s = s[:a] + new + s[b:]

# ---- 0 · name
rep('<title>PERCH Arena V2</title>', '<title>PERCH Arena V3</title>')

# ---- inventory 4, 5, 16 · the first-look banner CSS, the dimmed button, the half-locked card
cut_line_containing('.card .firstlook{display:none', '.card .sealrow{display:flex;align-items:center;gap:4px;margin-top:10px;min-height:24px;overflow:hidden;white-space:nowrap} .card .sealrow i{font:700 var(--t-micro) var(--mono);font-style:normal;letter-spacing:.06em;padding:4px 6px;border-radius:6px;border:1px dashed var(--hair);color:var(--faint);flex:0 0 auto} .card .sealrow i.lk{border-style:solid;border-color:var(--dim);color:var(--ink)} .card .sealrow i.lk::after{content:" \\2022"} .card .sealrow i.b{border:1px solid var(--up);color:var(--up)} .card .sealrow i.p{border:1px solid var(--hair);color:var(--dim)} .card .sealrow i.me{border-color:var(--agent)} .card .sealrow .scap{margin-left:auto;font:700 var(--t-micro) var(--mono);letter-spacing:.1em;color:var(--dim);padding-left:6px} .card .sealrow .scap.flip{color:var(--ink)} .lcard .sealrow,.lcard .sealbar{display:none!important}')
cut_line_containing('.card .firstlook.mine{', '.card .sealbar{display:none;align-items:center;gap:8px;margin:8px 0 2px;padding:8px 10px;border:1px solid var(--agent);border-radius:10px;font:700 var(--t-micro) var(--mono);letter-spacing:.1em;color:var(--agent)} .card .sealbar b{font-weight:700;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .card .sealbar button{all:unset;cursor:pointer;padding:6px 10px;border:1px solid var(--agent);border-radius:8px;color:var(--agent);font:700 var(--t-micro) var(--mono);letter-spacing:.1em}')
cut_line_containing('.card.waiting .cta .ctab.yes,', '.card.sealed .sealbar{display:flex} .card.sealed .cta{display:none} .card.sealed{outline:1px solid rgba(216,255,0,.35);outline-offset:-1px}')
rep('.card.locked{outline:1px solid rgba(216,255,0,.35);outline-offset:-1px}\n', '')

# ---- inventory 17 · the window: 90 → 60 seconds to the lock
rep('consent: 90', 'consent: 60', 3)

# ---- inventory 13 · simulated seats lock at the nominal 60 s; the app lifts them out of view while a window is open
rep("seat.entries.push({ kind: 'judge', t: c.born + 20000, call: c, verdict: v, conf });\n    const at = c.born + 30000,",
    "/* R56 · no turns: every seat decides inside one window and is written at the lock. At 1× the lock is 60 s after the call;\n       on a call dealt to the room, the app holds these face down and re-times them to the real lock (SEAL). */\n    seat.entries.push({ kind: 'judge', t: c.born + 60000, call: c, verdict: v, conf });\n    const at = c.born + 60000,")

# ---- inventory 7 · the gate in the full-frame chart; its pass and back lock face down
rep("""  if (mine || !left) { const key = c.id + (mine ? mine.kind : 'x');""",
    """  const held = SEAL.mine[c.id]; if (held && left && !mine) { const key = c.id + '|held|' + held.verdict + '|' + left; if (host._for === key) return; host._for = key; host.hidden = false;
    host.innerHTML = '<div class="cmcta"><button class="ctab" id="cmChg"><b>CHANGE</b><i>UNLOCK THIS DECISION</i></button><button class="ctab" id="cmDone"><b>DONE</b><i>BACK TO THE TAPE</i></button></div><span class="cmnote">LOCKED FACE DOWN · ' + SEAL.describe(held) + ' · THE TABLE FLIPS IN ' + fmtClockS(left) + '</span>';
    $('cmChg').addEventListener('click', () => { SEAL.unlock(c); host._for = null; cmActions(); }); $('cmDone').addEventListener('click', cmClose); return; }
  if (mine || !left) { const key = c.id + (mine ? mine.kind : 'x');""")
rep("""  host.querySelector('.ctab.no').addEventListener('click', () => { judge(c, 'pass', .7); addEntry({ kind: 'pass', t: UI.t, call: c }); cmActions(); });
    host.querySelector('.ctab.yes').addEventListener('click', () => { if (FIRST.closedToMe(c)) { toast((FIRST.of(c).name.split(' ')[0] + ' HAS FIRST LOOK').toUpperCase()); return; } judge(c, 'back', .7); openPay(c); }); }""",
    """  host.querySelector('.ctab.no').addEventListener('click', () => { SEAL.lock(c, { verdict: 'pass', conf: .7 }); host._for = null; cmActions(); });
  host.querySelector('.ctab.yes').addEventListener('click', () => { c._conf = .7; openPay(c); }); }""")

# ---- inventory 2 · the banner slot in the card → the seal row and the locked bar
rep('<div class="firstlook" hidden><b></b><span></span></div>', '<div class="sealrow" aria-label="The table, face down"></div><div class="sealbar"><b></b><button class="sealchg">CHANGE</button></div>')
rep('cledlab">EXPIRES</i>', 'cledlab">LOCKS IN</i>')
rep("rclocklab\">EXPIRES IN", "rclocklab\">LOCKS IN")
rep("n.textContent = left ? 'EXPIRES IN' : 'WINDOW CLOSED'", "n.textContent = left ? 'LOCKS IN' : 'LOCKED'")

# ---- the deck: the lock replaces the per-seat expiry; a card that leaves unopened releases its seal
rep("  const now = performance.now(), live = CALLS.filter(c => c.born <= t && t - c.born < 90 * 60000", "  const now = performance.now(); SEAL.tick(now); const live = CALLS.filter(c => c.born <= t && t - c.born < 90 * 60000")
# R6 · a decision still face down is not a fill; the floor turns it into a pass at the lock
rep("seat.entries.filter(e => e.t > seat.outAt && e.kind === 'back')", "seat.entries.filter(e => e.t > seat.outAt && e.kind === 'back' && !e.sealed)")
rep("d = DECK[c.id] = { el, c, revealed: false, seq: SEQ++, landed: now, holdUntil: 0 }; INTENT.raise(ME.id, 'arrived', c); sealCard(el, c); if (!UI.playing) d.landed = Infinity; }",
    "d = DECK[c.id] = { el, c, revealed: false, seq: SEQ++, landed: now, holdUntil: 0 }; SEAL.open(c); INTENT.raise(ME.id, 'arrived', c); sealCard(el, c); if (!UI.playing) d.landed = Infinity; }")
rep("    if (!mine && !d.decided && j.outcome !== 'OPEN') {",
    "    if (!d.sealDone && d.landed !== Infinity && j.outcome !== 'OPEN') SEAL.reveal(c);\n    if (!mine && !d.decided && j.outcome !== 'OPEN') {")
rep("if (!left && !mine && UI.live && !d.missed && !d.decided) { d.missed = true; addEntry({ kind: 'pass', t: UI.t, call: c, missed: true }); } }\n    else {",
    "if (!left && d.landed !== Infinity && !d.sealDone) SEAL.reveal(c); }\n    else {")
rep("if (!left && !mine && UI.live && !d.missed && !d.decided) { d.missed = true; addEntry({ kind: 'pass', t: UI.t, call: c, missed: true }); } if (d.chartAt",
    "if (!left && d.landed !== Infinity && !d.sealDone) SEAL.reveal(c); if (d.chartAt")
rep("d.holdUntil = now + (mine.kind === 'back' ? 2200 : 1400);", "d.holdUntil = Math.max(d.holdUntil || 0, now + SEAL.flip);")
rep("stamp.textContent = mine.missed ? 'MISSED' : mine.faded ? 'FADED' : 'PASS'; }", "stamp.textContent = mine.void ? 'VOID' : mine.why === 'gate' ? 'GATED' : mine.why === 'out' ? 'OUT' : mine.missed ? 'MISSED' : 'PASS'; }")
# inventory 16 + 3 · the half-locked toggle and the first-look banner painter → the seal painter
i = s.index("    d.el.classList.toggle('locked', !!(UI.table && myJudgeFor(c, t) && !mine));")
j = s.index("\n", s.index("if (d.revealed && !mine) { const fl = d.el.querySelector('.firstlook');"))
blk = s[i:j]
assert blk.rstrip().endswith("} } } }); }"), blk[-40:]
s = s[:i] + "    if (d.revealed) SEAL.paint(d); }); }" + s[j:]

# ---- inventory 6 + 15 · the card's answers: pass and back lock face down, nothing written until the lock
rep("""  d.el.querySelector('.cclose').addEventListener('click', e => { e.stopPropagation(); if (myEntryFor(c, UI.t)) return; judge(c, 'pass', .7); addEntry({ kind: 'pass', t: UI.t, call: c }); });""",
    """  d.el.querySelector('.cclose').addEventListener('click', e => { e.stopPropagation(); if (myEntryFor(c, UI.t) || SEAL.mine[c.id]) return; SEAL.lock(c, { verdict: 'pass', conf: .7 }); });
  d.el.querySelector('.sealchg').addEventListener('click', e => { e.stopPropagation(); SEAL.unlock(c); });""")
rep("""  d.el.querySelector('.ctab.no').addEventListener('click', () => { judge(c, 'pass', conf()); if (UI.table) lockToast('PASS', conf()); else addEntry({ kind: 'pass', t: UI.t, call: c }); });
    d.el.querySelector('.ctab.yes').addEventListener('click', () => { if (FIRST.closedToMe(c)) { toast((FIRST.of(c).name.split(' ')[0] + ' HAS FIRST LOOK · ' + Math.ceil((FIRST.openAt(c) - performance.now()) / 1000) + 'S').toUpperCase()); return; } judge(c, 'back', conf()); openPay(c); });""",
    """  d.el.querySelector('.ctab.no').addEventListener('click', () => { SEAL.lock(c, { verdict: 'pass', conf: conf() }); });
  d.el.querySelector('.ctab.yes').addEventListener('click', () => { c._conf = conf(); openPay(c); });""")

# ---- inventory 8 + 14 · consent locks the back face down; the fill is written at the lock, at the lock print
i = s.index("function consent(){"); j = s.index("\n", i)
old = s[i:j]
old2 = old.replace(" if (FIRST.closedToMe(c)) { toast('FIRST LOOK IS NOT YOURS YET'); return; }", "")
assert old2 != old
k = old2.index("const i = SP.idxAt(M, UI.t), fillPx")
old2 = old2[:k] + "SEAL.lock(c, { verdict: 'back', conf: c._conf || .7, amt, lev, asked, lever: c.perp ? +(lev / c.lev).toFixed(2) : +(amt / asked).toFixed(2), perp: !!c.perp }); close('shPay'); clearInterval(PAY.tick); $('pHold').style.setProperty('--p', 0); const lf = Math.max(0, Math.ceil((dd.landed + c.consent * 1000 - performance.now()) / 1000)); notify('up', 'LOCKED FACE DOWN · BACK ' + (c.perp ? lev + '× ON ' + usd(amt) : usd(amt)), 'NOBODY SEES IT · FILLS AT THE LOCK PRINT WITH EVERY SEAT · FLIPS IN ' + fmtClockS(lf)); if (UI.table) TABLE.lock('back'); }"
s = s[:i] + old2 + s[j:]
rep("$('pHoldTx').textContent = c.perp ? 'HOLD · BACK ' + lev + '× ON ' + usd(amt) : 'HOLD · BACK ' + usd(amt);", "$('pHoldTx').textContent = c.perp ? 'HOLD · LOCK BACK ' + lev + '× ON ' + usd(amt) : 'HOLD · LOCK BACK ' + usd(amt);")

# ---- resets release every seal
rep("persist(); meCurve(); Object.keys(DECK).forEach(k => { DECK[k].el.remove(); delete DECK[k]; }); toast('LEDGER RESET');", "persist(); meCurve(); SEAL.releaseAll(); Object.keys(DECK).forEach(k => { DECK[k].el.remove(); delete DECK[k]; }); toast('LEDGER RESET');")
rep("SP.resetLeader(); Object.keys(DECK).forEach(k => { DECK[k].el.remove(); delete DECK[k]; }); render(true); renderProducer();", "SP.resetLeader(); SEAL.releaseAll(); Object.keys(DECK).forEach(k => { DECK[k].el.remove(); delete DECK[k]; }); render(true); renderProducer();")

# ---- the ledger names why a pass happened
rep("(e.missed ? 'MISSED' : e.faded ? 'FADED' : 'PASSED')", "(e.void ? 'VOID' : e.why === 'gate' ? 'GATED' : e.why === 'out' ? 'OUT' : e.missed ? 'MISSED' : e.faded ? 'FADED' : 'PASSED')", 2)

# ---- inventory 1 · FIRST → SEAL, RIDERS, FEATURE
FIRST_LINE = s[s.index("const FIRST = { window: 20000"):s.index("\n", s.index("const FIRST = { window: 20000"))]
SEAL_JS = open('/Users/nzubechukwuezudo/Downloads/earnduel/work/seal.js').read().rstrip('\n')
rep(FIRST_LINE, SEAL_JS)

# ---- inventory 9 + 10 · the table sheet
rep("At a table one seat gets <b>first look</b> for ' + (FIRST.window / 1000) + ' seconds and the button rotates, so there is theatre without a race to click.</p>",
    "<b>There are no turns.</b> Every call opens to every seat at once for ' + SEAL.window + ' seconds; you decide face down, and nobody sees anyone\\'s answer until the lock. At the lock every back fills at the same price and the whole table flips together.</p>")
i = s.index("  const seated = [ME].concat(SEATS.filter(x => LIVEST.invited.has(x.id))); const seatsHTML"); j = s.index("\n", i)
s = s[:i] + "  const seated = FIELD().map(x => x === YOU ? ME : x), sOpen = SEAL.isOpen(c), R = SEAL.results[c.id], dk = DECK[c.id]; const seatsHTML = seated.map(s => { const a = sOpen ? null : s.entries.find(e => e.kind === 'judge' && e.call === c && e.t <= UI.t); const won = TABLE.locks[c.id] === s.id; return '<div class=\"seat' + (won ? ' won' : '') + '\"><b>' + (s === ME ? 'YOU' : s.name.split(' ')[0]) + '</b>' + (a ? '<div class=\"ans ' + a.verdict + '\">' + (a.verdict === 'back' ? 'BACK' : 'PASS') + ' · ' + Math.round(a.conf * 100) + '%' + (decided ? ' · B ' + Math.pow(a.conf - ((a.verdict === 'back') === (j.outcome === 'TOOK') ? 1 : 0), 2).toFixed(2) : '') + '</div>' : '<div class=\"ans\">' + (sOpen ? (SEAL.lockedFor(s, c, dk, performance.now()) ? 'locked · face down' : 'deciding…') : '—') + '</div>') + '</div>'; }).join('');" + s[j:]
rep("<p class=\"note\"><b>First look:</b> ' + (FIRST.of(c) === ME ? 'yours on this call' : (FIRST.of(c) ? FIRST.of(c).name.split(' ')[0] : '') + '\\'s on this call') + ' — the button rotates every call, so the advantage is even over a session. Everyone answers when the look opens; nobody is locked out of a call.</p>",
    "<p class=\"note\">' + (sOpen ? '<b>Sealed.</b> Every seat is deciding face down; the table flips at the lock' + (dk && dk.landed !== Infinity ? ' in ' + fmtClockS(Math.max(0, Math.ceil((dk.landed + c.consent * 1000 - performance.now()) / 1000))) : '') + '. On camera: ' + (FEATURE.of(c) ? (FEATURE.of(c) === ME ? 'you' : FEATURE.of(c).name.split(' ')[0]) : '—') + ' — a camera choice, never a head start.' : R ? SEAL.flipLine(R) : '') + '</p>' + (R && !sOpen ? RIDERS.html(R) : '') + '")

# ---- inventory 11 · the Terms copy
rep("At a table, first look rotates seat by seat for ' + (FIRST.window / 1000) + ' seconds before a call opens to the room.</p>",
    "No turns: every call opens to every seat at once; decisions are face down for ' + SEAL.window + ' seconds; at the lock every back fills at one price and the table flips together (R56). Viewers ride a player, chosen before the lock, at the same price (R57). The featured seat is only the camera\\'s choice (R58).</p>")

# ---- inventory 15 · the intent pipeline carries nothing of a sealed decision
rep("    sizingup:  { verb: 'SIZING UP',           heat: 3, phrase: s2 => 'SIZING UP · ' + s2.detail },",
    "    sizingup:  { verb: 'SIZING UP',           heat: 3, phrase: s2 => 'SIZING UP · ' + s2.detail },\n    sealed:    { verb: 'LOCKED · FACE DOWN',  heat: 3, phrase: s2 => 'LOCKED FACE DOWN · ' + s2.agent },")
rep("  ttl: { viewing: 90000,", "  ttl: { sealed: 90000, viewing: 90000,")
rep("  raise(seatId, kind, call, detail){ if (!this.VOCAB[kind]) return null;",
    "  raise(seatId, kind, call, detail){ if (!this.VOCAB[kind]) return null;\n    /* R56 · while a call's window is open nothing of a seat's decision leaves the seat: no size, no confidence, no verdict — only that it has locked */\n    if (call && SEAL.isOpen(call)) { if (SEAL.HIDE_KINDS.includes(kind)) kind = 'sealed'; if (SEAL.BLANK_KINDS.includes(kind) || kind === 'sealed') detail = ''; }")
rep("  ALL.forEach(seat => { if (seat === ME) return;\n    const pend = seatPending(seat, now), acted = seatJustActed(seat, now);",
    "  ALL.forEach(seat => { if (seat === ME) return;\n    const pend = seatPending(seat, now), acted = seatJustActed(seat, now);\n    if (pend && SEAL.isOpen(pend.call)) { INTENT.raise(seat.id, SEAL.lockedFor(seat, pend.call, DECK[pend.call.id], performance.now()) ? 'sealed' : 'studying', pend.call, ''); return; }")

# ---- inventory 12 · the R19 eval → the R56–R58 evals
i = s.index("  // 9 · R19 first look rotates evenly"); j = s.index("\n", s.index("add('R19 · first look rotates evenly'"))
s = s[:i] + "  // 9 · R56–R58 · the turn is a sealed reveal (replaces the retired R19 eval)\n  SEAL.evals().forEach(x => add(x.name, x.ok, x.detail));" + s[j:]

# ---- R58 · the featured seat on the room's tiles: a ring, nothing more
rep("return '<div class=\"tile' + (me ? ' me' : '') + (me && camStream ? ' camon' : '')", "const ft = FEATURE.now(); return '<div class=\"tile' + (me ? ' me' : '') + (ft === s ? ' feat' : '') + (me && camStream ? ' camon' : '')")
rep("#ar2 .tile.me .face{box-shadow:", "#ar2 .tile.feat::after{content:'';position:absolute;inset:-3px;border-radius:10px;border:2px solid #FFB020;pointer-events:none} #ar2 .tile.me .face{box-shadow:")

# ---- a call whose window has flipped never lands again as a fresh card
rep("(!DECK[c.id] ? (!myEntryFor(c, t) && SP.ticketOutcomeAt(M, c, t).outcome === 'OPEN')", "(!DECK[c.id] ? (!myEntryFor(c, t) && !(SEAL.win[c.id] && SEAL.win[c.id].done) && SP.ticketOutcomeAt(M, c, t).outcome === 'OPEN')")
# ---- a window that has run out stays on the deck until its flip has been drawn
rep("((DECK[c.id].landed + c.consent * 1000 > now && !DECK[c.id].decided && !myEntryFor(c, t)) || DECK[c.id].holdUntil > now ||", "((DECK[c.id].landed + c.consent * 1000 > now && !DECK[c.id].decided && !myEntryFor(c, t)) || (DECK[c.id].sealOpen && !DECK[c.id].sealDone) || DECK[c.id].holdUntil > now ||")
# ---- while locked, the card shows the lock, not the ruler
rep(".card.sealed .sealbar{display:flex} .card.sealed .cta{display:none}", ".card.sealed .sealbar{display:flex} .card.sealed .cta,.card.sealed .rface{display:none}")
open(DST, 'w').write(s)
print('written', len(s))
print(len(FAILS)); [print(' ',x) for x in FAILS]
