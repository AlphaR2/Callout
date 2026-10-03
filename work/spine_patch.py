import sys
p=sys.argv[1]; s=open(p).read()
def rep(a,b,need=True):
    global s
    c=s.count(a)
    if c!=1:
        if need: raise SystemExit('MISSING %d %s'%(c,a[:70]))
        print('skip',a[:60]); return
    s=s.replace(a,b)
rep("""  let realized = 0, open = [], trades = 0, notional = 0, risk = 0, contracts = 0, brier = 0, judged = 0, missed = 0, fees = 0, slip = 0; const byInst = {};
  for (const e of seat.entries) { if (e.t > t) break;""","""  let realized = 0, open = [], trades = 0, notional = 0, risk = 0, contracts = 0, brier = 0, judged = 0, missed = 0, fees = 0, slip = 0; const byInst = {};
  /* R46 · liquidation at the floor: once a seat is out, its open lots are closed at that moment — nothing it held keeps moving its book */
  const liq = seat.outAt && t >= seat.outAt ? seat.outAt : null, tv = liq || t;
  for (const e of seat.entries) { if (e.t > t) break;""")
rep("const j = ticketOutcomeAt(M, e.call, t); const pnl = e.amt * e.lev * (j.pts / e.call.stop); const sym = e.call.instrument || SYMBOL; byInst[sym] = (byInst[sym] || 0) + pnl; if (j.outcome === 'OPEN') open.push({ e, j, pnl }); else realized += pnl; }",
    "const j = ticketOutcomeAt(M, e.call, tv); const pnl = e.amt * e.lev * (j.pts / e.call.stop); const sym = e.call.instrument || SYMBOL; byInst[sym] = (byInst[sym] || 0) + pnl; if (j.outcome === 'OPEN' && !liq) open.push({ e, j, pnl }); else realized += pnl; }")
rep("""  const net = equity - fees - slip, ror = net / Math.max(risk, RULES.startBalance * RULES.rorFloor);
  return { realized, unreal, equity, gross: equity, fees, slip, net, balance: RULES.startBalance + net,""","""  /* a book cannot lose more than it holds: a loss past zero is the venue's liquidation shortfall, not the seat's balance */
  const raw = equity - fees - slip, shortfall = Math.max(0, -(RULES.startBalance + raw)), net = raw + shortfall, ror = net / Math.max(risk, RULES.startBalance * RULES.rorFloor);
  return { realized, unreal, equity, gross: equity, fees, slip, net, shortfall, liquidated: !!liq, balance: RULES.startBalance + net,""")
rep("  const out = balance <= RULES.startBalance * RULES.floor;","  const out = balance <= RULES.startBalance * RULES.floor || !!liq;")
rep("const step = 5 * 60000; for (let t = M.t0; t <= M.tEnd; t += step) { const b = seatBook(M, seat, t); seat.curve.push({ t, bal: b.balance }); if (b.out) {",
    "const step = 60000; for (let t = M.t0; t <= M.tEnd; t += step) { const b = seatBook(M, seat, t); if ((t - M.t0) % 300000 === 0 || b.out) seat.curve.push({ t, bal: b.balance }); if (b.out) {")
rep("""    const scored = field.map(seat => ({ seat, d: bookAt(seat, r.to).equity - bookAt(seat, r.from).equity, dd: bookAt(seat, r.to).maxDD })).sort((a, b) => b.d - a.d || a.dd - b.dd);""",
"""    /* a seat the floor already took (R6) cannot take a place through the cut: solvent seats rank first, and only they go through (R46) */
    const scored = field.map(seat => { const b1 = bookAt(seat, r.to); return { seat, d: b1.equity - bookAt(seat, r.from).equity, dd: b1.maxDD, bust: !!b1.out }; }).sort((a, b) => (a.bust - b.bust) || b.d - a.d || a.dd - b.dd);""")
# the cut push line differs per file; patch the keep count if the standard form exists
a="    st.cuts.push({ round: r.round, name: r.name, at: r.to, through: scored.slice(0, r.keep).map(x => x.seat), out: scored.slice(r.keep).map(x => ({ seat: x.seat, d: x.d })) });\n    field = scored.slice(0, r.keep).map(x => x.seat); }"
rep(a, "    const keepN = Math.min(r.keep, scored.filter(x => !x.bust).length);\n    st.cuts.push({ round: r.round, name: r.name, at: r.to, keep: r.keep, through: scored.slice(0, keepN).map(x => x.seat), out: scored.slice(keepN).map(x => ({ seat: x.seat, d: x.d, bust: x.bust })) });\n    field = scored.slice(0, keepN).map(x => x.seat); }", need=False)
rep("r.seat.entries.filter(e => e.t <= t).forEach(e => { if (e.kind === 'back') { const j = SP.ticketOutcomeAt(M, e.call, t);",
    "const tv = r.seat.outAt && t >= r.seat.outAt ? r.seat.outAt : t; r.seat.entries.filter(e => e.t <= t).forEach(e => { if (e.kind === 'back') { const j = SP.ticketOutcomeAt(M, e.call, tv);", need=False)
open(p,'w').write(s); print('patched', p)
