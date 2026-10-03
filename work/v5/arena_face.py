"""V6 · the player face is the Arena: the Arena build's script and markup patches, applied to the Producer's source.
Copied from build_arena5.py (the conviction chip is left out: its anchor is Arena-only)."""
from retone import retone_js
def apply(s, one):
    # the crawl: the handbook's ticker item (trader · action · symbol · size)
    s = one(s, "const row = f => '<span class=\"lrow' + (f.me ? ' me' : '') + '\"><span class=\"lwho\">' + f.who + '</span> <b class=\"lpn ' + (f.e.kind === 'back' ? 'up' : 'dn') + '\">' + (f.e.kind === 'back' ? (f.e.call.side === 'SHORT' ? '↓ SHORTED' : '↑ LONGED') : (f.e.missed ? '· MISSED' : '✕ PASSED')) + '</b> <span class=\"lwho\">' + f.e.call.agent + (f.e.kind === 'back' ? ' ' + usd(f.e.amt) + ' × ' + f.e.lev : '') + '</span></span>';",
        "const row = f => '<span class=\"lrow' + (f.me ? ' me' : '') + '\"><span class=\"lwho\">' + (f.me ? 'You' : f.who) + '</span><b class=\"lpn ' + (f.e.kind === 'back' && f.e.call.side !== 'SHORT' ? 'up' : 'dn') + '\">' + (f.e.kind === 'back' ? (f.e.call.side === 'SHORT' ? '↓ SHORTED' : '↑ LONGED') : (f.e.missed ? '× MISSED' : '× PASSED')) + '</b><span class=\"lwho\">' + f.e.call.agent + '</span>' + (f.e.kind === 'back' ? '<span class=\"amt\">' + usd(f.e.amt) + ' × ' + f.e.lev + '</span>' : '') + '</span>';", 'crawl')
    # the stamps speak the card's states: FILLED, PASSED, EXPIRED
    s = one(s, "stamp.textContent = (j.outcome === 'OPEN' ? 'BACKED' : j.outcome) + ' · ' + fmtUSD(mine.amt * mine.lev * j.pts / c.stop);", "stamp.textContent = (j.outcome === 'OPEN' ? 'FILLED' : j.outcome) + ' · ' + fmtUSD(mine.amt * mine.lev * j.pts / c.stop);", 'stamp back')
    s = one(s, "mine.missed ? 'MISSED' : 'PASS'; } }", "mine.missed ? 'EXPIRED' : 'PASSED'; if (!mine.void && mine.why !== 'gate' && mine.why !== 'out') d.el.classList.add('passcard'); } }", 'stamp pass')
    # the conveyor's width drives how many sealed cards the hand holds: three on a desk, three on a phone
    s = one(s, "sealedScale: () => innerWidth < 560 ? .52 : .62, cardW: () =>", "sealedScale: () => 1, cardW0: () =>", 'tape w')
    s = s.replace("const TAPE = { off: 0,", "const TAPE = { cardW: () => (typeof ED !== 'undefined' && ED && ED.layout === 'portrait') ? Math.round(((wrap && wrap.clientWidth) || 390) / 3) - 16 : 212, off: 0,", 1)
    
    # the consent sheet (19:2329): CONFIRM · side · pair @ price · venue · the clock; outcome chips; HOLD TO SIDE
    s = one(s, "$('pTok').textContent = c.side + ' ' + (c.instrument || SP.SYMBOL) + ' @ ' + fpx(c) + ' · ' + c.venue;",
        "$('pTok').innerHTML = '<span class=\"side ' + c.side.toLowerCase() + '\">' + ED.ic(c.side === 'SHORT' ? 'arrowDown' : 'arrowUp') + c.side + '</span><b>' + ED.esc(ED.pairOf(c)) + ' @ ' + fpx(c) + '</b><i>' + ED.esc(venueOf(c).name + ' · ' + venueOf(c).kind) + '</i>'; $('shPay').classList.toggle('long', c.side === 'LONG');", 'pay tok')
    s = one(s, "function payPaint(){ const c = PAY.c, amt = PAY.amt, lev = PAY.lev; $('pRisk').textContent = '−' + usd(amt * lev); $('pTarget').textContent = '+' + usd(amt * lev * c.mult); $('pAmtLab').textContent = c.perp ? 'if the stop is hit · ' + usd(c.size * lev) + ' exposure' : 'if the stop is hit · ' + (amt * lev / (c.stop * RULES.pointValue)).toFixed(1) + ' contracts'; $('pHoldTx').textContent = c.perp ? 'HOLD · LOCK BACK ' + lev + '× ON ' + usd(amt) : 'HOLD · LOCK BACK ' + usd(amt); }",
        "function payPaint(){ const c = PAY.c, amt = PAY.amt, lev = PAY.lev; $('pRisk').textContent = '−' + usd(amt * lev); $('pTarget').textContent = '+' + usd(amt * lev * c.mult); $('pAmtLab').textContent = 'if the stop is hit'; $('pRR').innerHTML = (+c.mult).toFixed(1) + 'R <em>· ' + (c.perp ? usd(c.size * lev) + ' exposure' : SP.qtyFor(c, amt, lev).toFixed(2) + ' contracts') + '</em>'; $('pHoldTx').textContent = c.perp ? 'HOLD TO ' + c.side + ' · BACK ' + lev + '× ON ' + usd(amt) : 'HOLD TO ' + c.side + ' · BACK ' + usd(amt); }", 'payPaint')
    
    s = one(s, '<b>CONSENT · <span id="pTok">—</span><span class="pclock" id="pClock">—</span></b>', '<b><span class="pk">CONFIRM</span><span id="pTok">—</span></b><span class="pexp"><i>LOCKS IN</i><span class="pclock" id="pClock">—</span></span>', 'pay head')
    s = one(s, '<p class="pline"><b id="pRisk">—</b> <span id="pAmtLab">if the stop is hit</span> · <i id="pTarget">—</i> <span id="pLevLab">if it takes</span><span class="pcap2" id="pCap">—</span></p>', '<p class="pline"><span class="oc lo"><b id="pRisk">—</b> <span id="pAmtLab">if the stop is hit</span></span><span class="oc hi"><i id="pTarget">—</i> <span id="pLevLab">if it takes</span></span><span class="oc rr" id="pRR">—</span><span class="pcap2" id="pCap">—</span></p>', 'pay line')
    s, _n = retone_js(s, ['miniChart'])
    return s
