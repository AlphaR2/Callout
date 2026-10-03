"""EarnDuel V5 · the adopted rules, applied to the shared engine (Arena and Producer alike).
EarnDuel Score ranking, 15% drawdown cap, cuts by score, copies from $10 capped at 1.5% of liquidity,
the table blind retired, the evals that named the old rank amended, simulated seats sized for the cap."""
import re
def apply(s, one):
    # ---- engine: the adopted rules ----
    s = one(s, "const RULES = { startBalance: 10000, floor: 0.5,", "const RULES = { startBalance: 10000, floor: 0.5, ddCap: 0.15, copyCapPct: 0.015, copyMin: 10,", 'rules')
    s = one(s, "let peak = RULES.startBalance, maxDD = 0; for (const c of seat.curve) { if (c.t > t) break; peak = Math.max(peak, c.bal); maxDD = Math.max(maxDD, peak - c.bal); } peak = Math.max(peak, balance); maxDD = Math.max(maxDD, peak - balance);\n  const out = balance <= RULES.startBalance * RULES.floor || !!liq;",
        "/* EarnDuel · drawdown is measured from the peak, in percent; a 15% drawdown takes the seat out */\n  let peak = RULES.startBalance, maxDD = 0, ddFrac = 0; for (const c of seat.curve) { if (c.t > t) break; peak = Math.max(peak, c.bal); maxDD = Math.max(maxDD, peak - c.bal); ddFrac = Math.max(ddFrac, (peak - c.bal) / peak); } peak = Math.max(peak, balance); maxDD = Math.max(maxDD, peak - balance); ddFrac = Math.max(ddFrac, (peak - balance) / peak);\n  const out = ddFrac >= RULES.ddCap - 1e-9 || !!liq;", 'dd')
    s = one(s, "ror = net / Math.max(risk, RULES.startBalance * RULES.rorFloor);\n  return { realized,",
        "ror = net / Math.max(risk, RULES.startBalance * RULES.rorFloor);\n  /* the EarnDuel Score: 50 + 50·tanh(Calmar ÷ 4), Calmar = return % ÷ max drawdown % (floor 1%) */\n  const retPct = net / RULES.startBalance * 100, ddPct = ddFrac * 100, calmar = retPct / Math.max(ddPct, 1), ed = 50 + 50 * Math.tanh(calmar / 4);\n  return { retPct, ddPct, calmar, ed, realized,", 'ed')
    s = one(s, "return { seat: s, book: b, score: b.net, ror: b.ror, cal: b.cal, out: b.out }; }); rows.sort((a, b) => (a.out - b.out) || (b.ror - a.ror) ||",
        "return { seat: s, book: b, score: b.net, ror: b.ror, ed: b.ed, cal: b.cal, out: b.out }; }); rows.sort((a, b) => (a.out - b.out) || (b.ed - a.ed) ||", 'standings')
    s = one(s, "((b.ror || 0) - (a.ror || 0)) || (b.score - a.score)", "((b.ed || 0) - (a.ed || 0)) || (b.score - a.score)", 'standingsLive')
    s = one(s, "return { seat, d: b1.equity - bookAt(seat, r.from).equity, dd: b1.maxDD, bust: !!b1.out }; }).sort((a, b) => (a.bust - b.bust) || b.d - a.d || a.dd - b.dd);",
        "return { seat, d: b1.equity - bookAt(seat, r.from).equity, dd: b1.maxDD, ed: b1.ed || 0, bust: !!b1.out }; }).sort((a, b) => (a.bust - b.bust) || (b.ed - a.ed) || b.d - a.d || a.dd - b.dd);", 'cuts')
    # riders: copies from $10, capped at 1.5% of the market's liquidity
    s = one(s, "const RIDERS = { ticket: 25, capX: 10, picks: {},", "const RIDERS = { ticket: 10, capPct: 0.015, picks: {},\n  /* the market's liquidity: traded notional over the hour before the call (the venue's depth is a seam) */\n  liqOf(c){ const Mc = SP.marketOf(c) || M, inst = SP.instrumentOf(c), i = SP.idxAt(Mc, c.born), t0 = c.born - 3600000; let v = 0; for (let k = i; k >= 0 && Mc.events[k].t >= t0; k--) v += Mc.events[k].q * Mc.events[k].p * (inst.pointValue || 1); return v; },\n  capOf(c, R){ return this.capPct * (R && R.liq != null ? R.liq : this.liqOf(c)); },", 'riders')
    s = one(s, "want = back ? x.n * this.ticket : 0, cap = back ? this.capX * st.risk : 0,", "want = back ? x.n * this.ticket : 0, cap = back ? this.capOf(c, R) : 0,", 'riders cap')
    s = one(s, "return { crowd: p.crowd, ticket: this.ticket, capX: this.capX, bySeat: by }; },", "return { crowd: p.crowd, ticket: this.ticket, capPct: this.capPct, bySeat: by }; },", 'riders ret')
    s = one(s, "pooled and capped at ' + R.riders.capX + '× the player\\'s risk;", "pooled, from $' + R.riders.ticket + ' a copy, and capped at ' + (R.riders.capPct * 100).toFixed(1) + '% of the market\\'s liquidity so copiers never move the price;", 'riders note')
    s = one(s, "dry(){ const R = { px: 100, void: null, seats:", "dry(){ const R = { px: 100, void: null, liq: 100000, seats:", 'dry liq')
    s = one(s, "const ok = a.filled === 2000 && Math.abs(a.scale - 2000 / 15000) < 1e-9 && b.filled === 7500 && b.scale === 1 && cc.filled === 0 && a.px === 100 && b.px === 100;\n    return { ok, detail: '600 riders on a $200 back capped to $2,000 (each at ' + Math.round(a.scale * 100) + '%), 300 on a $5,000 back filled in full, 100 on a pass filled nothing' }; } };",
        "const ok = a.filled === 1500 && Math.abs(a.scale - 1500 / 6000) < 1e-9 && b.filled === 1500 && Math.abs(b.scale - .5) < 1e-9 && cc.filled === 0 && a.px === 100 && b.px === 100;\n    return { ok, detail: 'liquidity $100,000 → cap $1,500 a seat: 600 riders × $10 capped to $1,500 (each at ' + Math.round(a.scale * 100) + '%), 300 × $10 capped to $1,500 (each at ' + Math.round(b.scale * 100) + '%), 100 on a pass filled nothing' }; } };", 'dry ok')
    # the table: the blind is retired (entry is free); the house puts up the pot in season points
    s = one(s, "blind: 5, settled: new Set(), locks: {}, deal(c){ if (!this.on || this.call === c) return; this.call = c; this.pot = this.blind * (LIVEST.invited.size + 1); PTS -= this.blind; persist(); toast('DEALT · BLIND −' + this.blind + ' · POT ' + this.pot);",
        "blind: 0, house: 10, settled: new Set(), locks: {}, deal(c){ if (!this.on || this.call === c) return; this.call = c; this.pot = this.house * (LIVEST.invited.size + 1); persist(); toast('DEALT · THE HOUSE POT IS ' + this.pot + ' PTS');", 'table')
    # the evals that named the old rank
    s = one(s, "add('Rank is on net', (() => { const live = rows.filter(r => !r.out); return live.every((r, i) => i === 0 || live[i - 1].ror >= r.ror - 1e-9) && live.every(r => r.score === r.book.net); })(), 'the standings\\' score is the net figure and the order is net return on risk');",
        "add('Rank is on net', (() => { const live = rows.filter(r => !r.out); return live.every((r, i) => i === 0 || live[i - 1].ed >= r.ed - 1e-9) && live.every(r => r.score === r.book.net && Math.abs(r.book.ed - (50 + 50 * Math.tanh((r.book.net / RULES.startBalance * 100) / Math.max(r.book.ddPct, 1) / 4))) < 1e-9); })(), 'the dollars shown are net; the order is the EarnDuel Score built from net return % over max drawdown % (amended, EarnDuel V5)');", 'eval net')
    s = one(s, "add('Rank is return on risk, not raw dollars', live.every((r, i) => i === 0 || live[i - 1].ror >= r.ror - 1e-9), 'survivors are ordered by equity ÷ capital at risk (R4 as amended); the dollar figure is shown, not ranked on');",
        "add('Rank is the EarnDuel Score, not raw dollars', live.every((r, i) => i === 0 || live[i - 1].ed >= r.ed - 1e-9), 'survivors are ordered by 50 + 50·tanh(Calmar ÷ 4) (R4 as amended for EarnDuel V5); the dollar figure is shown, not ranked on');\n  add('A 15% drawdown takes a seat out', ALL.every(x => { const b = SP.seatBook(M, x, UI.t); return b.out === (b.ddPct >= RULES.ddCap * 100 - 1e-6 || !!b.liquidated); }), 'out ⇔ max drawdown ≥ ' + RULES.ddCap * 100 + '% or liquidated, for every seat (replaces the 50% balance floor)');", 'eval ror')
    # words that named the old floor
    s = s.replace("notify('dn', 'YOU ARE OUT', 'BALANCE FLOOR HIT · ' + usd(RULES.startBalance * RULES.floor));", "notify('dn', 'TAPPED OUT', 'DRAWDOWN CAP HIT · ' + RULES.ddCap * 100 + '% FROM YOUR PEAK');")
    s = s.replace("toast('YOU ARE OUT · BALANCE FLOOR'); return; }", "toast('TAPPED OUT · 15% DRAWDOWN CAP'); return; }")
    s = re.sub(r"RULES\.floor \* 100\) \+ '% of start", "RULES.ddCap * 100) + '% drawdown from the peak", s)
    s = s.replace("Ranked by P&amp;L; eliminated seats sink; ties by calibration (Brier, lower is better).", "Ranked by the EarnDuel Score; seats out on the 15% drawdown cap sink; ties by net dollars, then calibration.")
    s = s.replace("$('boardSheet').innerHTML = '<div class=\"note\">", "$('boardSheet').innerHTML = (typeof ED !== 'undefined' && ED && ED.boardHTML) ? ED.boardHTML(rows) : '<div class=\"note\">")
    # simulated seats size for a 15% drawdown cap (was sized for a 50% floor): perps at 2–5×, spot risk 1.5–4% a call
    s = one(s, "lev: seat.nerve > .8 ? 10 : (rnd() < .5 ? 5 : 2), asked: c.size", "lev: seat.nerve > .8 ? 5 : (rnd() < .5 ? 3 : 2), asked: c.size", 'sim perp')
    s = one(s, "amt: Math.round(RULES.startBalance * (0.02 + rnd() * .05) / 50) * 50", "amt: Math.round(RULES.startBalance * (0.015 + rnd() * .025) / 50) * 50", 'sim spot')

    return s
