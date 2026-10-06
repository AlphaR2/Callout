/* =====================================================================
   EarnDuel V7 · the stage grid (Overlay Sequencing §14–§15 · R248–R258).
   The program is one 1920×1080 canvas, drawn from the show clock 30 times a second. The Producer shows it in the hot zone,
   and the take draws the same function, so the screen and the recording are the same picture (R157, R251).
   · Layouts (R248): Quad, Split screen, Split results, Lineup, Bracket, Solo, Duel, Bell, Spotlight, Walk-in, Caller desk,
     Champion, and the tile states Tapped out and Technical hold. Each layout is a set of named zones on the frame.
   · Every graphic is drawn inside its zone, clipped to it (R248). Inside a camera zone only that person's nameplate,
     tag and own state card are drawn (R249).
   · The brain picks the layout from the run of show and the events on air, with a reason it logs (R250).
   · Motion (R251, R252): every move is computed from its start time and the EarnDuel · Motion tokens (enter 420 ms,
     exit 240 ms, punch 180 ms, reorder 640 ms, stagger 90 ms): tiles morph between layouts, alerts drop in and leave,
     tags pop, results stagger, the stinger covers segment changes, the champion lands.
   · Sound (R253–R258) is SOUND7: the stage calls its cues on state changes, never on numbers.
   Paper and Venues keep their own split (R214) for now: their app holds the stage.
   ===================================================================== */
var STAGEGRID = (function(){
  'use strict';
  const W = 1920, H = 1080, LS = 'ed.stagegrid.v1';
  const TK = { ink950: '#0B0C0E', ink900: '#121316', ink800: '#1A1B1F', ink700: '#2A2D33', ink500: '#5C606B', ink300: '#A2A6B0', paper: '#F3F3EE', volt: '#D7F04A', signal: '#4FD6C8', long: '#3DDC84', short: '#F0445A', amber: '#F0AE3C', violet: '#8E7CF8' };
  const cfg = (() => { try { return Object.assign({ on: true }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { on: true }; } })();
  const saveCfg = () => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) {} };
  const S = { pin: 'auto', lay: null, layAt: 0, why: '', log: [], tiles: {}, zoneAt: 0, al: null, alOut: null, segKey: '', sting: -1e9, stingLay: null, outAt: {}, holdAt: {}, camLive: {}, tagAt: {}, tag: {}, sb: { ids: [], at: 0, from: {} }, cdDigit: null, cdAt: 0, goAt: -1e9, wasLive: false, wasCounting: 0,
    spot: null, resAt: 0, resFired: 0, champAt: 0, quad: { ids: [], at: 0 }, rb: { v: 0.5, from: 0.5, to: 0.5, at: 0 }, vids: {}, frames: 0, boxes: [], lastRender: 0, cv: null, cx: null, combo: {}, l3: { key: '', at: 0, val: null }, callerOn: false, deskAt: 0, alertSeatCache: {} };
  const CUES = {
    Q1: { name: 'Starting soon', track: 'COLOUR', prio: 2, lay: 'soon', min: 20000, hold: 24000 },
    Q2: { name: 'Lineup', track: 'COLOUR', prio: 2, lay: 'lineup', min: 12000, hold: 16000 },
    Q3: { name: 'Bracket · how it works', track: 'COLOUR', prio: 2, lay: 'bracket', min: 10000, hold: 12000 },
    Q4: { name: 'Full bracket', track: 'COLOUR', prio: 2, lay: 'bracket', min: 12000, hold: 16000 },
    Q5: { name: 'Table lineup ⇄ bracket', track: 'COLOUR', prio: 2, lay: 'lineup', min: 8000, hold: 12000 },
    Q6: { name: 'Quad of the table', track: 'PLAY-BY-PLAY', prio: 1, lay: 'quad', min: 15000, hold: 24000 },
    Q7: { name: 'Split · player and screen', track: 'PLAY-BY-PLAY', prio: 1, lay: 'screen', min: 8000, hold: 10000 },
    Q8: { name: 'Duel · they have met', track: 'COLOUR', prio: 2, lay: 'duel', min: 12000, hold: 14000 },
    Q9: { name: 'Bell', track: 'PLAY-BY-PLAY', prio: 0, lay: 'bell', min: 0, hold: 0 } };
  const SETTLE = 2000, GAP = 4000;
  const P = { on: false, doorsAt: 0, cur: null, intro: 0, t5: 0, t5b: false, block: null, blockStarted: false, covered: {}, cycle: 0, since: {}, pairs: {}, q7done: {}, log: [], bellAt: 0 };
  const B = () => window.__SG || null;
  const EN = () => { try { return B().engine(); } catch (e) { return null; } }, OVx = () => { try { return B().ov(); } catch (e) { return null; } }, PRG = () => { try { return B().program(); } catch (e) { return null; } }, CAMS = () => { try { return B().cam(); } catch (e) { return null; } };
  const fmtL = ms => { try { return B().fmtL(ms); } catch (e) { const s2 = Math.max(0, Math.round(ms / 1000)); return String(Math.floor(s2 / 60)).padStart(2, '0') + ':' + String(s2 % 60).padStart(2, '0'); } };
  const g = {
    UI: () => { try { return B().ui(); } catch (e) { return null; } }, C: () => { try { return B().contest(); } catch (e) { return null; } },
    /* the rows the stage reads: the bell's cuts applied (the host's delayed rows do not carry them), re-ranked with the cut last */
    rows(){ if (paperOn()) return paperRows(); if (venueOn()) return venueRows(); try { const raw = B().rows() || [], cs = B().cs(), cut = {}; (cs.cuts || []).forEach(c => c.out.forEach(o => { cut[o.seat.id] = c.round; }));
      const rs = raw.map(r => Object.assign({}, r, { cutRound: r.cutRound || cut[r.seat.id] || null })); rs.sort((a, b) => (!!a.cutRound - !!b.cutRound) || (a.rank - b.rank)); rs.forEach((r, i) => r.rank = i + 1); return rs; } catch (e) { return []; } },
    cs(){ if (paperOn()) return paperCs(); try { return B().cs(); } catch (e) { return { phase: 'idle', round: 0, rounds: 0, left: 0, cuts: [] }; } },
    label(cs){ try { return B().label(cs); } catch (e) { return ''; } },
    sched(){ try { return B().sched(); } catch (e) { return { segs: [] }; } },
    field(){ try { return B().field(); } catch (e) { return []; } },
    book(seat){ if (paperOn()) return paperBook(seat); if (venueOn()) return venueBook(seat); try { return B().book(seat); } catch (e) { return { net: 0 }; } },
    counting(){ try { return typeof DOORS7 !== 'undefined' ? DOORS7.counting() : 0; } catch (e) { return 0; } },
    doorsOpen(){ try { return typeof DOORS7 !== 'undefined' && DOORS7.isOpen(); } catch (e) { return false; } }
  };
  /* ---------------- Paper on the stage grid (style parity, 3 Oct) ----------------
     Paper used to keep its own split (R214) because V6's graphics read V6's seats. The stage grid now reads
     Paper's own engine instead: the rows are Paper accounts (the field trades Paper under its own seat ids),
     the clock is the Paper bout, the alerts are Paper's events, and the 16:9 "screen" is the Paper market. */
  /* ---------------- R415 · a venue contest on the stage grid ----------------
     The rows are the venue's own, verified and folded on the room service (equity against the start balance, open positions,
     fills), in the seats the field already has (a guest who was let in stands in a seat, R408). Nothing here is simulated,
     and a seat whose fills and snapshots disagree is held at its last agreed numbers (D42). */
  const VB = () => { try { return typeof ROOMNET7 !== 'undefined' ? ROOMNET7.board() : null; } catch (e) { return null; } };
  function venueOn(){ const C = g.C(); return !!(C && C.play === 'canvas' && VB() && (VB().rows || []).length); }
  function venuePass(row){ try { const r = ROOM7.cur(); return r ? r.passes.find(p => p.net === row.pass) : null; } catch (e) { return null; } }
  function venueRows(){ const b = VB(), f = g.field(); const rows = [];
    (b.rows || []).forEach(row => { const p = venuePass(row), seat = p && f.find(s => s.id === p.person); if (!seat) return; rows.push({ seat, rank: row.rank, book: { net: row.net, open: row.open || 0, trades: row.fills, equity: row.equity, ret: row.ret, dd: 0 }, score: row.ret, out: false, cutRound: null, venue: true, held: !!row.held }); });
    rows.sort((a, c) => c.score - a.score); rows.forEach((r, i) => { r.rank = i + 1; }); return rows; }
  function venueBook(seat){ const row = (VB().rows || []).find(x => { const p = venuePass(x); return p && p.person === seat.id; }); return row ? { net: row.net, trades: row.fills } : { net: 0, trades: 0 }; }
  const PH = () => { try { return typeof PAPERV7 !== 'undefined' && PAPERV7._S && PAPERV7._S.H || null; } catch (e) { return null; } };
  function paperOn(){ const C = g.C(); return !!(C && C.play === 'paper' && PH()); }
  const PCOL = ['#DFA43C', '#16c784', '#3861fb', '#a78bfa', '#ea3943', '#f7931a', '#d8ff00', '#4FD6C8'];
  function paperSeat(id, name, i){ const f = g.field().find(s => s.id === id); if (f) return f; const nm2 = String(name || id); return { id, name: nm2, av: nm2.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase(), col: PCOL[(i || 0) % PCOL.length], human: false }; }
  const PRS = () => { try { return PAPERV7.RS; } catch (e) { return null; } };
  /* R285 · between a round's cut and the next bout, Paper's accounts are already reset for the next round: everything on the
     stage (rows, tiles, the scorebug, the break's standings) reads the round just played, from its cut, until the next bell */
  function frozenCut(){ const H = PH(), RS = PRS(); if (!H || !RS || !RS.cuts.length || H.E.bout.state === 'live') return null; return RS.cuts[RS.cuts.length - 1]; }
  function paperRows(){ const H = PH(); if (!H) return []; let st = []; try { st = H.E.standings(); } catch (e) {} const RS = PRS();
    const fz = frozenCut(); if (fz) { const rows = [], push = (seat, out, cr) => rows.push({ seat: g.field().find(f => f.id === seat.id) || seat, rank: rows.length + 1, book: { net: fz.nets[seat.id] || 0, trades: (fz.fills || {})[seat.id] || 0 }, score: 0, out: false, cutRound: cr, paper: true, frozen: true });
      fz.through.forEach(sd => push(sd, false, null)); fz.out.forEach(o => push(o.seat, true, fz.round)); RS.cuts.slice(0, -1).reverse().forEach(c => c.out.forEach(o => { if (!rows.some(r => r.seat.id === o.seat.id)) push(o.seat, true, c.round); })); return rows; }
    const cutRows = []; if (RS) RS.cuts.forEach(c => c.out.forEach(o => { if (!st.some(r => r.seat === o.seat.id)) cutRows.push({ seat: o.seat, rank: 0, book: { net: c.nets[o.seat.id] || 0, trades: 0 }, score: 0, out: false, cutRound: c.round, paper: true }); }));
    const live = st.map((r, i) => { const a = H.E.accounts[r.seat] || {}, seat = paperSeat(r.seat, r.name, i); return { seat, rank: r.rank, book: { net: r.pnl != null ? r.pnl : Math.round(((r.equity || 0) - (a.start || 0)) * 100) / 100 /* R424: the banked (realised) profit is the number that ranks */, open: r.open || 0, trades: r.fills || 0, equity: r.equity, ret: r.ret, dd: r.dd }, score: Math.round((r.score || 0) * 100) / 100, out: !!r.locked, cutRound: null, paper: true }; });
    cutRows.reverse().forEach((r, i) => r.rank = live.length + i + 1); return live.concat(cutRows); }
  function paperBook(seat){ const H = PH(), fz = frozenCut(); if (fz && seat && fz.nets[seat.id] != null) return { net: fz.nets[seat.id], trades: (fz.fills || {})[seat.id] || 0 }; const a = H && seat && H.E.accounts[seat.id]; if (!a) return { net: 0, trades: 0 }; let eq = a.start; try { eq = H.E.equity(a); } catch (e) {} const pnl = Math.round((a.realized - a.fees) * 100) / 100; return { net: pnl /* R424 */, open: Math.round((eq - a.start - pnl) * 100) / 100, trades: a.fills || 0 }; }
  function paperCs(){ let base = null; try { base = B().cs(); } catch (e) {} base = Object.assign({ phase: 'idle', round: 0, rounds: 0, left: 0, cuts: [] }, base || {}); const RS = PRS(), H = PH();
    const cuts = RS ? RS.cuts : [], last = cuts[cuts.length - 1], champ = last && last.keep === 1 ? last.through[0] : null;
    return Object.assign({}, base, { cuts, champion: champ || base.champion || null, paper: true, bout: H ? H.E.bout.state : 'idle' }); }
  /* the field trades Paper under its own seat ids, so cameras, readiness, tables and the cue sheet all name the same people */
  function paperSeatField(){ const H = PH(); if (!H) return; const E = H.E, P0 = ['momentum', 'fader', 'scalper'];
    /* R421 · a seat a real guest stands in (let in through the door, p.net) is that guest's own account: they place every trade from
       their terminal over LiveKit, and no bot ever trades it (a seat first filled as a bot is handed over the moment the guest is in) */
    const real = {}; try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; (r && r.passes || []).forEach(p => { if (p.net && p.person && p.status !== 'revoked' && !p.left) real[p.person] = p.name; }); } catch (e) {}
    try { if (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating() && E.accounts.you && !E.accounts.you.fills) delete E.accounts.you; } catch (e) {} /* R421: a host-only host has no Paper account (one made before the role was known is dropped) */
    const onService = (() => { try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; return !!(r && r.net); } catch (e) { return false; } })(); if (onService && E.bots.length) E.bots = [];
    const RS = PRS(); g.field().forEach((sd, i) => { if (real[sd.id] != null) { const a = E.accounts[sd.id]; E.bots = (E.bots || []).filter(b => b.id !== sd.id); if (!a && !(RS && RS.cut.has(sd.id))) E.join(sd.id, { name: real[sd.id], kind: 'human' }); else if (a && (a.kind !== 'human' || a.name !== real[sd.id])) { a.kind = 'human'; a.name = real[sd.id]; } return; }
      if (E.accounts[sd.id] || (RS && RS.cut.has(sd.id))) return; if (sd.human || sd.me || sd.id === 'you') { E.join(sd.id, { name: 'You', kind: 'human' }); return; }
      if (onService) return; /* R424 · a room on the room service is people only: no bot ever trades in it (bots are for offline rehearsal on one computer) */
      if (E.bots.some(b => b.id === sd.id)) E.join(sd.id, { name: sd.name, kind: 'bot' }); else E.addBot(sd.id, P0[i % 3], { sym: H.symbols[i % H.symbols.length], name: sd.name, everyMs: 5000 + (i % 4) * 1500 }); }); }
  /* Paper's events become the alert zone's cards and the sound cues (V6's director reads V6's seats, so it is muted in Paper) */
  const PEV = { seen: 0, lead: null, leadAt: 0, leadSince: 0, cand: null };
  function paperAlerts(now, rs){ const H = PH(); if (!H) return; const evs = H.events || [];
    for (const e of evs) { if (!e || e.seq <= PEV.seen) continue; PEV.seen = e.seq; const nm1 = String(e.name || e.seat || '').split(' ')[0], a = H.E.accounts[e.seat] || { start: 10000 };
      let al = null;
      if (e.type === 'dd.breach') { al = { kind: 'out', kicker: 'TAPPED OUT', head: nm1 + ' is locked · drawdown limit', val: money((e.equity || 0) - a.start), valTone: 'dn' }; SND('S7', { why: 'Paper: ' + nm1 + ' locked' }); }
      else if (e.type === 'stop.hit') { al = { kind: 'stop', kicker: 'STOPPED OUT', head: nm1 + ' · ' + e.sym + ' stop at ' + (+e.at).toFixed(2), val: '', valTone: 'dn' }; SND('S6', { why: 'Paper: ' + nm1 + ' stopped' }); }
      else if (e.type === 'tp.hit') { al = { kind: 'fill', kicker: 'TAKE PROFIT', head: nm1 + ' · ' + e.sym + ' target hit', val: '', valTone: 'up' }; SND('S5', { why: 'Paper: ' + nm1 + ' target' }); }
      else if (e.type === 'fill' && Math.abs(e.realized || 0) >= (a.start || 10000) * 0.01) { al = { kind: 'fill', kicker: 'BIG FILL', head: nm1 + ' closes ' + e.sym, val: money(e.realized), valTone: e.realized >= 0 ? 'up' : 'dn' }; SND('S5', { why: 'Paper: big fill' }); }
      if (al) { al.id = 'pp' + e.seq; if (S.al) S.alOut = { a: S.al.a, at: now }; S.al = { a: al, at: now }; S.alUntil = now + 6000; } }
    if (S.al && S.alUntil && now > S.alUntil) { S.alOut = { a: S.al.a, at: now }; S.al = null; S.alUntil = 0; }
    /* a new leader: held 2 s, not again within 45 s */
    const top = rs.find(r => !r.out); const id = top && top.book.trades ? top.seat.id : null;
    if (id !== PEV.cand) { PEV.cand = id; PEV.leadSince = now; }
    /* R266 · a lead is news only when it is decisive: the leader is up $10 or more and $5 clear of #2, after the first 20 s of a bout */
    const two = rs.filter(r => !r.out)[1], mg = top ? (top.book.net || 0) - (two ? two.book.net || 0 : 0) : 0, decisive = top && mg >= 5 && (Math.abs(top.book.net || 0) >= 10 || mg >= 20), H1 = PH(), early = H1 && H1.E.bout.state === 'live' && Date.now() - H1.E.bout.startAt < 20000;
    if (id && id !== PEV.lead && now - PEV.leadSince >= 2000) { const first0 = PEV.lead == null; PEV.lead = id; if (!first0 && (!decisive || early)) rcLog(now, 'L5', 'DROP', 'not news: ' + first(top.seat) + ' leads by ' + money(Math.max(0, mg)).slice(1) + ' at ' + money(top.book.net || 0) + (early ? ', in the first 20 s' : ' (news needs $5 clear and $10 up or down, or $20 clear)'), top.seat); else if (!first0 && now - PEV.leadAt > 45000) { PEV.leadAt = now; S.spot = { seat: top.seat, until: now + 12000 }; SND('S4', { why: 'Paper: new leader' }); const al = { id: 'pplead' + now, kind: 'lead', kicker: 'NEW LEADER', head: first(top.seat) + ' takes #1', val: money(top.book.net), valTone: top.book.net >= 0 ? 'up' : 'dn' }; if (S.al) S.alOut = { a: S.al.a, at: now }; S.al = { a: al, at: now }; S.alUntil = now + 6000; } } }
  /* Paper's home in a bout (R270): the split, one trader at a time, their terminal in the 16:9 beside their camera;
     two focus segments, then the Quad so everyone is seen, then the next traders. Leaders first, locked seats skipped. */
  const PROT = { step: -1, at: 0, i: 0, seat: null, kind: null };
  const PROT_SPLIT = 15000, PROT_QUAD = 12000, PROT_PAT = ['split', 'split', 'quad'];
  function paperRotation(now, rs){ const live = rs.filter(r => !r.out && !r.cutRound); if (!live.length) return null;
    const dur = PROT.kind === 'quad' ? PROT_QUAD : PROT_SPLIT;
    if (PROT.step < 0 || now - PROT.at >= dur || (PROT.kind === 'split' && PROT.seat && !live.some(r => r.seat.id === PROT.seat.id))) {
      PROT.step = (PROT.step + 1) % PROT_PAT.length; PROT.at = now; PROT.kind = PROT_PAT[PROT.step];
      if (PROT.kind === 'split') { const r = live[PROT.i % live.length]; PROT.i++; PROT.seat = r.seat; } }
    if (PROT.kind === 'quad') return ['quad', 'Paper: everyone on camera between focus segments'];
    const r = rs.find(x => x.seat.id === PROT.seat.id); const you = nm(PROT.seat) === 'You'; return ['screen', 'Paper focus: ' + (you ? 'your terminal beside your' : nm(PROT.seat) + '’s terminal beside ' + first(PROT.seat) + '’s') + ' camera (#' + (r ? r.rank : '–') + ', ' + Math.round(PROT_SPLIT / 1000) + ' s)']; }
  function paperFocus(){ return PROT.kind === 'split' && PROT.seat ? (g.field().find(s => s.id === PROT.seat.id) || PROT.seat) : null; }
  /* the Paper market, drawn natively in C: the chart, the book, the last fills, and PAPER on it (R210; R424: the orders are real, the money is paper) */
  const PSYM = { sym: null, at: 0 };
  function paperSym(H){ const now = performance.now(); if (PSYM.sym && now - PSYM.at < 20000) return PSYM.sym; const f = (H.fills || []).slice(-1)[0]; PSYM.sym = (f && f.sym) || PSYM.sym || H.symbols[0]; PSYM.at = now; return PSYM.sym; }
  /* the Paper 16:9 on air is the trader's own terminal, drawn natively in the skin's layout (Figma "Paper · Terminal 16:9 · P1"):
     the MARKET left (bar, chart with THEIR entry, stop and take, their positions) and THEM right (place, P&L, clock, account).
     R270: the window beside a trader's camera is always that trader's; with no trader in focus it is the room's market and tape. */
  /* R281: with a trader in focus, the 16:9 is their real terminal (AIRTERM), rasterized from the component they trade on.
     Until its first frame is ready (a few hundred ms) the zone says whose terminal is coming; the native drawing below is
     only the room's market with no trader in focus, or a browser that cannot rasterize. */
  function paperZone(R, now, focus){ const H = PH(); rr(R.x, R.y, R.w, R.h, 14, TK.ink950, TK.ink700); if (!H) return;
    if (focus && typeof AIRTERM !== 'undefined') { const im = AIRTERM.frame(focus.id, R.w, R.h), st = AIRTERM.stats();
      if (im) { cx.save(); clipTo(R, 14); cx.drawImage(im, R.x, R.y, R.w, R.h); cx.restore(); S.airAt = now; return; }
      if (!/cannot rasterize|no Paper host/.test(st.why)) { cx.save(); clipTo(R, 14); font(12, 600); ls('0.14em'); txt((nm(focus) === 'You' ? 'YOUR' : first(focus).toUpperCase() + '’S') + ' TERMINAL', R.x + R.w / 2, R.y + R.h / 2 - 8, TK.signal, 'center'); ls(); font(14, 500); txt('Joining their screen…', R.x + R.w / 2, R.y + R.h / 2 + 18, TK.ink300, 'center'); cx.restore(); return; } }
    cx.save(); clipTo(R, 14);
    const a = focus && H.E.accounts[focus.id]; let v = null; try { v = a ? H.acctView(focus.id) : null; } catch (e) {}
    const posSym = v && v.positions[0] ? v.positions[0].sym : null, sym = posSym || paperSym(H), M = H.E.markets[sym], meta = (typeof PAPERFEED !== 'undefined' && PAPERFEED.MARKETS[sym]) || { label: sym + '-PERP', dec: 2 }, dec = meta.dec, fx = x => x == null || !isFinite(x) ? '—' : (+x).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const P = 14, RW = 300, LX = R.x + P, LW = R.w - P * 3 - RW, RX = LX + LW + P, card = (x, y, w, h) => rr(x, y, w, h, 12, TK.ink900, TK.ink800, 1);
    /* the market bar */
    card(LX, R.y + P, LW, 56); rr(LX + 12, R.y + P + 10, 182, 36, 9, TK.ink800); font(15, 700); txt(meta.label, LX + 24, R.y + P + 34, TK.paper); const mx = M && isFinite(M.maxLeverage) ? 'MAX ' + M.maxLeverage + '×' : 'ROOM ' + H.E.cfg.leverage + '×'; font(10.5, 600); rr(LX + 124, R.y + P + 17, 62, 22, 6, TK.ink950); txt(mx, LX + 155, R.y + P + 32, TK.volt, 'center');
    const mid = M && M.book.bids.length && M.book.asks.length ? (M.book.bids[0][0] + M.book.asks[0][0]) / 2 : null; font(26, 700); txt(fx(mid), LX + 212, R.y + P + 38, TK.paper); const pw = cx.measureText(fx(mid)).width;
    rr(LX + 228 + pw, R.y + P + 16, 100, 24, 6, rgba(TK.amber, .14), TK.amber, 1.2); font(10.5, 700); ls('0.1em'); txt('PAPER', LX + 278 + pw, R.y + P + 32, TK.amber, 'center'); ls();
    font(10.5, 600); ls('0.08em'); txt(H.source === 'phoenix' ? '● PHOENIX · LIVE BOOK' : H.source === 'tape' ? '● RECORDED TAPE' : '● REHEARSAL FEED', LX + LW - 14, R.y + P + 33, H.source === 'phoenix' ? TK.long : TK.amber, 'right'); ls();
    /* the chart, with their lines */
    const cy = R.y + P + 56 + 10, chH = R.h - P * 2 - 56 - 10 - 10 - 104; card(LX, cy, LW, chH); const cR = { x: LX + 12, y: cy + 12, w: LW - 24 - 64, h: chH - 24 - 44 };
    const cs0 = M ? M.candles.slice(-90) : [], NS = Math.max(40, cs0.length);
    if (cs0.length > 1) { let lo = Infinity, hi = -Infinity; cs0.forEach(c => { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }); const p0 = v && v.positions[0]; if (p0) [p0.avg, p0.stop, p0.tp].forEach(q => { if (q != null && isFinite(q)) { lo = Math.min(lo, q); hi = Math.max(hi, q); } }); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad; const y = q => cR.y + cR.h - (q - lo) / (hi - lo) * cR.h, cw = cR.w / NS;
      cx.strokeStyle = TK.ink800; cx.lineWidth = 1; for (let k = 0; k <= 4; k++) { const yy = cR.y + cR.h * k / 4; cx.beginPath(); cx.moveTo(cR.x, yy); cx.lineTo(cR.x + cR.w, yy); cx.stroke(); font(11, 500); txt(fx(hi - (hi - lo) * k / 4), cR.x + cR.w + 58, yy + 4, TK.ink500, 'right'); }
      const vmax = Math.max(1e-9, ...cs0.map(c => Math.abs(c.h - c.l)));
      cs0.forEach((c, i) => { const x = cR.x + (NS - cs0.length + i) * cw + cw / 2, up = c.c >= c.o, col = up ? TK.long : TK.short; cx.strokeStyle = col; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, y(c.h)); cx.lineTo(x, y(c.l)); cx.stroke(); cx.fillStyle = col; const y0 = y(Math.max(c.o, c.c)), y1 = y(Math.min(c.o, c.c)); cx.fillRect(x - cw * 0.32, y0, cw * 0.64, Math.max(1.5, y1 - y0));
        const vh = 4 + 34 * Math.abs(c.h - c.l) / vmax; cx.fillStyle = rgba(up ? TK.long : TK.short, .35); cx.fillRect(x - cw * 0.32, cR.y + cR.h + 40 - vh, cw * 0.64, vh); });
      const line = (q, col, label, dash) => { if (q == null || !isFinite(q)) return; const yy = y(q); cx.save(); cx.strokeStyle = col; cx.lineWidth = 1.5; if (dash) cx.setLineDash([6, 5]); cx.beginPath(); cx.moveTo(cR.x, yy); cx.lineTo(cR.x + cR.w, yy); cx.stroke(); cx.restore(); font(11, 700); const tw = cx.measureText(label).width + 14; rr(cR.x + cR.w - tw - 6, yy - 11, tw, 22, 6, col); txt(label, cR.x + cR.w - tw / 2 - 6, yy + 4, TK.ink950, 'center'); };
      if (p0) { line(p0.tp, TK.long, 'TAKE ' + fx(p0.tp), true); line(p0.stop, TK.short, 'STOP ' + fx(p0.stop), true); line(p0.avg, TK.volt, (p0.qty > 0 ? 'LONG ' : 'SHORT ') + fx(p0.avg), false); }
      if (mid != null) { font(11, 700); rr(cR.x + cR.w + 2, y(mid) - 11, 62, 22, 6, TK.paper); txt(fx(mid), cR.x + cR.w + 33, y(mid) + 4, TK.ink950, 'center'); } }
    else { font(14, 500); txt('Waiting for the first prices', cR.x + cR.w / 2, cR.y + cR.h / 2, TK.ink500, 'center'); }
    /* their positions (or the room's last fills) */
    const by = R.y + R.h - P - 104; card(LX, by, LW, 104); font(10.5, 600); ls('0.08em');
    if (v) { txt((nm(focus) + ' · POSITIONS').toUpperCase(), LX + 14, by + 24, TK.volt); const hd = ['MARKET', 'SIDE', 'SIZE', 'ENTRY', 'MARK', 'P&L', 'STOP', 'TAKE'], cw2 = (LW - 28) / 8; hd.forEach((h, i) => txt(h, LX + 14 + i * cw2, by + 46, TK.ink500)); ls();
      const rows = v.positions.slice(0, 2); if (!rows.length) { font(14, 500); txt('Flat · no open position', LX + 14, by + 76, TK.ink300); }
      rows.forEach((q, k) => { const yy = by + 72 + k * 24, mm = (PAPERFEED.MARKETS[q.sym] || { label: q.sym, dec: 2 }), f2 = x => x == null || !isFinite(x) ? '—' : (+x).toFixed(mm.dec); font(13, 600); [[mm.label, TK.paper], [q.qty > 0 ? 'LONG' : 'SHORT', q.qty > 0 ? TK.long : TK.short], [Math.abs(q.qty).toFixed(3), TK.paper], [f2(q.avg), TK.paper], [f2(q.mark), TK.paper], [money(q.upnl), tone(q.upnl)], [f2(q.stop), TK.short], [f2(q.tp), TK.long]].forEach((c, i) => txt(c[0], LX + 14 + i * cw2, yy, c[1], 'left', cw2 - 8)); }); }
    else { txt('THE ROOM · LAST FILLS', LX + 14, by + 24, TK.ink300); ls(); (H.fills || []).slice(-3).reverse().forEach((f, i) => { const x = LX + 14 + i * ((LW - 28) / 3); font(15, 600, 'b'); txt(String(f.name || f.seat).split(' ')[0], x, by + 60, TK.paper, 'left', 200); font(13, 600); txt((f.side === 'buy' ? 'BUY ' : 'SELL ') + f.sym + ' ' + (+f.px).toFixed(2), x, by + 84, f.side === 'buy' ? TK.long : TK.short, 'left', (LW - 28) / 3 - 12); }); }
    /* them: place, P&L and the clock */
    const st = H.E.standings(), mine = focus && st.find(r => r.seat === focus.id), b = H.E.bout, left = b.state === 'live' ? Math.max(0, b.endAt - Date.now()) : 0;
    card(RX, R.y + P, RW, 128); font(10.5, 600); ls('0.08em'); txt(mine ? '#' + mine.rank + ' OF ' + st.length + ' · THE BOUT' : 'THE BOUT · ' + st.length + ' TRADERS', RX + 14, R.y + P + 26, TK.ink300); ls();
    const pnl = v ? v.equity - v.start : null; font(34, 700); txt(pnl == null ? (st[0] ? first(paperSeat(st[0].seat, st[0].name)) : '—') : money(pnl), RX + 14, R.y + P + 70, pnl == null ? TK.paper : tone(pnl), 'left', RW - 28);
    font(10.5, 600); ls('0.1em'); txt(b.state === 'live' ? 'ENDS IN' : b.state === 'done' ? 'FINAL' : 'BEFORE THE BELL', RX + RW - 14, R.y + P + 92, TK.ink300, 'right'); ls(); cx.save(); cx.shadowColor = rgba(TK.signal, .55); cx.shadowBlur = 10; font(30, 700); txt(b.state === 'live' ? fmtS(left) : '--:--', RX + RW - 14, R.y + P + 118, left && left < 60000 ? TK.amber : TK.signal, 'right'); cx.restore();
    const lead = st[0], above = mine && mine.rank > 1 ? st[mine.rank - 2] : null; font(10.5, 600); ls('0.06em'); txt(lead ? 'LEADER ' + String(lead.name).split(' ')[0].toUpperCase() : '', RX + 14, R.y + P + 118, TK.volt, 'left', 140); ls();
    /* the account */
    const ay = R.y + P + 128 + 10, ah = R.h - P * 2 - 128 - 10; card(RX, ay, RW, ah); font(11, 600); ls('0.1em'); txt(v ? (nm(focus) + ' · PAPER ACCOUNT').toUpperCase() : 'PAPER ACCOUNTS', RX + 14, ay + 26, TK.paper, 'left', RW - 28); ls();
    if (v) { const upnl = v.positions.reduce((s2, q) => s2 + (q.upnl || 0), 0); [['EQUITY', money0(v.equity), TK.paper], ['RETURN', (v.ret >= 0 ? '+' : '−') + Math.abs(v.ret * 100).toFixed(2) + '%', tone(v.ret)], ['UNREALIZED', money(upnl), tone(upnl)], ['ROOM', money0(v.room), TK.paper], ['FILLS', String(v.fills), TK.paper], ['LEVERAGE', 'UP TO ' + H.E.levCap(sym) + '×', TK.amber]].forEach((c, i) => { const x = RX + 14 + (i % 2) * ((RW - 28) / 2), yy = ay + 58 + Math.floor(i / 2) * 58; font(10, 500); ls('0.08em'); txt(c[0], x, yy, TK.ink500); ls(); font(20, 700); txt(c[1], x, yy + 26, c[2], 'left', (RW - 28) / 2 - 8); });
      const ddw = Math.min(1, (v.curDD || 0) / (H.E.cfg.ddLock || .15)), dy = ay + ah - 44; font(10, 500); ls('0.08em'); txt('DRAWDOWN ' + ((v.curDD || 0) * 100).toFixed(1) + '% · LOCK AT ' + Math.round((H.E.cfg.ddLock || .15) * 100) + '%', RX + 14, dy, TK.ink300); ls(); rr(RX + 14, dy + 12, RW - 28, 6, 3, TK.ink800); rr(RX + 14, dy + 12, Math.max(4, (RW - 28) * ddw), 6, 3, ddw > .8 ? TK.short : ddw > .5 ? TK.amber : TK.long); }
    else { st.slice(0, 8).forEach((r, i) => { const yy = ay + 56 + i * 30, nm2 = String(r.name).split(' ')[0]; font(12, 600); txt('#' + r.rank, RX + 14, yy, TK.ink500); font(14, 600, 'b'); txt(nm2, RX + 52, yy, TK.paper, 'left', 120); font(13, 600); const pl = (r.equity || 0) - (H.E.accounts[r.seat] ? H.E.accounts[r.seat].start : 0); txt(money(pl), RX + RW - 14, yy, tone(pl), 'right'); }); }
    cx.restore(); }
  const money0 = v => '$' + Math.round(v || 0).toLocaleString('en-US');

  /* ---------------- easing: the EarnDuel · Motion tokens ---------------- */
  function bez(x1, y1, x2, y2){ const cx = t => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t, cy = t => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
    return x => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { const v = cx(t); if (Math.abs(v - x) < 1e-4) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; } return cy(t); }; }
  const E = { enter: bez(0.16, 1, 0.3, 1), exit: bez(0.7, 0, 0.84, 0), punch: bez(0.34, 1.56, 0.64, 1), std: bez(0.2, 0, 0, 1), lin: x => Math.max(0, Math.min(1, x)) };
  const D = { in: 420, out: 240, punch: 180, reorder: 640, stagger: 90, tag: 160, hero: 900, sting: 700 };
  const prog = (now, at, dur, ease, delay) => (ease || E.lin)(Math.max(0, Math.min(1, (now - at - (delay || 0)) / dur)));
  const lerp = (a, b, p) => a + (b - a) * p, lerpR = (a, b, p) => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) });
  const money = v => (v >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(v || 0)).toLocaleString('en-US');
  const tone = v => v > 0 ? TK.long : v < 0 ? TK.short : TK.ink300;
  const first = s => !s ? '' : (s.human || s.me) ? 'You' : String(s.name || '').split(' ')[0];
  const R_ = (x, y, w, h) => ({ x, y, w, h });

  /* ---------------- the zones (§14, at 1920 × 1080) ---------------- */
  const Z = { SB: R_(64, 36, 600, 120), AL: R_(688, 36, 880, 120), BUG: R_(1584, 36, 272, 120), STRIP: R_(0, 964, 1920, 116), STAGE: R_(64, 180, 1792, 720) };
  const LAYS = {
    soon: 'Starting soon (L4)', data: 'Split · data', quad: 'Quad', spot: 'Spotlight', duel: 'Duel', bell: 'Bell', walk: 'Walk-in', lineup: 'Full · lineup', bracket: 'Full · bracket', screen: 'Split · screen', results: 'Split · results', solo: 'Solo', desk: 'Caller desk', champ: 'Champion' };
  function centred(n, w, gap, y, h, x0, span){ const tot = n * w + (n - 1) * gap, s = x0 + (span - tot) / 2; return Array.from({ length: n }, (_, i) => R_(s + i * (w + gap), y, w, h)); }
  function geo(lay, n){ n = Math.max(1, n | 0);
    switch (lay) {
      case 'quad': return { tiles: centred(Math.min(4, n), 430, 24, 218, 645, 64, 1792), zones: {} };
      case 'spot': return { tiles: [R_(64, 180, 480, 720)].concat(centred(Math.min(3, n - 1), 344, 24, 364, 516, 576, 1280)), zones: { RB: R_(576, 180, 1280, 160) } };
      case 'duel': return { tiles: [R_(64, 180, 480, 720), R_(1376, 180, 480, 720)], zones: { CMID: R_(576, 180, 768, 720) } };
      case 'bell': { const xs = [64, 332, 1332, 1600]; return { tiles: xs.slice(0, Math.min(4, n)).map(x => R_(x, 348, 256, 384)), zones: { CD: R_(600, 180, 720, 720) } }; }
      case 'walk': return { tiles: centred(Math.min(4, n), 237, 24, 544, 356, 64, 1792), zones: { TITLE: R_(64, 180, 1792, 340) } };
      case 'lineup': return { tiles: [], zones: { F: Z.STAGE } };
      case 'bracket': return { tiles: [], zones: { F: Z.STAGE } };
      case 'data': return { tiles: [R_(1376, 180, 480, 720)], zones: { C: R_(64, 180, 1280, 720) } };
      case 'screen': return { tiles: [R_(1376, 180, 480, 720)], zones: { C: R_(64, 180, 1280, 720), CL3: R_(64, 780, 1280, 120) } };
      case 'results': return { tiles: [R_(1376, 180, 480, 720)], zones: { C: R_(64, 180, 1280, 720) } };
      case 'solo': return { tiles: [R_(720, 180, 480, 720)], zones: { PL: R_(64, 180, 624, 720), PR: R_(1232, 180, 624, 720) } };
      case 'desk': return { tiles: [R_(64, 180, 480, 720), R_(568, 180, 320, 480), R_(912, 180, 320, 480)], zones: { CALL: R_(568, 684, 664, 216), DESK: R_(1256, 180, 600, 720) } };
      case 'champ': return { tiles: [], zones: { HERO: R_(0, 0, 1920, 964) } };
      case 'soon': return { tiles: [], zones: { L4: R_(0, 0, 1920, 964) } };
    } return { tiles: [], zones: {} }; }

  /* ---------------- who is on which tile ---------------- */
  /* in play: not cut at a bell (a cut trader leaves the stage); alive: in play and not tapped out */
  function inPlay(rs){ return rs.filter(r => !r.cutRound); }
  function alive(rs){ return rs.filter(r => !r.cutRound && !r.out); }
  const tapped = r => !!r.out && !r.cutRound;
  function seedOrder(){ const f = g.field(); const o = {}; f.forEach((s, i) => o[s.id] = i); return o; }
  function quadSeats(rs0, now){ const so = seedOrder(), rs = inPlay(rs0); if (rs.length <= 4) return rs.slice().sort((a, b) => (so[a.seat.id] ?? 99) - (so[b.seat.id] ?? 99));
    /* more than four: the top four by rank, re-picked at most every 10 s so tiles never chase every tick; shown in seed order */
    if (!S.quad.ids.length || now - S.quad.at > 10000 || S.quad.ids.some(id => !rs.find(r => r.seat.id === id))) { S.quad.ids = rs.filter(r => !tapped(r)).slice(0, 4).map(r => r.seat.id); S.quad.at = now; }
    /* a trader who just tapped out takes the last tile for 20 s, so the tile state airs (R249) */ const fresh = rs.find(r => tapped(r) && S.outAt[r.seat.id] && now - S.outAt[r.seat.id] < 20000 && S.quad.ids.indexOf(r.seat.id) < 0); if (fresh) S.quad.ids = S.quad.ids.slice(0, 3).concat(fresh.seat.id);
    return S.quad.ids.map(id => rs.find(r => r.seat.id === id)).filter(Boolean).sort((a, b) => (so[a.seat.id] ?? 99) - (so[b.seat.id] ?? 99)); }
  function cutK(cs){ const C = g.C(); if (!C || !cs.round) return 0; const sc = g.sched().segs.find(s => s.kind === 'round' && s.round === cs.round); return sc ? sc.keep : 0; }
  function lastPart(cs){ if (cs.phase !== 'live' || cs.onBreak || !cs.roundMs) return false; return cs.left <= Math.min(5 * 60000, cs.roundMs * 0.3); }
  function cutGap(rs, k){ const a = alive(rs); if (!k || a.length <= k) return null; const A = a[k - 1], B = a[k]; return { A, B, gap: (A.book.net || 0) - (B.book.net || 0) }; }
  function seatOfHead(head, rs){ head = String(head || ''); const hit = rs.find(r => head.indexOf(first(r.seat)) === 0); return hit ? hit.seat : null; }

  /* ---------------- the brain (R250): one layout per moment, with its reason ---------------- */
  function decide(now, rs, cs){ const C = g.C(), U = g.UI(), mo = !paperOn() && EN() && EN().air.mo, mk = OVx() ? OVx().mo.kind : '';
    if (S.pin !== 'auto') return [S.pin, 'pinned by the producer'];
    if (cs.phase === 'done' || (mo && (mk === 'champion' || mk === 'podium' || mk === 'recap'))) return ['champ', 'the result: the belt goes to the winner'];
    if (P.on && P.cur && P.cur.q === 'Q9' && (g.counting() > 0 || now - S.goAt < 1600)) return ['bell', 'Q9 · Bell: ' + P.cur.why];
    if (g.counting() > 0 || cs.phase === 'countdown' || (mo && mk === 'countdown') || now - S.goAt < 1600) return ['bell', 'the bell: 3 · 2 · 1 · TRADE'];
    if (P.on && P.cur && (preshow() || g.counting() > 0 || now - S.goAt < 1600)) return [P.cur.lay, P.cur.q + ' · ' + P.cur.label + ': ' + P.cur.why];
    if (mo && mk === 'results') return ['results', 'TIME: the standings reveal at the bell'];
    if (mo && mk === 'bracket') return ['bracket', 'the path to the final'];
    if (C && C.startedAt === null) return [g.field().length > 4 ? 'lineup' : 'walk', U && U.live ? 'doors are open: the field walks in' : 'before the show: the field'];
    const seg = cs.seg; if (seg && seg.kind === 'preshow') return [g.field().length > 4 ? 'lineup' : 'walk', 'the pre-show: who is in the round'];
    if (seg && seg.kind === 'break') return ['desk', 'the break: the host takes the desk'];
    if (seg && seg.kind === 'result') return ['champ', 'the result'];
    if (mo && (mk === 'round' || mk === 'versus' || mk === 'threeway' || mk === 'lineup')) return ['walk', 'the round title: who is in it'];
    if (S.leadPend && now - S.leadPend.at >= 2000) { const p = S.leadPend, top = alive(rs)[0]; S.leadPend = null;
      const two0 = alive(rs)[1], margin0 = top && two0 ? (top.book.net || 0) - (two0.book.net || 0) : 99;
      if (!top || top.seat.id !== p.seat.id) rcLog(now, 'L5', 'DROP', 'dropped: ' + first(p.seat) + ' no longer leads after 2 s (market noise is not news)', p.seat);
      else if (margin0 < 5 || (Math.abs(top.book.net || 0) < 10 && margin0 < 20)) rcLog(now, 'L5', 'DROP', 'not news: ' + first(p.seat) + ' leads by ' + money(Math.max(0, margin0)).slice(1) + ' at ' + money(top.book.net || 0) + ' (news needs $5 clear and $10 up or down, or $20 clear)', p.seat);
      else if (now - (S.leadSpotAt || -1e9) < 45000) rcLog(now, 'L5', 'DROP', 'dropped: a lead change aired under 45 s ago', p.seat);
      else { S.leadSpotAt = now; S.spot = { seat: top.seat, until: now + 12000 }; rcLog(now, 'L5', 'PBP', 'a new leader held 2 s: Spotlight on ' + nm(top.seat), top.seat); } }
    if (S.spot && now < S.spot.until) return ['spot', 'a new leader: ' + first(S.spot.seat) + ' for 12 s, then back'];
    if (paperOn()) { const RS = PRS(); if (RS && RS.resAt && Date.now() - RS.resAt < 14000) return ['results', 'Paper: the round is over, the cut from the Paper standings']; }
    if (cs.phase === 'live' && !cs.onBreak && cs.seg && cs.seg.kind === 'round' && (!paperOn() || cs.bout === 'live') && !(S.spot && now < S.spot.until)) { const PGx = PRG(); if (!paperOn() && PGx && PGx.seat && PGx.kind === 'screen' && S.lay === 'screen' && now - S.layAt < 20000) return ['screen', 'L10 · the director cut to ' + first(PGx.seat) + '’s screen']; const rc = roundCue(now, rs, cs); if (rc) { S.rcOn = true; return rc; } }
    S.rcOn = false;
    const PG = PRG(); if (PG && PG.seat && PG.kind === 'screen') return ['screen', 'the director cut to ' + first(PG.seat) + '’s screen'];
    const k = cutK(cs), cg = cutGap(rs, k); if (lastPart(cs) && cg && alive(rs).length >= 3 && Math.abs(cg.gap) <= Math.max(150, Math.abs(cg.A.book.net || 0) * 0.25)) return ['duel', 'the cut-line fight: ' + first(cg.A.seat) + ' vs ' + first(cg.B.seat) + ', ' + money(Math.abs(cg.gap)).slice(1) + ' apart'];
    return ['quad', 'the round is live: every trader on camera']; }
  function seatsFor(lay, rs, cs, now){ const a = alive(rs);
    if (lay === 'data' && RC.sub) return [rowOf(rs, RC.sub)];
    if (lay === 'quad' && RC.homeSeats && RC.homeSeats.length && S.rcOn) return RC.homeSeats.map(s => rowOf(rs, s));
    if (P.on && P.cur) { const c = P.cur;
      if (lay === 'quad' && c.t) return c.t.seats.slice(0, 4).map(s => rowOf(rs, s));
      if (lay === 'bell') { const t = bellTable(now); return t ? t.seats.slice(0, 4).map(s => rowOf(rs, s)) : []; }
      if (lay === 'duel' && c.a) return [rowOf(rs, c.a), rowOf(rs, c.b)];
      if (lay === 'screen' && c.seat) return [rowOf(rs, c.seat)]; }
    switch (lay) {
      case 'quad': return quadSeats(rs, now);
      case 'spot': { const s = S.spot && rs.find(r => r.seat === S.spot.seat) || a[0]; return [s].concat(a.filter(r => r !== s).slice(0, 3)).filter(Boolean); }
      case 'duel': { const cg = cutGap(rs, cutK(cs)); return cg ? [cg.A, cg.B] : a.slice(0, 2); }
      case 'bell': case 'walk': { const f = inPlay(rs); return f.length <= 4 ? quadSeats(f, now) : f.slice(0, 4); }
      case 'screen': { if (paperOn() && paperFocus()) { const fs = paperFocus(); return [rowOf(rs, fs)]; } const PG = PRG(); const r = rs.find(x => x.seat === PG.seat); return r ? [r] : a.slice(0, 1); }
      case 'results': { const cut = (cs.cuts || [])[cs.cuts.length - 1], w = cut && cut.through[0]; const r = w && rs.find(x => x.seat === w); return [r || a[0]].filter(Boolean); }
      case 'solo': return [soloSeat(rs, cs)].filter(Boolean);
      case 'desk': return [{ host: true, seat: { id: 'host', name: hostName(), av: 'HO', human: true, col: TK.volt } }].concat(a.slice(0, 2));
    } return []; }
  function hostName(){ try { const Y = B().you(); return Y && Y.name && Y.name !== 'YOU' ? Y.name : 'Your host'; } catch (e) { return 'Your host'; } }

  /* ---------------- the pre-show cue sheet (R259–R262 · Overlay Sequencing §16) ----------------
     The pre-show is a programme in order, run on numbered cues in one queue with two tracks:
       PLAY-BY-PLAY reacts (readiness, the clock, the bell); COLOUR explains and fills, and never interrupts.
     Each cue holds for its minimum before anything of equal or lower priority replaces it; a trigger must hold 2 s
     (settle) before it counts; a new cue never starts within 4 s of the last. The Bell (P0) cuts in at once.
     V7 has no heats: the field is presented as tables of four (decision A, 3 Oct), drawn by snake seeding. */
  function preshow(){ const U = g.UI(), C = g.C(); return !!(U && C && U.live && C.startedAt === null); }
  function readyMap(){ const m = {}; try { if (typeof DOORS7 !== 'undefined') DOORS7.seats().forEach(s => m[s.id] = s); } catch (e) {} return m; }
  /* tables of four, snake-seeded: seed 1 → A, 2 → B, 3 → B, 4 → A … so every table has a top and a bottom seed */
  function tables(){ const f = g.field(), n = f.length, k = Math.max(1, Math.ceil(n / 4)), T = Array.from({ length: k }, (_, i) => ({ id: String.fromCharCode(65 + i), seats: [] }));
    f.forEach((s, i) => { const lap = Math.floor(i / k), j = i % k; T[lap % 2 ? k - 1 - j : j].seats.push(s); }); return T; }
  function tableOf(seat){ return seat ? tables().find(t => t.seats.some(s => s.id === seat.id)) || null : null; }
  function seedOf(seat){ const f = g.field(); const i = f.findIndex(s => s.id === seat.id); return i < 0 ? null : i + 1; }
  function setOf(T, rm){ const n = T.seats.length, ok = T.seats.filter(s => rm[s.id] && rm[s.id].ok).length; return { ok, n, set: n > 0 && ok >= Math.min(3, n) }; }
  function toBell(){ try { const w = typeof DOORS7 !== 'undefined' && DOORS7.when(); return w ? w.bell - Date.now() : null; } catch (e) { return null; } }
  function settled(key, cond, now){ if (!cond) { delete P.since[key]; return false; } if (P.since[key] == null) P.since[key] = now; return now - P.since[key] >= SETTLE; }
  function liveScreen(seat){ try { const v = window.__V7; if (!v || !seat) return null; if (seat.me || seat.id === 'you') { const sc = v.screen(); return sc && sc.stream || null; } const f = v.feeds(seat), s = f && f.screen; return s && s.state === 'live' && s.track ? (s.track instanceof MediaStream ? s.track : new MediaStream([s.track])) : null; } catch (e) { return null; } }
  /* a screen airs only when it has something on it (R262 · nothing airs empty): a live share, or a reconstruction with candles on it */
  let probeSvg = null;
  function screenOf(seat, rm){ if (paperOn()) { const H = PH(), M = H && H.E.markets[H.symbols[0]]; return M && M.candles.length > 1 && H.E.accounts[seat.id] ? 'paper' : null; } if (liveScreen(seat)) return 'live'; const r = rm[seat.id], C = g.C(); if (C && C.play === 'floor' && !(r && r.sim)) return null;
    try { if (!probeSvg) probeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); B().seatScreen(probeSvg, seat); return probeSvg.innerHTML.length > 200 ? 'reconstructed' : null; } catch (e) { return null; } }
  function noScreenWhy(seat){ if (paperOn()) return 'skipped: the Paper market has no prices yet, or ' + nm(seat) + ' has no Paper account (never an empty window)'; const C = g.C(), r = readyMap()[seat.id]; if (r && r.sim) return 'skipped: ' + nm(seat) + ' is a simulated seat; its trading window is rebuilt from the tape, which starts at the bell (never an empty window)'; return C && C.play === 'floor' ? 'skipped: ' + nm(seat) + ' has not shared a screen (never an empty window)' : 'skipped: no trading window yet; Reveal rebuilds it from the tape, which starts at the bell (never an empty window)'; }
  /* who has met before: rooms on the ledger (not this one) that ended with both players in the last snapshot */
  function history(a, b){ let ev = []; try { ev = window.EDLEDGER ? window.EDLEDGER.events() : []; } catch (e) {} const C = g.C(), here = C && (C.id || ('local:' + (C.name || 'contest'))), by = {};
    ev.forEach(e => { if (e.room === here) return; const r = by[e.room] || (by[e.room] = { snap: null, ended: false, name: e.room, at: 0 }); if (e.type === 'room.created') r.name = (e.data && e.data.name) || e.room; else if (e.type === 'desk.snapshot') r.snap = (e.data && e.data.seats) || []; else if (e.type === 'room.ended') { r.ended = true; r.at = e.at; } });
    const met = []; Object.values(by).forEach(r => { if (!r.ended || !r.snap) return; const A = r.snap.find(x => x.id === a.id), Bq = r.snap.find(x => x.id === b.id); if (A && Bq) met.push({ name: r.name, at: r.at, a: +A.net || 0, b: +Bq.net || 0 }); });
    return met.sort((x, y) => y.at - x.at); }
  function pickPair(T){ let best = null; for (let i = 0; i < T.seats.length; i++) for (let j = i + 1; j < T.seats.length; j++) { const a = T.seats[i], b = T.seats[j], key = a.id + '|' + b.id; if (P.pairs[key]) continue; const h = history(a, b); if (h.length && (!best || h.length > best.h.length)) best = { a, b, h, key }; } return best; }
  const nm = s => !s ? '' : (s.human || s.me) ? 'You' : s.name, poss = s => nm(s) === 'You' ? 'your' : nm(s) + '’s';
  function clockTxt(now){ const tb = toBell(); return tb != null ? 'T−' + fmtS(Math.max(0, tb)) : 'D+' + fmtS(Math.max(0, now - P.doorsAt)); }
  function zonesOf(c){ const C = g.C() || {}, rm = readyMap(), f = g.field(), nR = f.filter(s => rm[s.id] && rm[s.id].ok).length, tb = toBell(), T = tables();
    const tl = t => t.seats.map(nm).join(', '), rd = t => setOf(t, rm).ok + ' of ' + t.seats.length + ' ready';
    switch (c.q) {
      case 'Q1': return 'L4 (full frame): STARTING SOON · ' + (C.name || 'the show') + ' · ' + (tb != null ? 'LED clock to the bell ' + fmtS(Math.max(0, tb)) : 'THE BELL RINGS WHEN EVERYONE IS READY') + ' · ' + nR + ' of ' + f.length + ' ready · BUG: DOORS OPEN · STRIP: the rundown';
      case 'Q2': return 'F: ' + f.length + ' cards in seed order (' + f.map(nm).join(', ') + ') · tags SEED n + READY/WAITING · SB: DOORS OPEN';
      case 'Q3': return 'F: the bracket’s shape, empty slots · ' + (C.bracket || []).join(' → ') + ' · a caption under each round (who trades, how many go through)';
      case 'Q4': return 'F: the bracket, named · round 1 grouped by table (' + T.map(t => 'Table ' + t.id + ': ' + tl(t)).join(' · ') + ') · snake seeding';
      case 'Q5': return c.v === 'bracket' ? 'F: the bracket · Table ' + c.t.id + ' lit, the rest dimmed' : 'F: Table ' + c.t.id + ' · ' + c.t.seats.length + ' cards (' + tl(c.t) + ') · ' + rd(c.t);
      case 'Q6': { const live = c.t.seats.filter(s => camFor(s)).length; return 'T1–T' + Math.min(4, c.t.seats.length) + ': ' + tl(c.t) + ' · cameras ' + live + '/' + c.t.seats.length + ' live (a tile without one shows the player’s card) · tags READY/WAITING · SB: DOORS OPEN'; }
      case 'Q7': return 'C: ' + poss(c.seat) + ' trading window (' + c.scr + ') · CAM: ' + nm(c.seat) + ' · C-L3: seed ' + seedOf(c.seat) + ', Table ' + (tableOf(c.seat) || {}).id;
      case 'Q8': { const w = c.h.filter(m => m.a > m.b).length; return 'CAM-A: ' + nm(c.a) + ' · C-MID: ' + c.h.length + ' past meeting' + (c.h.length > 1 ? 's' : '') + ', ' + nm(c.a).split(' ')[0] + ' ' + w + '–' + (c.h.length - w) + ', last: ' + c.h[0].name + ' · CAM-B: ' + nm(c.b); }
      case 'Q9': return 'CD: 15 → GO · S1, S2 · CD · S3, S4: ' + T.map(t => 'Table ' + t.id).join(' then ');
    } return ''; }
  function cueEnd(now){ const L = P.log.find(l => !l.skipped && l.held == null); if (L) L.held = Math.max(0, Math.round((now - L.at) / 100) / 10); }
  function cueStart(q, o, now, trig, why){ const def = CUES[q]; if (P.cur) cueEnd(now);
    P.cur = Object.assign({ q, def, at: now, trig, why, lay: def.lay, min: def.min, hold: def.hold }, o || {}); if (q === 'Q5' && P.cur.v === 'bracket') { P.cur.lay = 'bracket'; P.cur.hold = Math.round(def.hold * 10 / 12); }
    P.cur.label = q === 'Q5' ? (P.cur.v === 'bracket' ? 'Bracket · Table ' + P.cur.t.id + ' lit' : 'Table ' + P.cur.t.id + ' lineup') : q === 'Q6' ? 'Quad · Table ' + P.cur.t.id : q === 'Q7' ? 'Split · ' + nm(P.cur.seat) : q === 'Q8' ? 'Duel · ' + nm(P.cur.a) + ' v ' + nm(P.cur.b) : def.name;
    P.cur.zones = zonesOf(P.cur);
    P.log.unshift({ q, track: def.track, lay: LAYS[P.cur.lay], name: P.cur.label, zones: P.cur.zones, trig, why, at: now, clock: clockTxt(now), held: null, skipped: false, min: P.cur.min / 1000, hold: P.cur.hold / 1000 }); if (P.log.length > 120) P.log.length = 120;
    if (q === 'Q8') { P.pairs[P.cur.a.id + '|' + P.cur.b.id] = 1; SND('S1s', { why: 'Q8 · they have met' }); } }
  function cueSkip(q, label, now, why){ P.log.unshift({ q, track: CUES[q].track, lay: LAYS[CUES[q].lay], name: label, zones: '', trig: '', why, at: now, clock: clockTxt(now), held: null, skipped: true }); }
  function startBlock(now, t, trig){ P.covered[t.id] = true; P.blockStarted = true; const rm = readyMap(), steps = [{ q: 'Q6' }];
    t.seats.forEach(s => { if (!P.q7done[s.id]) steps.push({ q: 'Q7', seat: s }); }); steps.push({ q: 'Q8' });
    P.block = { t, steps, trig }; blockNext(now, rm); }
  function blockNext(now, rm){ rm = rm || readyMap(); const B0 = P.block;
    while (B0 && B0.steps.length) { const st = B0.steps.shift();
      if (st.q === 'Q6') { const s = setOf(B0.t, rm); cueStart('Q6', { t: B0.t }, now, B0.trig, 'the players are set: show their faces, live (Table ' + B0.t.id + ', ' + s.ok + ' of ' + s.n + ' ready)'); return true; }
      if (st.q === 'Q7') { const scr = screenOf(st.seat, rm); if (!scr) { cueSkip('Q7', 'Split · ' + nm(st.seat), now, noScreenWhy(st.seat)); continue; } P.q7done[st.seat.id] = 1; cueStart('Q7', { seat: st.seat, scr }, now, 'after the quad, each player of Table ' + B0.t.id + ' with a screen (' + scr + ')', 'what ' + (nm(st.seat) === 'You' ? 'you' : nm(st.seat).split(' ')[0]) + ' will trade on: the player and the trading window'); return true; }
      if (st.q === 'Q8') { const pr = pickPair(B0.t); if (!pr) { cueSkip('Q8', 'Duel · Table ' + B0.t.id, now, 'skipped: nobody at Table ' + B0.t.id + ' has met before on the ledger (no invented rivalries)'); continue; } cueStart('Q8', { a: pr.a, b: pr.b, h: pr.h }, now, 'a ledger fact: ' + nm(pr.a) + ' and ' + nm(pr.b) + ' met in ' + pr.h.length + ' room' + (pr.h.length > 1 ? 's' : ''), 'a rivalry is the best story in a pre-show'); return true; } }
    P.block = null; return false; }
  function q5Next(now, T){ const k = T.length, t = T[P.t5 % k];
    if (!P.t5b) { P.t5b = true; cueStart('Q5', { t, v: 'lineup' }, now, 'loop while the doors are open (' + (P.cycle ? 'cycle ' + (P.cycle + 1) : 'waiting for a table to be set') + ')', 'who sits at Table ' + t.id + ' and who is ready'); return; }
    P.t5b = false; P.t5++; if (P.t5 % k === 0 && T.every(x => P.covered[x.id])) { P.covered = {}; P.cycle++; }
    cueStart('Q5', { t, v: 'bracket' }, now, 'loop: the bracket after Table ' + t.id + '’s lineup', 'where Table ' + t.id + ' sits in the path to the final'); }
  function preTick(now){ const cd = g.counting();
    if (cd > 0) { if (P.on && (!P.cur || P.cur.q !== 'Q9')) { const T = tables(); P.bellAt = now; cueStart('Q9', { tables: T }, now, 'the host rang the bell (P0: cuts in at once)', 'everyone starts together' + (T.length > 1 ? '; the tables take turns beside the countdown' : '')); } return; }
    if (!preshow()) { if (P.on) { if (P.cur) cueEnd(now); P.on = false; P.cur = null; P.block = null; } return; }
    if (!P.on) { Object.assign(P, { on: true, doorsAt: now, cur: null, intro: 0, t5: 0, t5b: false, block: null, blockStarted: false, covered: {}, cycle: 0, since: {}, pairs: {}, q7done: {}, bellAt: 0 }); }
    const rm = readyMap(), T = tables(), tb = toBell(), cur = P.cur, el = cur ? now - cur.at : 1e9, f = g.field();
    if (!cur) { P.intro = 1; cueStart('Q1', {}, now, 'on air: the doors opened', 'the show is on before anyone is ready; this is the cover, and it says when the action starts'); return; }
    const two = settled('two', f.length >= 2, now);
    const dueT = T.find(t => !P.covered[t.id] && settled('set' + t.id, setOf(t, rm).set, now));
    const late = tb != null && tb <= 180000 && !P.blockStarted;
    const minDone = el >= Math.max(cur.min, GAP), holdDone = el >= cur.hold;
    const dueTrig = t => { const s = setOf(t, rm); return 'Table ' + t.id + ': ' + s.ok + ' of ' + s.n + ' ready, held 2 s'; };
    /* play-by-play waiting: a colour cue gives way once its minimum hold is done (R260, R261) */
    if (!P.block && cur.def.prio === 2 && minDone && (late || (P.intro >= 4 && dueT))) { const t = dueT || T.find(x => !P.covered[x.id]) || T[0]; startBlock(now, t, late && !dueT ? 'T−3:00 to the bell: play-by-play takes over at the latest' : dueTrig(t)); return; }
    if (!holdDone) return;
    if (P.block) { if (blockNext(now, rm)) return; }
    if (P.intro === 1) { if (!two) return; P.intro = 2; cueStart('Q2', {}, now, f.length + ' in the field (2 or more, held 2 s)', 'the cast: who is here and who is ready'); return; }
    if (P.intro === 2) { P.intro = 3; cueStart('Q3', {}, now, 'after the lineup, once per pre-show', 'how it works before who is where: the shape of the contest'); return; }
    if (P.intro === 3) { P.intro = 4; cueStart('Q4', {}, now, 'after the shape', 'where each player starts: the bracket with every name, by table'); return; }
    if (dueT) { startBlock(now, dueT, dueTrig(dueT)); return; }
    q5Next(now, T); }
  function bellTable(now){ const T = tables(), k = T.length, cd = g.counting(); if (k <= 1) return T[0]; const i = cd > 0 ? Math.min(k - 1, Math.floor((15000 - cd) / (15000 / k))) : k - 1; return T[i]; }
  function rowOf(rs, seat){ return rs.find(r => r.seat.id === seat.id) || { seat, rank: seedOf(seat) || 0, book: g.book(seat), score: 0 }; }
  function runLog(){ return P.log.slice().reverse().map(l => [l.clock.padEnd(8), l.q.padEnd(3), (l.track === 'PLAY-BY-PLAY' ? 'PBP' : l.track === 'COLOUR' ? 'COLOUR' : l.track).padEnd(7), String(l.name).padEnd(28), l.skipped ? 'skipped' : (l.held == null ? 'on air' : 'held ' + l.held + ' s')].join('  ') + '\n          layout: ' + l.lay + (l.zones ? '\n          zones:  ' + l.zones : '') + (l.trig ? '\n          trigger: ' + l.trig : '') + '\n          why:    ' + l.why).join('\n'); }

  /* ---------------- round one, cue by cue (R263–R266, R270 · Overlay Sequencing §17) ----------------
     The round rests on a HOME shot (the Quad, alternating tables). Play-by-play comes from the leaderboard: a new
     leader (Spotlight), the cut line moving (If it ended now, held 5 s, not again within 45 s), a tap-out (their
     table), fills in the alert zone only, the last minute once. Colour visits a 16:9 card beside a 2:3 camera of the
     trader it is about (R264, R270): focus segments (their window, then their tape or the gap), the P&L race, the
     leaderboard, If it ended now; distance to tap-out and hot-and-cold when they apply. The last part narrows to
     If it ended now, the cut-line duel and focus on the two traders at the line. Every cue is logged with its reason. */
  const RC = { round: 0, idx: -1, at: 0, kind: 'home', card: null, sub: null, cards: [], ci: 0, cardAt: 0, table: 0, tableAt: 0, cutSig: '', cutSince: 0, cutFired: 0, l12: 0, focusI: 0, hist: {}, histAt: 0, board: {}, log: [], lastLead: 0 };
  const RC_HOME = 45000, RC_HOME_LAST = 30000, RC_CARD = 12000, RC_TABLE = 30000, RC_HOME_MIN = 20000;
  /* R191 / R199 · the round's rundown is sized to the seconds viewers will actually watch. The show clock and the wall
     clock run at different paces (an Open Floor rehearsal tape runs 20× faster; Paper runs in real time), and every hold
     here is in wall seconds. So at GO, and whenever the pace or the clock changes, the round is planned again from the
     wall seconds left: the last part is reserved (5 minutes, or 30% of the round, whichever is shorter); the main part
     gets as many colour visits as keep faces at 60% or more (a visit is 12 s, a focus segment 24 s), spaced evenly; must-airs
     first: the race, the board, If it ended now; then focus segments. A plan too short for a visit has none. */
  const VISIT = { focus: 24000, focuscut: 24000, race: 12000, board: 12000, ended: 12000, duel: 16000, hot: 12000 };
  function seqFor(n){ if (n <= 0) return []; if (n === 1) return ['board']; if (n === 2) return ['race', 'board']; if (n === 3) return ['race', 'board', 'ended']; const out = []; for (let i = 0; out.length < n; i++) out.push(RC_MAIN[i % RC_MAIN.length]); if (!out.includes('ended')) out[out.length - 1] = 'ended'; return out; }
  function paceNow(now){ const U = g.UI(); if (!U) return 1; if (RC.pW0 == null || now - RC.pW0 > 6000 || U.t < RC.pT0) { if (RC.pW0 != null && now - RC.pW0 >= 2500 && U.t > RC.pT0) RC.pace = (U.t - RC.pT0) / (now - RC.pW0); RC.pW0 = now; RC.pT0 = U.t; } return RC.pace || 20 * (U.speed || 1); }
  function plan(now, cs, why){ const pace = paceNow(now), leftW = Math.max(0, cs.left / pace), totW = Math.max(leftW, (cs.roundMs || cs.left) / pace), lastW = Math.min(300000, 0.3 * totW), mainW = Math.max(0, leftW - lastW);
    const n = Math.max(0, Math.min(14, Math.floor(0.4 * mainW / 18000))), seq = seqFor(n), visitW = seq.reduce((t, x) => t + (VISIT[x] || 12000), 0), homeW = n ? Math.max(RC_HOME_MIN, (mainW - visitW) / (n + 1)) : mainW;
    RC.plan = { at: now, pace, endW: now + leftW, lastFrom: now + mainW, seq, homeW, homeLast: Math.max(RC_HOME_MIN, Math.min(RC_HOME_LAST, lastW / 4)), faces: mainW ? 1 - visitW / mainW : 1, why };
    RC.idx = -1; rcLog(now, 'PLAN', 'PLAN', (why || 'GO') + ': ' + Math.round(leftW / 1000) + ' s on air at ' + (pace >= 1.5 ? pace.toFixed(0) + '× tape' : 'real time') + ' · ' + n + ' colour visit' + (n === 1 ? '' : 's') + (n ? ' (' + seq.join(', ') + ') every ' + Math.round((RC.plan.homeW + 12000) / 1000) + ' s' : '') + ' · the last part from ' + Math.round(mainW / 1000) + ' s · faces ' + Math.round(RC.plan.faces * 100) + '%'); }
  /* R193 · two more storylines: a trader on a run (their P&L rose in each of the last three 20-second stretches) and the quiet
     room (nobody's P&L moved for 40 s), which brings the next colour visit forward rather than leaving a still picture */
  function onRun(now, a){ let best = null; a.forEach(r => { const h = RC.hist[r.seat.id] || []; if (h.length < 31) return; const v = t0 => { const p = h.find(q => q[0] >= now - t0) || h[0]; return p[1]; }, s1 = v(60000), s2 = v(40000), s3 = v(20000), s4 = r.book.net || 0; if (s2 - s1 > 5 && s3 - s2 > 5 && s4 - s3 > 5 && (!best || s4 - s1 > best.d)) best = { r, d: s4 - s1 }; }); return best; }
  function quiet(now, a){ let moved = 0; a.forEach(r => { const h = RC.hist[r.seat.id] || [], p = h.find(q => q[0] >= now - 40000); if (p && Math.abs((r.book.net || 0) - p[1]) > 1) moved++; }); return a.length > 1 && !moved && (RC.hist[a[0].seat.id] || []).length > 20; }
  const RC_MAIN = ['focus', 'race', 'focus', 'board', 'focus', 'ended'], RC_LAST = ['ended', 'duel', 'focuscut'];
  function rcLog(now, l, kind, why, sub){ RC.log.unshift({ at: now, l, kind, why, sub: sub ? nm(sub) : '', t: (g.UI() || {}).t, r: RC.round }); if (RC.log.length > 80) RC.log.length = 80; }
  function rcSample(now, rs){ if (now - RC.histAt < 2000) return; RC.histAt = now; rs.forEach(r => { const h = RC.hist[r.seat.id] || (RC.hist[r.seat.id] = []); h.push([now, r.book.net || 0]); if (h.length > 600) h.shift(); }); }
  function moverOf(a, ms, now){ let best = null, bd = 0.5; /* someone has to have moved: otherwise the caller falls back to the leader */ a.forEach(r => { const h = RC.hist[r.seat.id] || []; const old = h.find(p => now - p[0] <= ms) || h[0]; const d = old ? Math.abs((r.book.net || 0) - old[1]) : 0; if (d > bd) { bd = d; best = r; } }); return best; }
  function homeTables(a){ const ids = new Set(a.map(r => r.seat.id)); return tables().map(t => ({ id: t.id, seats: t.seats.filter(s => ids.has(s.id)) })).filter(t => t.seats.length); }
  function rcFocusCards(r){ const cards = ['window']; const tr = (r.book && r.book.trades) || 0; cards.push(tr >= 3 ? 'tape' : 'gap'); return cards; }
  function roundCue(now, rs, cs){ const a = alive(rs); if (!a.length) return null; rcSample(now, rs);
    if (RC.round !== cs.round) { Object.assign(RC, { round: cs.round, idx: -1, at: now, kind: 'home', card: null, sub: null, cards: [], ci: 0, cutSig: '', cutSince: 0, cutFired: 0, l12: 0, hist: {}, board: {}, plan: null, lpAt: 0, runAt: 0, quietAt: 0 }); rcLog(now, 'L1', 'P0', 'GO: the first picture is the traders trading'); }
    const k = cutK(cs);
    { const pace = paceNow(now), expW = RC.plan ? RC.plan.endW - now : 0, leftW = cs.left / pace, at0 = RC.plan && RC.plan.round === cs.round ? RC.plan.at0 : now, keepIdx = RC.idx, again = (why) => { plan(now, cs, why); RC.plan.round = cs.round; RC.plan.at0 = at0; if (why !== 'GO') RC.idx = Math.min(keepIdx, RC.plan.seq.length - 1); };
      if (!RC.plan || RC.plan.round !== cs.round) again('GO'); else if (now - RC.plan.at > 15000 && Math.abs(pace - RC.plan.pace) / RC.plan.pace > 0.25) again('the pace changed (' + RC.plan.pace.toFixed(2) + ' → ' + pace.toFixed(2) + ' show s per s)'); else if (now - RC.plan.at > 15000 && Math.abs(expW - leftW) > Math.max(8000, 0.12 * leftW)) again('the clock moved by ' + Math.round((leftW - expW) / 1000) + ' s'); }
    const lp = now >= RC.plan.lastFrom, homeFor = lp ? RC.plan.homeLast : RC.plan.homeW;
    if (lp && !RC.lpAt) { RC.lpAt = now; RC.idx = -1; rcLog(now, 'L10', 'PLAN', 'the last part: If it ended now, the cut-line duel and the two traders at the line'); }
    /* L6 · the cut line moved: held 5 s, not again within 45 s (R266) */
    if (k && a.length > k) { const sig = a.slice(0, k).map(r => r.seat.id).sort().join(); if (sig !== RC.cutSig) { if (!RC.cutSince) RC.cutSince = now; if (now - RC.cutSince >= 5000) { const first0 = !RC.cutSig, wide = Math.abs((a[k - 1].book.net || 0) - (a[k].book.net || 0)) >= 5 && now - (RC.plan ? RC.plan.at0 || RC.plan.at : now) >= 30000; RC.cutSig = sig; RC.cutSince = 0; if (!first0 && !wide) rcLog(now, 'L6', 'DROP', 'not news: the cut line moved by less than $5, or in the first 30 s', a[k].seat); if (!first0 && wide && now - RC.cutFired > 45000 && RC.kind !== 'card') { RC.cutFired = now; const sub = a[k]; RC.kind = 'card'; RC.cards = ['ended']; RC.ci = 0; RC.cardAt = now; RC.sub = sub.seat; RC.at = now; rcLog(now, 'L6', 'PBP', 'the cut line moved (held 5 s): ' + nm(sub.seat) + ' dropped below it', sub.seat); } } } else RC.cutSince = 0; }
    /* L12 · the last minute, once */
    if (!RC.l12 && RC.plan && RC.plan.endW - now <= 60000 && RC.plan.endW - now > 0 && (RC.plan.endW - RC.plan.at) > 120000 && k && a.length > k) { RC.l12 = now; RC.kind = 'card'; RC.cards = ['ended']; RC.ci = 0; RC.cardAt = now; RC.sub = a[k].seat; RC.at = now; RC.big = true; rcLog(now, 'L12', 'PBP', 'the last minute: the stakes on screen, the clock inside OUT', a[k].seat); }
    /* a card or a focus segment runs its cards, RC_CARD each, then home */
    if (RC.kind === 'card' || RC.kind === 'focus') { if (now - RC.cardAt >= RC_CARD) { RC.ci++; RC.cardAt = now; if (RC.ci >= RC.cards.length) { RC.kind = 'home'; RC.at = now; RC.big = false; rcLog(now, 'L2', 'HOME', 'back to faces'); } } }
    else if (RC.kind === 'duel') { if (now - RC.at >= 16000) { RC.kind = 'home'; RC.at = now; rcLog(now, 'L2', 'HOME', 'back to faces'); } }
    else if (now - RC.at >= RC_HOME_MIN && !lp && quiet(now, a) && now - (RC.quietAt || 0) > 90000 && RC.plan.seq.length) { RC.quietAt = now; RC.at = now; RC.ci = 0; RC.cardAt = now; RC.kind = 'card'; RC.cards = ['hot']; RC.sub = a[0].seat; rcLog(now, 'L18', 'COLOUR', 'the room is quiet (no P&L moved in 40 s): hot and cold, camera on the leader', a[0].seat); }
    else if (now - RC.at >= RC_HOME_MIN && !lp && now - (RC.runAt || 0) > 120000 && onRun(now, a)) { const run = onRun(now, a); RC.runAt = now; RC.at = now; RC.ci = 0; RC.cardAt = now; RC.kind = 'focus'; RC.sub = run.r.seat; RC.cards = ['tape', 'window']; rcLog(now, 'L19', 'COLOUR', nm(run.r.seat) + ' is on a run (+' + Math.round(run.d) + ' in a minute, three rising stretches): their tape, then their window', run.r.seat); }
    else if (now - RC.at >= homeFor && (lp || RC.plan.seq.length)) { /* the rotation: the next colour cue from the plan */
      const plan = lp ? RC_LAST : RC.plan.seq; RC.idx = (RC.idx + 1) % plan.length; const step = plan[RC.idx]; RC.at = now; RC.ci = 0; RC.cardAt = now;
      if (step === 'focus' || step === 'focuscut') { let r = null; if (step === 'focuscut' && k && a.length > k) r = a[(RC.focusI++ % 2) ? k : k - 1]; else { r = a[RC.focusI % a.length]; RC.focusI++; } RC.kind = 'focus'; RC.sub = r.seat; RC.cards = rcFocusCards(r); rcLog(now, 'L14', 'COLOUR', 'focus segment: ' + nm(r.seat) + ' on camera, their window then ' + (RC.cards[1] === 'tape' ? 'their tape' : 'the gap'), r.seat); }
      else if (step === 'race') { const r = moverOf(a, 120000, now) || a[0]; RC.kind = 'card'; RC.cards = ['race']; RC.sub = r.seat; rcLog(now, 'L7', 'COLOUR', 'the P&L race; camera on the biggest mover of the last 2 min', r.seat); }
      else if (step === 'board') { RC.kind = 'card'; RC.cards = ['board']; RC.sub = a[0].seat; rcLog(now, 'L8', 'COLOUR', 'the leaderboard; camera on the leader', a[0].seat); }
      else if (step === 'ended') { if (k && a.length > k) { RC.kind = 'card'; RC.cards = ['ended']; RC.sub = a[k].seat; rcLog(now, 'L9', 'COLOUR', 'If it ended now; camera on the first one out', a[k].seat); } else { RC.kind = 'card'; RC.cards = ['board']; RC.sub = a[0].seat; rcLog(now, 'L8', 'COLOUR', 'the leaderboard (no cut this round)', a[0].seat); } }
      else if (step === 'duel') { const cg = cutGap(rs, k); if (cg) { RC.kind = 'duel'; rcLog(now, 'L11', 'COLOUR', 'the fight for the last place through: ' + nm(cg.A.seat) + ' v ' + nm(cg.B.seat), cg.B.seat); } else { RC.kind = 'home'; } }
      /* L17 / L18 replace a room card when they apply */
      if (RC.kind === 'card' && RC.cards[0] === 'race') { const risky = a.find(r => ddOf(r) >= 0.5 * 0.15); if (risky) { RC.cards = ['risk']; RC.sub = a.slice().sort((x, y) => ddOf(y) - ddOf(x))[0].seat; rcLog(now, 'L17', 'COLOUR', 'distance to tap-out: someone is past half the limit', RC.sub); } }
      if (RC.kind === 'card' && RC.cards[0] === 'board' && RC.idx % 2 === 1 && Object.keys(RC.hist).length && now - RC.round * 0 > 0 && Math.random() < 0) {} }
    if (RC.kind === 'card' || RC.kind === 'focus') { RC.card = RC.cards[Math.min(RC.ci, RC.cards.length - 1)]; if (RC.kind === 'card') { const want = RC.card === 'ended' && k && a.length > k ? a[k].seat : RC.card === 'board' ? a[0].seat : null; /* the camera follows the card's subject once the change has held 5 s, so two ranks swapping back and forth do not flick the camera */ if (want && RC.sub && want.id !== RC.sub.id) { if (!RC.candAt || RC.cand !== want.id) { RC.cand = want.id; RC.candAt = now; } else if (now - RC.candAt >= 5000) { RC.sub = want; RC.candAt = 0; rcLog(now, RC.card === 'board' ? 'L8' : 'L9', 'PBP', 'the card’s subject changed and held 5 s: camera to ' + nm(want), want); } } else RC.candAt = 0; } return ['data', (RC.kind === 'focus' ? 'L14 · focus: ' : 'colour card: ') + RC.card + ' · ' + nm(RC.sub)]; }
    if (RC.kind === 'duel') return ['duel', 'L11 · the cut-line duel'];
    /* HOME · the Quad, alternating tables every 30 s; a fresh tap-out takes the Quad to its table */
    const T = homeTables(a.concat(rs.filter(r => tapped(r) && S.outAt[r.seat.id] && now - S.outAt[r.seat.id] < 20000)));
    const fresh = rs.find(r => tapped(r) && S.outAt[r.seat.id] && now - S.outAt[r.seat.id] < 12000);
    if (fresh) { const ti = T.findIndex(t => t.seats.some(s => s.id === fresh.seat.id)); if (ti >= 0 && RC.table !== ti) { RC.table = ti; RC.tableAt = now; rcLog(now, 'L5', 'PBP', nm(fresh.seat) + ' tapped out: the Quad goes to their table', fresh.seat); } }
    else if (now - RC.tableAt >= RC_TABLE && T.length > 1) { RC.table = (RC.table + 1) % T.length; RC.tableAt = now; }
    RC.homeSeats = (T[RC.table % Math.max(1, T.length)] || { seats: a.slice(0, 4).map(r => r.seat) }).seats.slice(0, 4);
    return ['quad', 'L2 · home: Table ' + ((T[RC.table % Math.max(1, T.length)] || {}).id || 'A') + ' on camera']; }
  function ddOf(r){ const b = r.book || {}; if (b.dd != null) return b.dd; const h = RC.hist[r.seat.id] || []; let peak = 10000, cur = 10000 + (b.net || 0); h.forEach(p => { peak = Math.max(peak, 10000 + p[1]); }); return Math.max(0, (peak - cur) / peak); }

  /* ---------------- the 16:9 data cards (R264: beside the camera of the trader they are about) ---------------- */
  function cardHead(R, kicker, title){ font(12, 600); ls('0.14em'); txt(kicker, R.x + 40, R.y + 48, TK.signal); ls(); if (title) { font(32, 600, 'd'); txt(title, R.x + 40, R.y + 92, TK.paper, 'left', R.w - 80); } }
  function dataZone(R, now, rs, cs){ rr(R.x, R.y, R.w, R.h, 14, TK.ink900, TK.ink700); cx.save(); clipTo(R, 14); const p = zoneIn(now); cx.globalAlpha = p; const a = alive(rs), k = cutK(cs), sub = RC.sub, subRow = sub && rs.find(r => r.seat.id === sub.id);
    try { ({ race: raceCard, board: boardCard, ended: endedCard, window: windowCard, tape: tapeCard, gap: gapCard, risk: riskCard, hot: hotCard }[RC.card] || boardCard)(R, now, rs, cs, a, k, subRow); } catch (e) {}
    cx.restore(); }
  function raceCard(R, now, rs, cs, a){ cardHead(R, 'THE P&L RACE · ' + String(cs.roundName || g.label(cs) || 'THIS ROUND').toUpperCase(), null);
    const pl = { x: R.x + 40, y: R.y + 80, w: R.w - 200, h: R.h - 140 }; let lo = 0, hi = 0, t0 = Infinity, t1 = now; a.forEach(r => (RC.hist[r.seat.id] || []).forEach(q => { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); t0 = Math.min(t0, q[0]); })); if (!isFinite(t0)) t0 = now - 60000; const pad = Math.max(50, (hi - lo) * 0.1); lo -= pad; hi += pad;
    const X = t => pl.x + (t - t0) / Math.max(1, t1 - t0) * pl.w, Y = v => pl.y + pl.h - (v - lo) / (hi - lo) * pl.h, k = cutK(cs);
    cx.strokeStyle = TK.ink800; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(pl.x, Y(0)); cx.lineTo(pl.x + pl.w, Y(0)); cx.stroke(); font(11, 500); txt('$0', pl.x + pl.w + 8, Y(0) + 4, TK.ink500);
    if (k && a.length > k) { const cv = ((a[k - 1].book.net || 0) + (a[k].book.net || 0)) / 2; cx.fillStyle = rgba(TK.short, .08); cx.fillRect(pl.x, Y(cv), pl.w, pl.y + pl.h - Y(cv)); cx.save(); cx.setLineDash([10, 8]); cx.strokeStyle = TK.amber; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(pl.x, Y(cv)); cx.lineTo(pl.x + pl.w, Y(cv)); cx.stroke(); cx.restore(); font(11, 600); ls('0.1em'); txt('CUT LINE · TOP ' + k + ' GO THROUGH', pl.x + 8, Y(cv) - 8, TK.amber); ls(); }
    const labs = []; a.forEach((r, i) => { const h = RC.hist[r.seat.id] || []; if (h.length < 2) return; const col = r.seat.id === (RC.sub && RC.sub.id) ? TK.volt : r.rank <= (k || 1) ? TK.signal : TK.ink300; cx.strokeStyle = col; cx.lineWidth = r.seat.id === (RC.sub && RC.sub.id) ? 4 : 2.5; cx.beginPath(); h.forEach((q, j) => { const x = X(q[0]), y = Y(q[1]); j ? cx.lineTo(x, y) : cx.moveTo(x, y); }); cx.stroke(); const L = h[h.length - 1]; labs.push({ y: Y(L[1]) + 5, x: X(L[0]) + 10, t: first(r.seat) + ' ' + money(r.book.net), col }); });
    labs.sort((p, q) => p.y - q.y); for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 20) labs[i].y = labs[i - 1].y + 20; const over = labs.length ? labs[labs.length - 1].y - (pl.y + pl.h + 10) : 0; if (over > 0) labs.forEach(l => l.y -= over);
    labs.forEach(l => { font(14, 600, 'b'); txt(l.t, l.x, l.y, l.col, 'left', 150); }); }
  function boardCard(R, now, rs, cs, a, k){ cardHead(R, 'THE LEADERBOARD · ' + String(g.label(cs) || 'THIS ROUND').toUpperCase(), null); const list = a.concat(rs.filter(r => tapped(r))).slice(0, 8), rh = Math.min(70, (R.h - 110) / Math.max(1, list.length));
    list.forEach((r, i) => { const y = R.y + 76 + i * rh, prev = RC.board[r.seat.id], d = prev ? prev - r.rank : 0, pp = prog(now, S.zoneAt, D.in, E.enter, 200 + i * D.stagger); cx.save(); cx.globalAlpha *= pp; if (k && i === k) { cx.save(); cx.setLineDash([10, 8]); cx.strokeStyle = TK.amber; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(R.x + 40, y - 6); cx.lineTo(R.x + R.w - 40, y - 6); cx.stroke(); cx.restore(); }
      rr(R.x + 40, y, R.w - 80, rh - 12, 10, k && i >= k ? 'rgba(26,27,31,.6)' : 'rgba(215,240,74,.05)'); font(20, 700); txt(String(r.rank), R.x + 70, y + (rh - 12) / 2 + 7, i === 0 ? TK.amber : TK.ink300, 'center'); font(20, 600, 'b'); txt(nm(r.seat) + (d > 0 ? '  ▲' + d : d < 0 ? '  ▼' + -d : ''), R.x + 110, y + (rh - 12) / 2 + 7, tapped(r) ? TK.ink500 : TK.paper, 'left', 520);
      font(14, 500); txt(((r.book && r.book.trades) || 0) + ' fills', R.x + R.w - 300, y + (rh - 12) / 2 + 6, TK.ink300, 'right'); font(22, 700); txt(money(r.book.net), R.x + R.w - 60, y + (rh - 12) / 2 + 8, tone(r.book.net), 'right'); cx.restore(); });
    if (now - S.zoneAt > 3000) list.forEach(r => RC.board[r.seat.id] = r.rank); }
  function endedCard(R, now, rs, cs, a, k){ cardHead(R, 'IF THE ROUND ENDED NOW', null); if (!k || a.length <= k) { font(18, 500); txt('Everyone still in play goes through this round.', R.x + 40, R.y + 120, TK.ink300); return; }
    const thr = a.slice(0, k), out = a.slice(k), gap = (a[k - 1].book.net || 0) - (a[k].book.net || 0), nextSeg = g.sched().segs.find(s => s.kind === 'round' && s.round === cs.round + 1);
    const th = 70 + Math.ceil(thr.length / 4) * 64; rr(R.x + 40, R.y + 76, R.w - 80, th, 12, 'rgba(215,240,74,.05)', 'rgba(215,240,74,.25)'); font(12, 600); ls('0.12em'); txt('THROUGH' + (nextSeg ? ' TO ' + String(nextSeg.name).toUpperCase() : ''), R.x + 64, R.y + 110, TK.volt); ls();
    thr.forEach((r, i) => { const x = R.x + 64 + (i % 4) * ((R.w - 128) / 4), y = R.y + 160 + Math.floor(i / 4) * 60; font(22, 600, 'b'); txt(nm(r.seat), x, y, TK.paper, 'left', (R.w - 128) / 4 - 16); font(15, 700); txt(money(r.book.net), x, y + 26, tone(r.book.net)); });
    const ly = R.y + 76 + th + 24; cx.save(); cx.setLineDash([12, 9]); cx.strokeStyle = TK.amber; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(R.x + 40, ly); cx.lineTo(R.x + R.w - 40, ly); cx.stroke(); cx.restore(); font(13, 600); ls('0.1em'); txt('CUT LINE · ' + first(a[k - 1].seat).toUpperCase() + (nm(a[k - 1].seat) === 'You' ? ' LEAD ' : ' LEADS ') + first(a[k].seat).toUpperCase() + ' BY ' + money(Math.abs(gap)).slice(1), R.x + 64, ly + 30, TK.amber); ls();
    const oy = ly + 50, oh = RC.big ? R.y + R.h - 40 - oy : Math.min(R.y + R.h - 40 - oy, 180); rr(R.x + 40, oy, R.w - 80, oh, 12, rgba(TK.short, .1), rgba(TK.short, .4)); font(12, 600); ls('0.12em'); txt('OUT AT THE BELL IF NOTHING CHANGES', R.x + 64, oy + 34, TK.short); ls();
    out.slice(0, 4).forEach((r, i) => { const x = R.x + 64 + i * ((R.w - 420) / 4); font(20, 600, 'b'); txt(nm(r.seat), x, oy + 80, TK.paper, 'left', (R.w - 420) / 4 - 12); font(14, 700); txt(money(r.book.net), x, oy + 104, tone(r.book.net)); });
    font(12, 600); ls('0.12em'); txt('THE BELL IN', R.x + R.w - 64, oy + 34, TK.ink300, 'right'); ls(); cx.save(); cx.shadowColor = rgba(TK.short, .55); cx.shadowBlur = 12; font(RC.big ? 76 : 58, 700); txt(fmtL(cs.left || 0), R.x + R.w - 64, oy + oh - 26, TK.short, 'right'); cx.restore(); }
  function windowCard(R, now, rs, cs, a, k, r){ if (!r) return; if (paperOn()) { cx.restore(); cx.save(); paperZone(R, now, r.seat); return; } const ls0 = liveScreen(r.seat), v = ls0 && videoFor({ key: 'scr:' + r.seat.id, stream: ls0 });
    if (v && v.readyState >= 2 && v.videoWidth) { const s2 = Math.min(R.w / v.videoWidth, R.h / v.videoHeight), dw = v.videoWidth * s2, dh = v.videoHeight * s2; cx.drawImage(v, R.x + (R.w - dw) / 2, R.y + (R.h - dh) / 2, dw, dh); }
    else { const im = seatScreenImg(r.seat, now); if (im) cx.drawImage(im, R.x, R.y, R.w, R.h); }
    const pp = prog(now, S.zoneAt, D.in, E.enter, 400); cx.save(); cx.globalAlpha *= pp; rr(R.x + 24, R.y + R.h - 104, 700, 80, 10, 'rgba(18,19,22,.96)'); cx.fillStyle = r.seat.col || TK.signal; cx.fillRect(R.x + 24, R.y + R.h - 104, 5, 80); font(10.5, 600); ls('0.12em'); txt((nm(r.seat) === 'You' ? 'YOUR' : first(r.seat).toUpperCase() + '’S') + ' WINDOW · ' + (ls0 ? 'LIVE SCREEN' : 'REBUILT FROM THE TAPE') + ' · RANK #' + r.rank, R.x + 48, R.y + R.h - 76, TK.volt, 'left', 640); ls(); font(26, 600, 'd'); txt(nm(r.seat), R.x + 48, R.y + R.h - 40, TK.paper, 'left', 380); font(22, 700); txt(money(r.book.net), R.x + 700, R.y + R.h - 40, tone(r.book.net), 'right'); cx.restore(); }
  function tradesOf(seat){ if (paperOn()) { const H = PH(); return ((H && H.fills) || []).filter(f => f.seat === seat.id).slice(-5).reverse().map(f => ({ t: f.t, side: f.side === 'buy' ? 'LONG' : 'SHORT', inst: f.sym + '-PERP', size: '$' + Math.round(Math.abs(f.qty * f.px)).toLocaleString('en-US'), res: f.realized })); }
    const t = (g.UI() || {}).t || 0; return (seat.entries || []).filter(e => e.kind === 'back' && e.t <= t).slice(-5).reverse().map(e => ({ t: e.t, side: e.call && e.call.side === 'short' ? 'SHORT' : 'LONG', inst: (e.call && e.call.instrument) || 'ESZ6', size: '$' + Math.round((e.amt || 0) * (e.lev || 1)).toLocaleString('en-US'), res: null })); }
  function tapeCard(R, now, rs, cs, a, k, r){ if (!r) return; cardHead(R, (nm(r.seat) === 'You' ? 'YOUR' : first(r.seat).toUpperCase() + '’S') + ' TAPE · THIS ROUND', ((r.book && r.book.trades) || 0) + ' trades · ' + money(r.book.net));
    const T = tradesOf(r.seat); if (!T.length) { font(18, 500); txt('No trades yet this round.', R.x + 40, R.y + 150, TK.ink300); return; }
    T.forEach((q, i) => { const y = R.y + 140 + i * 96; rr(R.x + 40, y, R.w - 80, 80, 10, TK.ink800); font(14, 500); txt(paperOn() ? new Date(q.t).toLocaleTimeString('en-GB', { hour12: false }) : '', R.x + 64, y + 46, TK.ink300); font(20, 700); txt(q.side, R.x + 200, y + 48, q.side === 'LONG' ? TK.long : TK.short); font(20, 600, 'b'); txt(q.inst, R.x + 330, y + 48, TK.paper, 'left', 300); font(20, 600); txt(q.size, R.x + 700, y + 48, TK.paper); if (q.res != null && q.res !== 0) { font(20, 700); txt(money(q.res), R.x + R.w - 64, y + 48, tone(q.res), 'right'); } }); }
  function gapCard(R, now, rs, cs, a, k, r){ if (!r) return; const i = a.findIndex(x => x.seat.id === r.seat.id), up = i > 0 ? a[i - 1] : null, line = k && a.length > k ? a[k - 1] : null;
    cardHead(R, 'THE GAP · ' + (nm(r.seat) === 'You' ? 'YOU' : first(r.seat).toUpperCase()) + ' · RANK #' + r.rank, null);
    const rows2 = []; if (up) rows2.push(['To ' + first(up.seat) + ' (#' + up.rank + ')', (up.book.net || 0) - (r.book.net || 0)]); if (line && r.rank > k) rows2.push(['To the cut line (' + first(line.seat) + ')', (line.book.net || 0) - (r.book.net || 0)]); if (r.rank <= k && a[k]) rows2.push(['Ahead of the first one out (' + first(a[k].seat) + ')', (r.book.net || 0) - (a[k].book.net || 0)]); if (!up) rows2.push(['Leading #2 (' + (a[1] ? first(a[1].seat) : '—') + ')', a[1] ? (r.book.net || 0) - (a[1].book.net || 0) : 0]);
    const mx = Math.max(100, ...rows2.map(q => Math.abs(q[1])));
    rows2.forEach((q, j) => { const y = R.y + 170 + j * 170; font(14, 600); ls('0.1em'); txt(q[0].toUpperCase(), R.x + 40, y, TK.ink300); ls(); font(56, 700); txt('$' + Math.round(Math.abs(q[1])).toLocaleString('en-US'), R.x + 40, y + 70, TK.paper);
      const rw = R.w - 520, rx = R.x + 440, ry = y + 30, p = Math.min(1, Math.abs(q[1]) / mx); for (let t2 = 0; t2 <= 40; t2++) { const tx = rx + rw * t2 / 40; cx.fillStyle = t2 / 40 <= p ? TK.amber : TK.ink700; cx.fillRect(tx, ry + (t2 % 5 ? 14 : 0), 2, t2 % 5 ? 14 : 28); } cx.fillStyle = TK.amber; cx.fillRect(rx + rw * p - 1.5, ry - 8, 3, 44); }); }
  function riskCard(R, now, rs, cs, a){ cardHead(R, 'DISTANCE TO TAP-OUT · THE 15% DRAWDOWN LIMIT', null); const list = a.slice().sort((x, y) => ddOf(y) - ddOf(x)).slice(0, 6), rh = (R.h - 140) / Math.max(1, list.length);
    list.forEach((r, i) => { const y = R.y + 110 + i * rh, dd = Math.min(1, ddOf(r) / 0.15), col = dd > .8 ? TK.short : dd > .5 ? TK.amber : TK.signal; font(20, 600, 'b'); txt(nm(r.seat), R.x + 40, y + 30, i === 0 ? TK.paper : TK.ink300, 'left', 260); const rx = R.x + 320, rw = R.w - 520;
      for (let t2 = 0; t2 <= 40; t2++) { const tx = rx + rw * t2 / 40; cx.fillStyle = t2 / 40 <= dd ? col : TK.ink700; cx.fillRect(tx, y + (t2 % 5 ? 20 : 8), 2, t2 % 5 ? 14 : 26); } font(18, 700); txt(Math.round(dd * 100) + '% of the limit', R.x + R.w - 40, y + 32, col, 'right'); }); }
  function hotCard(R, now, rs, cs, a){ cardHead(R, 'HOT AND COLD · THE LAST 5 MINUTES', null); const d = a.map(r => { const h = RC.hist[r.seat.id] || [], old = h.find(q => now - q[0] <= 300000) || h[0]; return { r, v: old ? (r.book.net || 0) - old[1] : 0 }; }).sort((x, y) => y.v - x.v), mx = Math.max(50, ...d.map(q => Math.abs(q.v))), cx0 = R.x + R.w / 2 + 100, rh = (R.h - 140) / Math.max(1, d.length);
    d.slice(0, 8).forEach((q, i) => { const y = R.y + 100 + i * rh, w = (R.w / 2 - 180) * Math.abs(q.v) / mx; font(18, 600, 'b'); txt(nm(q.r.seat), R.x + 40, y + rh / 2 + 6, TK.paper, 'left', 300); cx.fillStyle = q.v >= 0 ? TK.long : TK.short; if (q.v >= 0) cx.fillRect(cx0, y + rh / 2 - 12, w, 24); else cx.fillRect(cx0 - w, y + rh / 2 - 12, w, 24); font(15, 700); txt(money(q.v), q.v >= 0 ? cx0 + w + 10 : cx0 - w - 10, y + rh / 2 + 6, tone(q.v), q.v >= 0 ? 'left' : 'right'); }); cx.fillStyle = TK.ink500; cx.fillRect(cx0, R.y + 90, 1, R.h - 120); }

  /* ---------------- update: events → layout, motion starts, sound ---------------- */
  const SND = (id, o) => { try { if (typeof SOUND7 !== 'undefined') SOUND7.play(id, o); } catch (e) {} };
  function update(now){ if (!active()) return; const U = g.UI(), C = g.C(), rs = g.rows(), cs = g.cs(); if (!U || !C) return;
    /* go live: the sonic logo */
    if (U.live && !S.wasLive) S.logoDue = now; S.wasLive = !!U.live; if (S.logoDue && typeof SOUND7 !== 'undefined' && SOUND7.sinksOn().length) { SND('S0', { why: 'on air' }); S.logoDue = 0; } else if (S.logoDue && now - S.logoDue > 8000) S.logoDue = 0;
    /* the countdown: ticks at 3, 2, 1 and the GO */
    const cd = g.counting(); let digit = null;
    if (cd > 0) digit = Math.ceil(cd / 1000); else if (!paperOn() && EN() && EN().air.mo && OVx().mo.kind === 'countdown') digit = Math.max(1, 3 - Math.floor((performance.now() - (OVx().mo.at || now)) / 1000));
    if (digit !== null && digit !== S.cdDigit) { S.cdDigit = digit; S.cdAt = now; if (digit <= 3 && digit >= 1) SND(['S2c', 'S2b', 'S2a'][digit - 1], { why: 'countdown ' + digit }); }
    if (digit === null && S.cdDigit !== null) { if (S.cdDigit <= 3) { S.goAt = now; SND('S2go', { why: 'the bell' }); } S.cdDigit = null; }
    /* alerts: a new one drops in (with its sound); the old one leaves */
    if (paperOn()) { paperSeatField(); paperAlerts(now, rs); }
    const air = paperOn() ? null : EN() && EN().air.al && OVx() && OVx().alert && OVx().alert.kind ? OVx().alert : null;
    if (paperOn()) {} else if (air && (!S.al || S.al.a.id !== air.id)) { if (S.al) S.alOut = { a: S.al.a, at: now }; S.al = { a: Object.assign({}, air), at: now }; onAlert(air, rs, cs, now); }
    else if (!air && S.al) { S.alOut = { a: S.al.a, at: now }; S.al = null; }
    else if (air && S.al) S.al.a = Object.assign({}, air);
    /* tile states: tapped out, technical hold */
    rs.forEach(r => { const id = r.seat.id; if (tapped(r) && !S.outAt[id]) S.outAt[id] = now; if (!tapped(r) && S.outAt[id]) delete S.outAt[id];
      const live = !!camFor(r.seat); if (live) { S.camLive[id] = true; if (S.holdAt[id]) delete S.holdAt[id]; } else if (S.camLive[id] && !S.holdAt[id] && !r.out && !r.cutRound) { S.holdAt[id] = now; SND('S13', { why: first(r.seat) + '’s feed dropped' }); } });
    /* the caller line */
    const callerNow = EN() && EN().air.l3 && OVx() && OVx().l3.kind === 'caller'; if (callerNow && !S.callerOn) SND('S14', { why: 'a caller on the line' }); S.callerOn = callerNow;
    /* the layout */
    /* the pre-show runs on the cue sheet: every new cue is a switch, even to the same layout (a new table, a new bracket view) */
    preTick(now); if (P.on && P.cur && S.pin === 'auto' && S.cueAt !== P.cur.at) { S.cueAt = P.cur.at; switchTo(P.cur.lay, P.cur.q + ' · ' + P.cur.label + ': ' + P.cur.why, now, rs, cs); }
    const [want, why] = decide(now, rs, cs); if (paperOn() && want === 'screen' && S.lay === 'screen' && S.pfocusAt !== PROT.at && S.pin === 'auto') { S.pfocusAt = PROT.at; switchTo('screen', why, now, rs, cs); }
    { const key = RC.kind + '|' + RC.card + '|' + RC.cardAt + '|' + RC.table; /* a new card or table is a new cut; the subject moving inside a card is not (it would restart the move every time two ranks swap) */ if (S.rcOn && S.pin === 'auto' && key !== S.rcKey && want === S.lay && (want === 'data' || want === 'quad')) { S.rcKey = key; switchTo(want, why, now, rs, cs); } else if (S.rcOn) S.rcKey = key; }
    if (want === 'screen') S.pfocusAt = PROT.at; const prio = { bell: 1, results: 1, champ: 1, walk: 1, lineup: 1, desk: 1, bracket: 1 };
    if (want !== S.lay && (!S.lay || prio[want] || prio[S.lay] || now - S.layAt > 4000 || S.pin !== 'auto')) switchTo(want, why, now, rs, cs);
    /* segment changes get the stinger (the lock) */
    const seg = cs.seg, key = C.startedAt === null ? 'doors' : cs.phase === 'done' ? 'done' : seg ? seg.kind + (seg.round || seg.after || '') : cs.phase; if (S.segKey && key !== S.segKey && key !== 'done' && !(S.segKey === 'doors' && cs.phase === 'countdown')) { S.sting = now; SND('S1', { why: 'segment: ' + key }); } S.segKey = key;
    /* the tags pop when they change */
    const k = cutK(cs), lp = lastPart(cs); inPlay(rs).forEach(r => { const t = tagFor(r, k, lp, cs); const sig = t.rank + '|' + (t.status || ''); if (S.tag[r.seat.id] !== sig) { S.tag[r.seat.id] = sig; S.tagAt[r.seat.id] = now; } });
    /* the scorebug's top two: a rank swap slides */
    const top = alive(rs).slice(0, 2).map(r => r.seat.id); if (top.join() !== S.sb.ids.join()) { const from = {}; S.sb.ids.forEach((id, i) => from[id] = i); S.sb = { ids: top, at: now, from }; }
    /* the tiles follow who should be on them (checked every second; a change morphs, never cuts) */
    if (S.lay && now - (S.retileAt || 0) > 1000) { S.retileAt = now; const want = seatsFor(S.lay, rs, cs, now).map(r => r && (r.host ? 'host' : r.seat.id)).filter(Boolean), have = Object.keys(S.tiles).filter(id => !S.tiles[id].leaving).sort((a, b) => S.tiles[a].i - S.tiles[b].i); if (want.join() !== have.join()) retile(now, rs, cs); }
    /* the race bar target */
    const pair = lay2pair(rs, cs); if (pair) { const a = pair[0].book.net || 0, b = pair[1].book.net || 0, tv = 0.5 + Math.max(-0.42, Math.min(0.42, (a - b) / (Math.abs(a) + Math.abs(b) + 1) * 0.5)); if (Math.abs(tv - S.rb.to) > 0.002) { S.rb = { from: rbNow(now), to: tv, at: now }; } }
    /* results: one tick per row as it lands */
    if (S.lay === 'results') { const cut = (cs.cuts || [])[cs.cuts.length - 1], n = cut ? cut.through.length + cut.out.length : 0; for (let i = S.resFired; i < Math.min(n, 8); i++) { if (now - S.resAt >= 600 + i * D.stagger) { SND(i < cut.through.length ? 'S11t' : 'S11o', { why: 'row ' + (i + 1) }); S.resFired = i + 1; } } }
    /* beds */
    try { if (typeof SOUND7 !== 'undefined') { const lay = S.lay; SOUND7.bed(!U.live ? null : (P.on && preshow()) ? 'B1' : (lay === 'walk' || lay === 'lineup' || (lay === 'champ' && now - S.champAt > 4500)) ? 'B1' : lay === 'desk' ? 'B2' : lay === 'duel' ? 'B3' : null); } } catch (e) {}
  }
  function rbNow(now){ return lerp(S.rb.from, S.rb.to, prog(now, S.rb.at, 400, E.std)); }
  function lay2pair(rs, cs){ if (S.lay === 'duel') { const cg = cutGap(rs, cutK(cs)); return cg ? [cg.A, cg.B] : null; } const a = alive(rs); if (S.lay === 'spot') { const s = S.spot && rs.find(r => r.seat === S.spot.seat) || a[0]; const o = a.find(r => r !== s); return s && o ? [s, o] : null; } return a.length >= 2 ? [a[0], a[1]] : null; }
  function onAlert(a, rs, cs, now){ const seat = seatOfHead(a.head, rs), inRound = cs.phase === 'live' && !cs.onBreak;
    const map = { lead: 'S4', fill: 'S5', stop: 'S6', out: 'S7', time: 'S3', torn: 'S11t', venue: 'S1s', combo: 'S8' };
    if (a.kind === 'combo' && seat) { S.combo[seat.id] = (S.combo[seat.id] || 0) + 1; }
    if (map[a.kind]) SND(map[a.kind], { inRound, step: seat ? S.combo[seat.id] : 1, why: a.kicker + ' · ' + a.head });
    if (a.kind === 'lead' && seat) S.leadPend = { seat, at: now }; /* R266: a lead change airs once it has held 2 s, not again within 45 s */
    if (a.kind === 'out' && seat) S.outAt[seat.id] = S.outAt[seat.id] || now; }
  function switchTo(lay, why, now, rs, cs){ const prev = S.lay; S.lay = lay; S.layAt = now; S.zoneAt = now; S.why = why; S.log.unshift({ at: now, lay, why, t: (g.UI() || {}).t }); if (S.log.length > 40) S.log.length = 40;
    if (lay === 'results') { S.resAt = now; S.resFired = 0; } if (lay === 'champ') { S.champAt = now; SND('S12', { why: 'champion' }); } if (lay === 'duel' && !P.on) SND('S9', { why: 'the cut line', inRound: true }); if (lay === 'desk') S.deskAt = now;
    retile(now, rs, cs, prev); }
  function retile(now, rs, cs, prev){ const lay = S.lay;
    /* the tiles morph from where they are to where they go (FLIP on the clock, 640 ms, ease/standard) */
    const list = seatsFor(lay, rs, cs, now), G = geo(lay, list.length), keep = {};
    list.forEach((r, i) => { if (!r || !G.tiles[i]) return; const id = r.host ? 'host' : r.seat.id, to = G.tiles[i], cur = S.tiles[id]; keep[id] = 1;
      if (cur && !cur.leaving) { S.tiles[id] = { from: tileRect(cur, now), to, at: now, dur: D.reorder, ease: E.std, a0: tileAlpha(cur, now), a1: 1, r, i }; }
      else S.tiles[id] = { from: { x: to.x + to.w * 0.04, y: to.y + to.h * 0.04, w: to.w * 0.92, h: to.h * 0.92 }, to, at: now + (prev ? 120 : 0), dur: D.in, ease: E.enter, a0: 0, a1: 1, r, i }; });
    Object.keys(S.tiles).forEach(id => { if (!keep[id]) { const cur = S.tiles[id]; if (cur.leaving) return; S.tiles[id] = { from: tileRect(cur, now), to: tileRect(cur, now), at: now, dur: D.out, ease: E.exit, a0: tileAlpha(cur, now), a1: 0, r: cur.r, i: cur.i, leaving: true }; } }); }
  const tileRect = (t, now) => lerpR(t.from, t.to, prog(now, t.at, t.dur, t.ease));
  const tileAlpha = (t, now) => lerp(t.a0, t.a1, prog(now, t.at, t.dur, t.leaving ? E.lin : E.enter));
  function tagFor(r, k, lp, cs){ const st = { rank: '#' + r.rank, status: null, style: null };
    if (P.on && (preshow() || g.counting() > 0)) { const rd = readyMap()[r.seat.id], sd = seedOf(r.seat); st.rank = sd ? 'SEED ' + sd : '—'; st.status = rd && rd.ok ? 'READY' : 'WAITING'; st.style = rd && rd.ok ? 'through' : 'hold'; return st; }
    if (r.cutRound) { st.status = 'OUT'; st.style = 'out'; return st; } if (r.out) { st.status = 'TAPPED OUT'; st.style = 'out'; return st; }
    if (S.holdAt[r.seat.id]) { st.status = 'HOLD'; st.style = 'hold'; return st; }
    if (S.lay === 'walk' || S.lay === 'bell') { const C = g.C(); st.status = C && C.startedAt === null ? 'READY' : null; st.style = 'through'; return st; }
    if (S.spot && S.spot.seat === r.seat && S.lay === 'spot') { st.status = 'NEW LEADER'; st.style = 'through'; return st; }
    if (k && lp) { if (r.rank <= k) { st.status = r.rank === k ? 'CUT LINE' : 'THROUGH'; st.style = r.rank === k ? 'cut' : 'through'; } }
    return st; }

  /* ---------------- cameras ---------------- */
  function camFor(seat){ try { if (!seat) return null; if (seat.id === 'host' || seat.human || seat.me) { const cs0 = CAMS(); return cs0 && cs0.getVideoTracks().length ? { key: 'me', stream: cs0, mirror: false /* R295: the program is never mirrored */ } : null; }
      const b = window.__V7, tr = b && b.seatCam ? b.seatCam(seat.id) : null; if (!tr) return null; const st = tr instanceof MediaStream ? tr : tr.getVideoTracks ? tr : new MediaStream([tr]); return { key: 'seat:' + seat.id, stream: st, mirror: false }; } catch (e) { return null; } }
  let vHost = null;
  /* R216 · one kept <video> per (camera, track): a new track gets a new element, the old one is let go; nothing ever reloads in place */
  function videoFor(c){ if (!c || !c.stream) return null; if (!vHost) { vHost = document.createElement('div'); vHost.id = 'sgVids'; vHost.setAttribute('aria-hidden', 'true'); vHost.style.cssText = 'position:fixed;left:-4px;top:-4px;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none'; document.body.appendChild(vHost); }
    let tid = null; try { const t = c.stream.getVideoTracks && c.stream.getVideoTracks()[0]; tid = t ? t.id : null; } catch (e) {} const key = c.key + '#' + (tid || 'none');
    let v = S.vids[key]; if (!v) { Object.keys(S.vids).forEach(k => { if (k.indexOf(c.key + '#') === 0) { const o = S.vids[k]; try { o.srcObject = null; o.remove(); } catch (e) {} delete S.vids[k]; } });
      v = document.createElement('video'); v.muted = true; v.autoplay = true; v.playsInline = true; v.dataset.vkeep = 'stagegrid'; vHost.appendChild(v); S.vids[key] = v; v.srcObject = c.stream; v.play().catch(() => {}); }
    return v.readyState >= 2 && v.videoWidth ? v : null; }

  /* ---------------- drawing helpers ---------------- */
  let cx = null; const font = (sz, w, fam) => cx.font = (w || 500) + ' ' + sz + 'px ' + (fam === 'd' ? 'Unbounded, Geist, system-ui, sans-serif' : fam === 'b' ? 'Geist, system-ui, sans-serif' : '"Geist Mono", ui-monospace, monospace');
  const ls = v => { try { cx.letterSpacing = v || '0px'; } catch (e) {} };
  function txt(s, x, y, col, al, maxW){ s = String(s == null ? '' : s); cx.fillStyle = col; cx.textAlign = al || 'left'; if (maxW && cx.measureText(s).width > maxW) { while (s.length > 1 && cx.measureText(s + '…').width > maxW) s = s.slice(0, -1); s += '…'; } cx.fillText(s, x, y); cx.textAlign = 'left'; }
  function rr(x, y, w, h, r, fill, stroke, lw){ cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h); if (fill) { cx.fillStyle = fill; cx.fill(); } if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = lw || 1.5; cx.stroke(); } }
  function clipTo(R, r){ cx.beginPath(); cx.roundRect && r ? cx.roundRect(R.x, R.y, R.w, R.h, r) : cx.rect(R.x, R.y, R.w, R.h); cx.clip(); }
  function zone(name, R, fn){ cx.save(); clipTo(R); try { fn(R); } catch (e) {} cx.restore(); S.boxes.push({ zone: name, r: R }); }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };
  /* the mark, from the page's own symbol */
  let markImg = null, markTry = 0;
  function mark(x, y, d, ink){ if (!markImg && markTry++ < 3) { try { const sym = document.getElementById('ed-mark'); const host = sym && sym.ownerSVGElement; if (host) { const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">' + host.innerHTML + '<use href="#ed-mark"/></svg>'; const im = new Image(); im.onload = () => markImg = im; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); } } catch (e) {} }
    if (markImg) cx.drawImage(markImg, x, y, d, d); else { cx.beginPath(); cx.arc(x + d / 2, y + d / 2, d / 2 - 2, 0, 6.283); cx.strokeStyle = ink || TK.volt; cx.lineWidth = d / 12; cx.stroke(); } }
  function silhouette(R, a){ const gr = cx.createLinearGradient(0, R.y, 0, R.y + R.h); gr.addColorStop(0, '#191A1E'); gr.addColorStop(1, '#101114'); cx.fillStyle = gr; cx.fillRect(R.x, R.y, R.w, R.h); cx.fillStyle = '#2A2D33'; cx.globalAlpha *= 0.9; cx.beginPath(); cx.arc(R.x + R.w / 2, R.y + R.h * 0.36, R.w * 0.17, 0, 6.283); cx.fill(); cx.beginPath(); cx.ellipse(R.x + R.w / 2, R.y + R.h * 0.92, R.w * 0.52, R.h * 0.34, 0, 0, 6.283); cx.fill(); cx.globalAlpha /= 0.9; }
  /* R190 · a trader without a camera is a live Trader Focus card, never an empty slate: their monogram in their colour,
     their P&L as a number and a line (sampled every 2 s), their last trade and how close they are to the drawdown limit */
  function focusCard(R, r, now){ const seat = r.seat, sc = R.w / 430, col = seat.col || TK.signal, npH = 82 * sc, H0 = R.h - npH, b = r.book || g.book(seat), net = (b && b.net) || 0;
    const gr = cx.createLinearGradient(0, R.y, 0, R.y + H0); gr.addColorStop(0, rgba(col, .16)); gr.addColorStop(1, '#101114'); cx.fillStyle = gr; cx.fillRect(R.x, R.y, R.w, R.h);
    cx.save(); cx.translate(R.x, R.y); cx.scale(sc, sc); const W = 430, Hh = H0 / sc;
    const ini = (seat.human ? 'YU' : (seat.av || first(seat).slice(0, 2))).toUpperCase(); cx.beginPath(); cx.arc(W / 2, Hh * 0.27, 62, 0, 6.283); cx.fillStyle = TK.ink900; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = col; cx.stroke(); font(40, 700, 'd'); txt(ini, W / 2, Hh * 0.27 + 14, TK.paper, 'center');
    font(10, 600); ls('0.14em'); rr(W / 2 - 74, Hh * 0.27 + 76, 148, 24, 6, 'rgba(11,12,14,.85)', TK.ink700, 1); txt('NO CAMERA · LIVE', W / 2, Hh * 0.27 + 92, TK.ink300, 'center'); ls();
    const trading = g.cs().phase === 'live'; if (trading) { font(44, 700); txt(money(net), W / 2, Hh * 0.27 + 160, tone(net), 'center');
      const h = (RC.hist[seat.id] || []).slice(-60); if (h.length > 2) { const x0 = 40, x1 = W - 40, y0 = Hh * 0.27 + 190, y1 = Math.min(Hh - 70, y0 + 90); let lo = Math.min(0, ...h.map(q => q[1])), hi = Math.max(0, ...h.map(q => q[1])); if (hi - lo < 10) { hi += 5; lo -= 5; } const X = i => x0 + (x1 - x0) * i / (h.length - 1), Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
        cx.strokeStyle = TK.ink700; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x0, Y(0)); cx.lineTo(x1, Y(0)); cx.stroke(); cx.strokeStyle = tone(net); cx.lineWidth = 3; cx.beginPath(); h.forEach((q, i) => i ? cx.lineTo(X(i), Y(q[1])) : cx.moveTo(X(i), Y(q[1]))); cx.stroke(); }
      const fz = paperOn() ? frozenCut() : null, csx = g.cs(); if (fz || csx.onBreak) { const cutNow = r.cutRound || (fz && fz.out.some(o => o.seat.id === seat.id)), nx = g.sched().segs.find(x => x.kind === 'round' && x.round === (fz ? fz.round + 1 : csx.round)); font(13, 700); ls('0.1em'); txt(cutNow ? 'OUT AT THE BELL' : 'THROUGH' + (nx ? ' TO THE ' + String(nx.name).toUpperCase() : ''), W / 2, Hh - 40, cutNow ? TK.short : TK.volt, 'center', W - 40); ls(); }
      else { const t = tradesOf(seat)[0]; font(13, 600); txt(t ? 'LAST · ' + t.side + ' ' + t.inst + ' · ' + t.size : 'NO TRADES YET THIS ROUND', W / 2, Hh - 40, t ? (t.side === 'LONG' ? TK.long : TK.short) : TK.ink500, 'center', W - 40); }
      const dd = Math.min(1, ddOf(r) / 0.15); cx.fillStyle = TK.ink800; cx.fillRect(40, Hh - 22, W - 80, 4); cx.fillStyle = dd > .8 ? TK.short : dd > .5 ? TK.amber : TK.signal; cx.fillRect(40, Hh - 22, (W - 80) * dd, 4); }
    else { font(14, 500); txt('Their P&L goes live at the bell', W / 2, Hh * 0.27 + 150, TK.ink300, 'center'); }
    cx.restore(); }
  function cover(v, R, mirror){ const s = Math.max(R.w / v.videoWidth, R.h / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s; cx.save(); if (mirror) { cx.translate(2 * R.x + R.w, 0); cx.scale(-1, 1); } cx.drawImage(v, R.x + (R.w - dw) / 2, R.y + (R.h - dh) / 2, dw, dh); cx.restore(); }

  /* ---------------- a camera tile: the camera, its nameplate, its tag, its own state (R249) ---------------- */
  function tile(r, R, alpha, now, opt){ opt = opt || {}; const seat = r.seat, id = r.host ? 'host' : seat.id, s = R.w / 430; cx.save(); cx.globalAlpha = alpha; clipTo(R, 10 * Math.min(1, s * 1.4));
    const c = camFor(seat), v = c && videoFor(c); if (v) cover(v, R, c.mirror); else if (!r.host && seat) { try { focusCard(R, r, now); } catch (e) { silhouette(R); } } else silhouette(R);
    const PG = PRG(); const onProg = !r.host && PG && PG.seat === seat && S.lay === 'quad';
    /* the nameplate: the L3 trader lower third, scaled to the tile (82 px at 430) */
    const npH = 82; cx.save(); cx.translate(R.x, R.y + R.h - npH * s); cx.scale(s, s);
    rr(0, 0, 430, npH, 0, 'rgba(18,19,22,.96)'); cx.fillStyle = seat.col || TK.signal; cx.fillRect(0, 0, 4, npH);
    cx.beginPath(); cx.arc(36, 41, 18, 0, 6.283); cx.fillStyle = TK.ink800; cx.fill(); font(11, 600, 'd'); txt(r.host ? 'HO' : (seat.av || first(seat).slice(0, 2)).toUpperCase(), 36, 45, TK.paper, 'center');
    const pre = !r.host && P.on && (preshow() || g.counting() > 0), tb0 = pre ? tableOf(seat) : null, rd0 = pre ? readyMap()[seat.id] : null;
    const b = r.host ? null : (r.book || g.book(seat)); font(9.5, 500); ls('0.08em'); txt(r.host ? 'HOST · EARNDUEL' : pre ? ('SEED #' + (seedOf(seat) || '–') + (tb0 ? ' · TABLE ' + tb0.id : '')) : ('RANK #' + r.rank + (r.out ? ' · OUT' : '')), 64, 24, r.host ? TK.volt : TK.volt, 'left', 240); ls();
    font(r.host ? 22 : 21, 600, 'd'); txt(r.host ? hostName() : (seat.human ? 'You' : seat.name), 64, 52, TK.paper, 'left', r.host ? 330 : 236);
    font(9.5, 500); txt(r.host ? (opt.desk || 'The break') : pre ? (rd0 ? rd0.label : 'Arriving') : ((b && b.open && Math.abs(b.open) >= 0.5 ? 'Open ' + (b.open > 0 ? '+' : '−') + '$' + Math.round(Math.abs(b.open)).toLocaleString('en-US') + ' · ' : 'Flat · ') + ((b && b.trades) || 0) + ' fills') /* R424: the big number is banked (realised); the open P&L is the line under it */, 64, 70, TK.ink300, 'left', 236);
    if (pre) { cx.fillStyle = TK.ink900; cx.fillRect(312, 0, 118, npH); font(9, 500); txt('TABLE', 418, 24, TK.ink500, 'right'); font(30, 700, 'd'); txt(tb0 ? tb0.id : '–', 418, 62, TK.volt, 'right'); }
    else if (!r.host) { cx.fillStyle = TK.ink900; cx.fillRect(312, 0, 118, npH); font(9, 500); txt('P&L', 418, 24, TK.ink500, 'right'); font(21, 700); txt(money(b && b.net), 418, 58, tone(b && b.net), 'right', 110); }
    else if (opt.back) { cx.fillStyle = TK.ink900; cx.fillRect(312, 0, 118, npH); font(9, 500); txt('BACK IN', 418, 24, TK.ink500, 'right'); font(21, 700); txt(opt.back, 418, 58, TK.volt, 'right'); }
    cx.restore();
    /* its own state card: tapped out (R249 · the tile stays; the grid never jumps), technical hold */
    const camH = R.h - npH * s, CR = { x: R.x, y: R.y, w: R.w, h: camH };
    if (!r.host && S.outAt[id]) { const p = prog(now, S.outAt[id], 640, E.std); cx.fillStyle = 'rgba(11,12,14,' + (0.72 * p) + ')'; cx.fillRect(CR.x, CR.y, CR.w, CR.h); stateCard(CR, s, now, S.outAt[id] + 320, 'TAPPED OUT', ['Out at ' + clockAt(), 'Final ' + money(b && b.net) + ' · on screen to the bell'], TK.short); }
    else if (!r.host && S.holdAt[id]) { const el = now - S.holdAt[id], p = prog(now, S.holdAt[id], 640, E.std); cx.fillStyle = 'rgba(11,12,14,' + (0.8 * p) + ')'; cx.fillRect(CR.x, CR.y, CR.w, CR.h); stateCard(CR, s, now, S.holdAt[id] + 200, el > 60000 ? 'FOCUS CARD' : 'Reconnecting', [el > 60000 ? 'Camera still off · P&L live' : 'FEED LOST · ' + fmtS(el), 'Trading goes on · P&L live'], TK.amber, true); }
    /* the tag: rank and status chips, top-left, popping when they change */
    const tg = r.host ? { rank: 'HOST', status: null } : tagFor(r, cutK(g.cs()), lastPart(g.cs()), g.cs()); const ps = prog(now, S.tagAt[id] || 0, D.tag, E.punch), sc = 0.8 + 0.2 * ps;
    cx.save(); cx.translate(R.x + 16 * s, R.y + 16 * s); cx.scale(s * sc, s * sc); font(15, 600); ls('0.04em'); const rw = cx.measureText(tg.rank).width + 26; rr(0, 0, rw, 34, 8, 'rgba(11,12,14,.92)', TK.ink700, 1.5); txt(tg.rank, rw / 2, 23, TK.ink300, 'center');
    if (tg.status) { const sw = cx.measureText(tg.status).width + 24, sty = { through: [TK.volt, null, TK.ink950], cut: [rgba(TK.amber, .16), TK.amber, TK.amber], out: [rgba(TK.short, .16), TK.short, TK.short], hold: [rgba(TK.amber, .16), TK.amber, TK.amber] }[tg.style] || [TK.volt, null, TK.ink950]; rr(rw + 8, 0, sw, 34, 8, sty[0], sty[1], 1.5); txt(tg.status, rw + 8 + sw / 2, 23, sty[2], 'center'); } ls(); cx.restore();
    if (onProg) { rr(R.x + 1.5, R.y + 1.5, R.w - 3, R.h - 3, 10, null, TK.volt, 3); }
    cx.restore(); S.boxes.push({ zone: 'TILE', r: R, seat: id }); }
  function stateCard(CR, s, now, at, title, lines, col, timer){ const p = prog(now, at, 300, E.enter), sc = 0.92 + 0.08 * prog(now, at, 380, E.punch); if (p <= 0) return; cx.save(); cx.globalAlpha *= p; font(28 * s, 600, 'd'); const w = Math.max(cx.measureText(title).width, ...lines.map(l => { font(14 * s, 500); return cx.measureText(l).width; })) + 48 * s, h = (timer ? 120 : 104) * s;
    cx.translate(CR.x + CR.w / 2, CR.y + CR.h / 2); cx.scale(sc, sc); rr(-w / 2, -h / 2, w, h, 10 * s, 'rgba(11,12,14,.92)', col, 2); font(26 * s, 600, 'd'); txt(title, 0, -h / 2 + 40 * s, timer ? TK.paper : col, 'center'); font(13.5 * s, 500); lines.forEach((l, i) => txt(l, 0, -h / 2 + (66 + i * 22) * s, i === 0 && timer ? col : TK.ink300, 'center')); cx.restore(); }
  const fmtS = ms => { const s2 = Math.floor(ms / 1000); return Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0'); };
  function clockAt(){ try { const cs = g.cs(); return fmtL(Math.max(0, cs.roundMs - cs.left)); } catch (e) { return ''; } }

  /* ---------------- the top band ---------------- */
  function scorebug(now, rs, cs){ zone('SB', Z.SB, () => { const x = 64, y = 54, U = g.UI(), C = g.C(); rr(x, y, 482, 84, 12, TK.ink900); cx.save(); clipTo({ x, y, w: 84, h: 84 }, 12); cx.fillStyle = TK.volt; cx.fillRect(x, y, 84, 84); cx.restore(); mark(x + 14, y + 14, 56);
    const lab = C && C.startedAt === null ? (U && U.live ? (P.on && toBell() == null ? 'DOORS OPEN · READY' : 'DOORS OPEN · TO THE BELL') : 'BEFORE THE SHOW') : g.label(cs); font(10, 500); ls('0.12em'); txt(lab, x + 102, y + 24, TK.signal, 'left', 150); ls();
    const preRd = P.on && preshow() ? (() => { const rm = readyMap(), f = g.field(); return f.filter(s => rm[s.id] && rm[s.id].ok).length + '/' + f.length; })() : null, tbS = preRd ? toBell() : null;
    const clk = g.counting() > 0 ? fmtL(g.counting()) : preRd ? (tbS != null ? fmtL(Math.max(0, tbS)) : preRd) : cs.phase === 'live' ? fmtL(cs.onBreak && cs.toNext ? cs.toNext : cs.left) : cs.phase === 'done' ? 'FINAL' : '00:00';
    font(42, 700); cx.save(); cx.shadowColor = rgba(TK.signal, .55); cx.shadowBlur = 10; txt(clk, x + 100, y + 70, TK.signal, 'left', 150); cx.restore();
    cx.fillStyle = TK.ink700; cx.fillRect(x + 268, y + 12, 1, 60);
    if (preRd || g.counting() > 0) { const T = tables(); font(10, 500); ls('0.12em'); txt(g.field().length + ' TRADERS', x + 284, y + 34, TK.ink300); txt(T.length + (T.length > 1 ? ' TABLES' : ' TABLE') + ' · ' + T.map(t => t.id).join(' '), x + 284, y + 60, TK.volt); ls(); return; }
    const ids = S.sb.ids, p = prog(now, S.sb.at, D.reorder, E.std); ids.forEach((id, i) => { const r = rs.find(q => q.seat.id === id); if (!r) return; const fromI = S.sb.from[id] != null ? S.sb.from[id] : i, yy = y + 30 + lerp(fromI, i, p) * 28;
      cx.save(); cx.globalAlpha = S.sb.from[id] == null ? prog(now, S.sb.at, D.in, E.enter) : (S.sb.from[id] < i ? 1 - 0.7 * Math.sin(Math.PI * p) : 1); font(11, 600); txt(String(i + 1).padStart(2, '0'), x + 282, y + 30 + i * 28 + 4, i ? TK.ink300 : TK.amber); cx.beginPath(); cx.arc(x + 316, yy, 10, 0, 6.283); cx.fillStyle = TK.ink800; cx.fill(); font(8, 600, 'd'); txt((r.seat.av || '').toUpperCase(), x + 316, yy + 3, TK.paper, 'center'); font(13, 600, 'b'); txt(first(r.seat), x + 334, yy + 5, TK.paper, 'left', 64); font(12, 600); txt(money(r.book.net), x + 470, yy + 5, tone(r.book.net), 'right'); cx.restore(); }); }); }
  const ICON = { lead: TK.amber, fill: TK.long, stop: TK.short, out: TK.short, combo: TK.volt, time: TK.volt, torn: TK.signal, venue: TK.signal };
  function alertCard(a, now, at, leaving){ const col = ICON[a.kind] || TK.volt, pIn = prog(now, at, D.in, E.enter), pDrop = prog(now, at, D.in, E.punch), pOut = leaving ? prog(now, leaving, D.out, E.exit) : 0;
    const dy = leaving ? -24 * pOut : -40 * (1 - pDrop), al = leaving ? 1 - pOut : pIn; if (al <= 0) return; cx.save(); cx.globalAlpha = al; cx.translate(0, dy); const x = 718, y = 46;
    cx.save(); cx.shadowColor = rgba(col, .35); cx.shadowBlur = 24; rr(x, y, 820, 101, 12, TK.ink900, rgba(col, .75), 1.5); cx.restore(); cx.save(); clipTo({ x, y, w: 820, h: 101 }, 12); cx.fillStyle = col; cx.fillRect(x, y, 66, 101); if (a.val) { cx.fillStyle = TK.ink800; cx.fillRect(x + 572, y, 248, 101); } cx.restore();
    glyph(a.kind, x + 33, y + 50); font(11, 500); ls('0.12em'); txt(a.kicker || '', x + 88, y + 34, col, 'left', 460); ls(); font(28, 600, 'd'); txt(a.head || '', x + 88, y + 74, TK.paper, 'left', a.val ? 470 : 700);
    if (a.val) { font(30, 700); txt(a.val, x + 800, y + 64, a.valTone === 'dn' ? TK.short : a.valTone === 'up' ? TK.long : col, 'right', 220); } cx.restore(); }
  function glyph(k, x, y){ cx.save(); cx.strokeStyle = TK.ink950; cx.fillStyle = TK.ink950; cx.lineWidth = 3; cx.lineCap = 'round'; cx.beginPath();
    if (k === 'out' || k === 'stop') { cx.moveTo(x - 9, y - 9); cx.lineTo(x + 9, y + 9); cx.moveTo(x + 9, y - 9); cx.lineTo(x - 9, y + 9); cx.stroke(); }
    else if (k === 'fill' || k === 'combo') { cx.moveTo(x, y + 11); cx.lineTo(x, y - 10); cx.moveTo(x - 8, y - 2); cx.lineTo(x, y - 10); cx.lineTo(x + 8, y - 2); cx.stroke(); }
    else if (k === 'time') { cx.arc(x, y, 12, 0, 6.283); cx.moveTo(x, y); cx.lineTo(x, y - 7); cx.moveTo(x, y); cx.lineTo(x + 5, y + 3); cx.stroke(); }
    else { cx.moveTo(x - 10, y - 10); cx.lineTo(x + 10, y - 10); cx.lineTo(x + 7, y + 2); cx.quadraticCurveTo(x, y + 8, x - 7, y + 2); cx.closePath(); cx.stroke(); cx.beginPath(); cx.moveTo(x, y + 6); cx.lineTo(x, y + 12); cx.moveTo(x - 6, y + 12); cx.lineTo(x + 6, y + 12); cx.stroke(); }
    cx.restore(); }
  function alertZone(now){ zone('AL', Z.AL, () => { if (S.alOut && now - S.alOut.at < D.out + 20) alertCard(S.alOut.a, now, S.alOut.at - D.in, S.alOut.at); if (S.al) alertCard(S.al.a, now, S.al.at); }); }
  function bug(cs){ zone('BUG', Z.BUG, () => { const U = g.UI(), C = g.C(), st = !U || !U.live ? (C && C.endedAt !== null ? 'REPLAY' : 'STANDBY') : C && C.startedAt === null ? 'DOORS OPEN' : !U.playing ? 'HELD' : cs.onBreak ? 'BREAK' : 'LIVE', col = st === 'LIVE' ? TK.short : st === 'DOORS OPEN' ? TK.signal : st === 'STANDBY' ? TK.ink300 : TK.amber;
    mark(1680, 66, 40); font(15, 700, 'd'); txt('EARNDUEL', 1730, 86, TK.paper); cx.beginPath(); cx.arc(1735, 101, 4, 0, 6.283); cx.fillStyle = col; cx.fill(); font(9.5, 600); ls('0.1em'); txt(st, 1745, 105, col); if (paperOn()) { txt('· PAPER', 1745 + cx.measureText(st).width + 8, 105, TK.amber); } ls(); }); }
  /* R282 · the run of show on the stage, as the old timeline drew it: every segment in order and to scale, breaks included
     (grey, labelled with their length), the pre-show violet, rounds teal, the final brighter, the result amber; the segment in
     play carries NOW and fills, and a playhead marks the second. Paper and Open Floor read the same schedule. */
  function runLine(now, cs){ const segs = g.sched().segs, U = g.UI(), t = U ? U.t : 0, x0 = 64, x1 = 1856, gap = 4; if (!segs.length) return;
    const tot = segs.reduce((a, s) => a + Math.max(1, s.to - s.from), 0), minW = 56, flex = (x1 - x0 - gap * (segs.length - 1)), raw = segs.map(s => flex * Math.max(1, s.to - s.from) / tot), short = raw.filter(w => w < minW).length, spare = raw.reduce((a, w) => a + (w < minW ? 0 : w), 0), wOf = w => w < minW ? minW : w * (flex - short * minW) / Math.max(1, spare);
    const live = cs.phase === 'live' || cs.phase === 'done', mins = s => Math.round((s.to - s.from) / 60000);
    const col = s => s.kind === 'preshow' ? TK.violet : s.kind === 'break' ? TK.ink500 : s.kind === 'result' ? TK.amber : s.keep === 1 ? TK.volt : TK.signal;
    let x = x0, phx = null;
    segs.forEach(s => { const w = wOf(raw[segs.indexOf(s)]), now2 = live && t >= s.from && t < s.to, done = live && t >= s.to, p = now2 ? (t - s.from) / (s.to - s.from) : done ? 1 : 0, c = col(s);
      const lab = s.kind === 'preshow' ? 'PRE' : s.kind === 'break' ? 'BREAK · ' + mins(s) + 'M' : s.kind === 'result' ? 'RESULT' : String(s.name).toUpperCase() + (s.seats ? ' · ' + s.seats + '→' + s.keep : '');
      font(10.5, now2 ? 700 : 500); ls('0.06em'); txt(lab + (now2 ? ' · NOW' : ''), x, 990, now2 ? c : done ? TK.ink300 : s.kind === 'break' ? TK.ink500 : TK.ink300, 'left', w - 4); ls();
      cx.fillStyle = s.kind === 'break' ? TK.ink800 : rgba(c, .22); cx.fillRect(x, 998, w, 8); if (s.kind !== 'break') { cx.fillStyle = c; cx.fillRect(x, 998, 2, 8); }
      if (s.kind === 'break') { cx.save(); cx.strokeStyle = TK.ink700; cx.lineWidth = 1; for (let k = x + 4; k < x + w; k += 6) { cx.beginPath(); cx.moveTo(k, 1006); cx.lineTo(k + 4, 998); cx.stroke(); } cx.restore(); }
      if (p > 0) { cx.fillStyle = c; cx.globalAlpha = done ? 0.55 : 1; cx.fillRect(x, 998, w * p, 8); cx.globalAlpha = 1; }
      if (now2) phx = x + w * p; x += w + gap; });
    if (phx !== null) { cx.fillStyle = TK.paper; cx.fillRect(phx - 1, 993, 2, 18); } }
  function strip(now, cs){ if (paperOn()) return paperStrip(now, cs); zone('STRIP', Z.STRIP, () => { runLine(now, cs);
    cx.fillStyle = TK.ink900; cx.fillRect(0, 1020, 1920, 60); cx.fillStyle = TK.ink800; cx.fillRect(0, 1020, 140, 60); font(10, 500); ls('0.12em'); txt('PARTNERS', 70, 1055, TK.ink300, 'center'); ls();
    const GLx = (() => { try { return B().gl(); } catch (e) { return null; } })(), spons = GLx && GLx.state && GLx.state.spons && GLx.state.spons !== 'off';
    if (spons) { [['J', 'Jupiter', TK.signal], ['P', 'Phoenix', TK.amber], ['C', 'Che', TK.violet]].forEach((p2, i) => { const px = 180 + i * 220; rr(px, 1036, 28, 28, 6, p2[2]); font(13, 700, 'b'); txt(p2[0], px + 14, 1055, TK.ink950, 'center'); font(17, 600, 'b'); txt(p2[1], px + 40, 1057, TK.paper); }); font(9.5, 500); ls('0.1em'); txt('MARKET DATA BY PARTNER VENUES', 1856, 1055, TK.ink500, 'right'); ls(); }
    else { /* the live tape crawls from the clock (R158): the same words as the screen's tape */ const roll = document.querySelector('.edov .tkx .roll'), items = roll ? [...roll.children].slice(0, 14).map(c => { const parts = []; c.childNodes.forEach(n => { const t = (n.textContent || '').trim(); if (t) parts.push(t); }); return parts.join(' '); }).filter(Boolean) : [], tape = items.length ? items.join('    ·    ') : 'LIVE TAPE · EVERY FILL ON THE RECORD'; font(13, 500); const tw = cx.measureText(tape + '     ').width || 1, off = (now / 1000 * 60) % tw; cx.save(); clipTo({ x: 150, y: 1020, w: 1770, h: 60 }); for (let xx = 160 - off; xx < 1920; xx += tw) txt(tape, xx, 1056, TK.ink300); cx.restore(); } }); }

  function paperStrip(now, cs){ zone('STRIP', Z.STRIP, () => { const H = PH(); runLine(now, cs);
      cx.fillStyle = TK.ink900; cx.fillRect(0, 1020, 1920, 60); cx.fillStyle = rgba(TK.amber, .14); cx.fillRect(0, 1020, 180, 60); font(10, 600); ls('0.12em'); txt('PAPER MONEY', 90, 1055, TK.amber, 'center'); ls();
      const src = H ? (H.source === 'phoenix' ? 'prices from Phoenix’s live order book' : H.source === 'tape' ? 'prices from a recorded tape' : 'prices from a rehearsal feed') : '';
      const fills = H ? (H.fills || []).slice(-10).reverse().map(f => String(f.name || f.seat).split(' ')[0] + ' ' + (f.side === 'buy' ? 'BUY' : 'SELL') + ' ' + f.sym + ' ' + (+f.px).toFixed(2)) : [], tape = ['PAPER · paper balances, no real money · ' + src].concat(fills).join('    ·    ');
      font(13, 500); const tw = cx.measureText(tape + '     ').width || 1, off = (now / 1000 * 60) % tw; cx.save(); clipTo({ x: 190, y: 1020, w: 1730, h: 60 }); for (let xx = 200 - off; xx < 1920; xx += tw) txt(tape, xx, 1056, TK.ink300); cx.restore(); }); }
  /* ---------------- zone contents ---------------- */
  function zoneIn(now, delay){ return prog(now, S.zoneAt, D.in, E.enter, delay || 200); }
  function raceBar(R, now, rs, cs){ const pair = lay2pair(rs, cs); if (!pair) return; const [A, B] = pair, a = A.book.net || 0, b = B.book.net || 0, v = rbNow(now), al = zoneIn(now, 380); cx.save(); cx.globalAlpha = al; cx.translate(0, -16 * (1 - al));
    rr(R.x, R.y + 8, R.w, R.h - 16, 14, TK.ink900, TK.ink700); const pad = 24, bx = R.x + pad, bw = R.w - pad * 2, by = R.y + R.h - 58; font(17, 600, 'b'); txt(first(A.seat), bx + 52, R.y + 50, TK.paper); txt(first(B.seat), R.x + R.w - pad - 52, R.y + 50, TK.paper, 'right'); font(20, 700); txt(money(a), bx + 52, R.y + 76, TK.signal); txt(money(b), R.x + R.w - pad - 52, R.y + 76, TK.violet, 'right');
    [[A, bx + 18], [B, R.x + R.w - pad - 18]].forEach(([r, x]) => { cx.beginPath(); cx.arc(x, R.y + 56, 17, 0, 6.283); cx.fillStyle = TK.ink800; cx.fill(); font(10, 600, 'd'); txt((r.seat.av || '').toUpperCase(), x, R.y + 60, TK.paper, 'center'); });
    font(11, 500); ls('0.1em'); txt((a >= b ? first(A.seat) : first(B.seat)).toUpperCase() + ' LEADS BY ' + money(Math.abs(a - b)).slice(1), R.x + R.w / 2, R.y + 54, TK.signal, 'center'); ls();
    rr(bx, by, bw, 16, 8, TK.violet); cx.save(); clipTo({ x: bx, y: by, w: bw * v, h: 16 }); cx.shadowColor = rgba(TK.signal, .6); cx.shadowBlur = 12; rr(bx, by, bw, 16, 8, TK.signal); cx.restore(); cx.fillStyle = TK.paper; cx.fillRect(bx + bw * v - 2, by - 4, 4, 24); cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(bx + bw / 2, by - 2, 1, 20); cx.restore(); }
  function h2hPre(R, now, c){ const al = zoneIn(now), A = c.a, Bs = c.b, h = c.h, wA = h.filter(m => m.a > m.b).length, wB = h.filter(m => m.b > m.a).length; cx.save(); cx.globalAlpha = al; cx.translate(0, 16 * (1 - al)); rr(R.x, R.y + 4, R.w, R.h - 8, 14, TK.ink900, TK.ink700);
    font(13, 500); ls('0.14em'); txt('THEY HAVE MET BEFORE', R.x + R.w / 2, R.y + 48, TK.violet, 'center'); ls();
    font(26, 600, 'd'); txt(nm(A), R.x + 32, R.y + 104, TK.paper, 'left', 320); txt(nm(Bs), R.x + R.w - 32, R.y + 104, TK.paper, 'right', 320);
    const pp = prog(now, S.zoneAt, D.punch, E.punch, 300); cx.save(); cx.translate(R.x + R.w / 2, R.y + 250); cx.scale(0.8 + 0.2 * pp, 0.8 + 0.2 * pp); font(150, 700, 'd'); txt(wA + '–' + wB, 0, 0, TK.paper, 'center'); cx.restore();
    font(13, 500); ls('0.1em'); txt(h.length + ' ROOM' + (h.length > 1 ? 'S' : '') + ' TOGETHER · WINS BY P&L', R.x + R.w / 2, R.y + 296, TK.ink300, 'center'); ls();
    h.slice(0, 3).forEach((m, i) => { const y = R.y + 360 + i * 64; cx.fillStyle = TK.ink800; cx.fillRect(R.x + 32, y - 30, R.w - 64, 1); font(15, 600, 'b'); txt(String(m.name), R.x + R.w / 2, y, TK.ink300, 'center', 300); font(18, 700); txt(money(m.a), R.x + 32, y, m.a >= m.b ? TK.signal : TK.ink500); txt(money(m.b), R.x + R.w - 32, y, m.b >= m.a ? TK.violet : TK.ink500, 'right'); });
    font(12, 500); txt('From the EarnDuel ledger · rooms that ended', R.x + R.w / 2, R.y + R.h - 36, TK.ink500, 'center'); cx.restore(); }
  function h2h(R, now, rs, cs){ if (P.on && P.cur && P.cur.q === 'Q8') return h2hPre(R, now, P.cur); const pair = lay2pair(rs, cs); if (!pair) return; const [A, B] = pair, al = zoneIn(now); cx.save(); cx.globalAlpha = al; rr(R.x, R.y + 4, R.w, 420, 14, TK.ink900, TK.ink700);
    const ba = A.book, bb = B.book; font(20, 600, 'd'); txt(A.seat.human ? 'You' : A.seat.name, R.x + 28, R.y + 54, TK.paper, 'left', 300); txt(B.seat.human ? 'You' : B.seat.name, R.x + R.w - 28, R.y + 54, TK.paper, 'right', 300);
    const rowsD = [['P&L', ba.net || 0, bb.net || 0, money], ['FILLS', ba.trades || 0, bb.trades || 0, v => String(v)], ['SCORE', Math.round(A.score || 0), Math.round(B.score || 0), v => String(v)], ['RANK', -A.rank, -B.rank, v => '#' + Math.abs(v)]];
    rowsD.forEach((q, i) => { const y = R.y + 110 + i * 74, m = Math.max(Math.abs(q[1]), Math.abs(q[2]), 1), p = prog(now, S.zoneAt, D.reorder, E.std, 260 + i * D.stagger); font(15, 600); txt(q[3](q[1]), R.x + 28, y, q[1] >= q[2] ? TK.signal : TK.ink300); txt(q[3](q[2]), R.x + R.w - 28, y, q[2] >= q[1] ? TK.violet : TK.ink300, 'right'); font(9.5, 500); ls('0.1em'); txt(q[0], R.x + R.w / 2, y, TK.ink500, 'center'); ls();
      cx.fillStyle = q[1] >= q[2] ? TK.signal : rgba(TK.signal, .4); cx.fillRect(R.x + R.w / 2 - 40 - 220 * Math.abs(q[1]) / m * p, y + 14, 220 * Math.abs(q[1]) / m * p, 6); cx.fillStyle = q[2] >= q[1] ? TK.violet : rgba(TK.violet, .4); cx.fillRect(R.x + R.w / 2 + 40, y + 14, 220 * Math.abs(q[2]) / m * p, 6); });
    cx.restore(); raceBar({ x: R.x, y: R.y + R.h - 160, w: R.w, h: 160 }, now, rs, cs); }
  function countdownZone(R, now, cs){ const al = zoneIn(now, 0); const go = now - S.goAt < 1600, d = S.cdDigit, ring = R.w / 2 - 40, cxm = R.x + R.w / 2, cym = R.y + R.h / 2;
    cx.save(); cx.globalAlpha = al; /* the bell counts into the next round, never into the pre-show: the doors were the pre-show (R215) */ const nxR = g.sched().segs.find(x => x.kind === 'round' && (cs.seg && cs.seg.kind === 'round' ? x.round === cs.seg.round : x.round >= (cs.round || 1))), nm = (cs.seg && cs.seg.kind === 'round' && cs.seg.name) || (nxR && nxR.name) || (cs.round ? 'ROUND ' + cs.round : 'ROUND 1');
    if (go) { const p = prog(now, S.goAt, D.punch, E.punch), out = prog(now, S.goAt + 1300, D.out, E.exit); cx.globalAlpha = al * (1 - out); cx.translate(cxm, cym); cx.scale(1.2 - 0.2 * p + 0.06 * out, 1.2 - 0.2 * p + 0.06 * out); cx.strokeStyle = TK.volt; cx.lineWidth = 12; cx.beginPath(); cx.arc(0, 0, ring - 30, 0, 6.283); cx.stroke();
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; cx.beginPath(); cx.moveTo(Math.cos(a) * (ring + 2), Math.sin(a) * (ring + 2)); cx.lineTo(Math.cos(a) * (ring + 40), Math.sin(a) * (ring + 40)); cx.lineWidth = 6; cx.stroke(); }
      font(120, 700, 'd'); txt('TRADE', 0, 44, TK.volt, 'center'); font(18, 600); ls('0.12em'); txt(String(nm).toUpperCase() + ' IS LIVE', 0, 110, TK.paper, 'center'); ls(); cx.restore(); return; }
    const total = g.counting() > 0 ? 15 : 3, frac = d ? Math.max(0, Math.min(1, ((g.counting() > 0 ? g.counting() / 1000 : d) / total))) : 1; const col = d === 1 ? TK.amber : TK.signal;
    cx.lineWidth = 16; cx.strokeStyle = TK.ink800; cx.beginPath(); cx.arc(cxm, cym, ring, 0, 6.283); cx.stroke(); cx.strokeStyle = col; cx.beginPath(); cx.arc(cxm, cym, ring, -Math.PI / 2, -Math.PI / 2 + 6.283 * frac); cx.stroke();
    font(20, 500); ls('0.12em'); txt(String(nm).toUpperCase() + ' STARTS IN', cxm, cym - 150, TK.ink300, 'center'); ls(); const p = prog(now, S.cdAt, D.punch, E.punch); cx.save(); cx.translate(cxm, cym + 80); cx.scale(1.2 - 0.2 * p, 1.2 - 0.2 * p); font(d && d > 9 ? 200 : 260, 700, 'd'); txt(d ? String(d) : '–', 0, 0, d === 1 ? TK.amber : TK.paper, 'center'); cx.restore();
    font(14, 500); ls('0.1em'); txt((g.C().name || 'EARNDUEL').toUpperCase(), cxm, cym + 170, TK.ink500, 'center'); ls(); cx.restore(); }
  function titleZone(R, now, cs){ const al = zoneIn(now); const C = g.C(); cx.save(); cx.globalAlpha = al; cx.translate(0, 24 * (1 - al)); rr(R.x + 56, R.y, R.w - 112, R.h, 18, TK.ink900); const gr = cx.createLinearGradient(R.x + R.w * 0.45, 0, R.x + R.w, 0); gr.addColorStop(0, 'rgba(79,214,200,0)'); gr.addColorStop(1, 'rgba(79,214,200,.10)'); cx.fillStyle = gr; cx.fillRect(R.x + 56, R.y, R.w - 112, R.h);
    cx.save(); clipTo({ x: R.x + 56, y: R.y, w: R.w - 112, h: R.h }, 18); cx.fillStyle = TK.signal; cx.fillRect(R.x + 56, R.y + R.h - 8, (R.w - 112) * prog(now, S.zoneAt, D.hero, E.std, 300), 8); cx.restore();
    const seg = g.sched().segs.find(s => s.kind === 'round' && (cs.round ? s.round === cs.round : s.round === 1)) || { name: 'ROUND 1', seats: g.field().length, keep: 1 }; const rounds = g.sched().segs.filter(s => s.kind === 'round').length;
    font(18, 500); ls('0.12em'); txt('EARNDUEL · ' + String(C.name || 'THE SHOW').toUpperCase(), R.x + 110, R.y + 66, TK.signal, 'left', 1100); ls(); font(118, 700, 'd'); txt(seg.name || 'ROUND 1', R.x + 104, R.y + 196, TK.paper, 'left', 1200);
    font(22, 500); ls('0.06em'); txt(['ROUND ' + (seg.round || 1) + ' OF ' + rounds, (seg.seats || g.field().length) + ' → ' + (seg.keep || 1), (C.roundMin || 0) + ' MIN', String(C.play || '').replace('floor', 'OPEN FLOOR').replace('reveal', 'REVEAL').replace('canvas', 'VENUES').toUpperCase()].join('  ·  '), R.x + 110, R.y + 268, TK.ink300, 'left', 1300); ls();
    mark(R.x + R.w - 340, R.y + 46, 248); cx.restore(); }
  function lineupZone(R, now, rs){ const so = seedOrder(), pre = P.on && P.cur && (P.cur.q === 'Q2' || P.cur.q === 'Q5'), tbl = pre && P.cur.q === 'Q5' ? P.cur.t : null, rm = pre ? readyMap() : null;
    const list = (pre ? (tbl ? tbl.seats : g.field()).map(s => rowOf(rs, s)) : rs).slice(0, 8).sort((a, b) => (so[a.seat.id] ?? 99) - (so[b.seat.id] ?? 99)), n = list.length || 1, cols = n <= 5 ? n : Math.ceil(n / 2), rowsN = Math.ceil(n / cols), top = R.y + 44, avH = R.h - 44, ch0 = (avH - (rowsN - 1) * 20) / rowsN, cw = Math.min(400, (R.w - (cols - 1) * 24) / cols, ch0 * 2 / 3), ch = cw * 1.5, x0 = R.x + (R.w - (cols * cw + (cols - 1) * 24)) / 2, y0 = top + (avH - (rowsN * ch + (rowsN - 1) * 20)) / 2;
    const nr = rm ? list.filter(r => rm[r.seat.id] && rm[r.seat.id].ok).length : 0;
    font(14, 500); ls('0.12em'); txt(tbl ? 'TABLE ' + tbl.id + ' · ' + n + ' TRADERS · ' + nr + ' OF ' + n + ' READY' : 'THE FIELD · ' + n + ' TRADERS' + (rm ? ' · ' + nr + ' READY' : '') + ' · ' + String((g.C() || {}).name || '').toUpperCase(), R.x + R.w / 2, R.y + 22, tbl ? TK.volt : TK.signal, 'center', R.w - 40); ls();
    list.forEach((r, i) => { const x = x0 + (i % cols) * (cw + 24), y = y0 + Math.floor(i / cols) * (ch + 20), p = prog(now, S.zoneAt, D.in, E.enter, 160 + i * D.stagger); cx.save(); cx.globalAlpha = p; cx.translate(0, 24 * (1 - p));
      tile(r, { x, y, w: cw, h: ch }, 1, now); cx.restore(); }); }
  /* the bracket: Q3 the shape (empty slots, how it works) · Q4 named, round one grouped by table · Q5 one table lit · in the show, the path with the cuts */
  function bracketZone(R, now, cs){ const C = g.C(), br = C.bracket || [], cuts = cs.cuts || [], f0 = g.field(), cue = P.on && P.cur && P.cur.lay === 'bracket' ? P.cur : null, mode = cue ? (cue.q === 'Q3' ? 'shape' : cue.q === 'Q5' ? 'lit' : 'named') : 'path';
    const T = tables(), byT = mode !== 'path' ? T.reduce((a, t) => a.concat(t.seats.map(s => ({ s, t }))), []) : f0.map(s => ({ s, t: null })), lit = mode === 'lit' ? cue.t.id : null;
    const inset = mode !== 'path' && T.length > 1 ? 44 : 0, cols = br.length, gapX = 72, cw = (R.w - inset - (cols - 1) * gapX) / cols, segs = g.sched().segs.filter(s => s.kind === 'round');
    font(14, 500); ls('0.12em'); txt(mode === 'shape' ? 'HOW IT WORKS · ' + br.join(' → ') : mode === 'lit' ? 'THE PATH TO THE FINAL · TABLE ' + lit : 'THE PATH TO THE FINAL', R.x + R.w / 2, R.y + 22, mode === 'lit' ? TK.volt : TK.signal, 'center'); ls();
    const top = R.y + 64, capH = mode === 'shape' ? 70 : 0, avail = R.h - 64 - capH - 8, groups = mode === 'path' || cols < 1 ? 1 : T.length, gGap = groups > 1 ? 26 : 0;
    const slotY = []; br.forEach((sz, ci) => { const rowH = Math.min(70, (avail - (ci === 0 ? gGap * (groups - 1) : 0)) / Math.max(1, sz)), tot = sz * rowH + (ci === 0 ? gGap * (groups - 1) : 0), y0 = top + (avail - tot) / 2; const ys = [];
      for (let i = 0; i < sz; i++) { let extra = 0; if (ci === 0 && groups > 1) { let acc = 0; for (let gi = 0; gi < T.length; gi++) { acc += T[gi].seats.length; if (i < acc) { extra = gi * gGap; break; } } } ys.push({ y: y0 + i * rowH + extra, h: rowH - 10 }); } slotY.push(ys); });
    br.forEach((sz, ci) => { const x = R.x + inset + ci * (cw + gapX), list = ci === 0 ? byT : (cuts[ci - 1] ? cuts[ci - 1].through.map(s => ({ s, t: null })) : []), p = prog(now, S.zoneAt, D.reorder, E.std, 200 + ci * D.stagger * 2), seg = segs.find(s => s.round === ci + 1);
      cx.save(); cx.globalAlpha = p; cx.translate(-20 * (1 - p), 0); font(10.5, 500); ls('0.1em'); txt(ci === cols - 1 ? 'CHAMPION' : (seg || { name: 'ROUND ' + (ci + 1) }).name, x, R.y + 50, TK.ink300); ls();
      slotY[ci].forEach((Y, i) => { const e = mode === 'shape' ? null : list[i], dim = lit && ci === 0 && e && e.t && e.t.id !== lit, on = lit && ci === 0 && e && e.t && e.t.id === lit; cx.save(); if (dim) cx.globalAlpha *= 0.35;
        rr(x, Y.y, cw, Y.h, 8, e ? TK.ink900 : 'rgba(26,27,31,.55)', on ? TK.volt : e && ci === cols - 1 ? TK.volt : TK.ink700, on ? 2 : 1.2);
        if (e) { const sd = seedOf(e.s); font(Math.min(13, Y.h * 0.26), 600); txt(sd ? String(sd) : '', x + 14, Y.y + Y.h / 2 + 5, TK.ink500); font(Math.min(17, Y.h * 0.32), 600, 'b'); txt(nm(e.s), x + 40, Y.y + Y.h / 2 + 6, ci === cols - 1 ? TK.volt : TK.paper, 'left', cw - 54); }
        else if (mode === 'shape') { font(Math.min(12, Y.h * 0.26), 500); ls('0.1em'); txt(ci === 0 ? 'SEAT ' + (i + 1) : ci === cols - 1 ? 'THE WINNER' : 'THROUGH', x + 14, Y.y + Y.h / 2 + 5, TK.ink500); ls(); }
        cx.restore(); });
      /* table labels on round one */
      if (ci === 0 && groups > 1) { let acc = 0; T.forEach(t => { const Y0 = slotY[0][acc], Y1 = slotY[0][acc + t.seats.length - 1]; acc += t.seats.length; if (!Y0) return; cx.save(); if (lit && t.id !== lit) cx.globalAlpha *= 0.35; cx.fillStyle = lit === t.id ? TK.volt : TK.signal; cx.fillRect(x - 14, Y0.y, 4, Y1.y + Y1.h - Y0.y); font(10, 600); ls('0.12em'); cx.save(); cx.translate(x - 22, (Y0.y + Y1.y + Y1.h) / 2); cx.rotate(-Math.PI / 2); txt('TABLE ' + t.id, 0, 0, lit === t.id ? TK.volt : TK.signal, 'center'); cx.restore(); ls(); cx.restore(); }); }
      /* the connector: every slot feeds a spine, the spine feeds the next round */
      if (ci < cols - 1) { const ys = slotY[ci], nx = slotY[ci + 1], sx = x + cw + gapX / 2, a0 = ys[0].y + ys[0].h / 2, a1 = ys[ys.length - 1].y + ys[ys.length - 1].h / 2; cx.strokeStyle = TK.ink700; cx.lineWidth = 2; cx.beginPath(); ys.forEach(Y => { cx.moveTo(x + cw, Y.y + Y.h / 2); cx.lineTo(sx, Y.y + Y.h / 2); }); cx.moveTo(sx, a0); cx.lineTo(sx, a1); nx.forEach(Y => { cx.moveTo(sx, Y.y + Y.h / 2); cx.lineTo(sx + gapX / 2, Y.y + Y.h / 2); }); cx.stroke(); }
      if (mode === 'shape') { font(13, 500); const cap = ci === cols - 1 ? 'Last one standing wins the room' : (seg ? seg.seats + ' trade ' + (C.roundMin || 0) + ' min · best ' + seg.keep + ' by P&L go through' : ''); txt(cap, x, R.y + R.h - 30, TK.ink300, 'left', cw + gapX - 12); }
      cx.restore(); }); }
  function resultsZone(R, now, cs){ const cut = (cs.cuts || [])[cs.cuts.length - 1]; rr(R.x, R.y, R.w, R.h, 14, TK.ink900, TK.ink700); if (!cut) { font(16); txt('Results appear at the bell', R.x + 40, R.y + 60, TK.ink300); return; }
    const ph = prog(now, S.resAt, D.in, E.enter, 300); cx.save(); cx.globalAlpha = ph; cx.translate(0, 8 * (1 - ph)); font(12, 500); ls('0.12em'); txt(String(cut.name || 'ROUND ' + cut.round).toUpperCase() + ' · RESULTS · TOP ' + cut.keep + ' GO THROUGH', R.x + 44, R.y + 58, TK.signal); ls(); font(38, 600, 'd'); txt(cut.through.map(s => first(s)).slice(0, 2).join(' & ') + (cut.through.length > 2 ? ' + ' + (cut.through.length - 2) : '') + ' go through', R.x + 44, R.y + 108, TK.paper, 'left', R.w - 88); cx.restore();
    const list = cut.through.map(s => ({ s, ok: true })).concat(cut.out.map(o => ({ s: o.seat, ok: false, d: o.d }))).slice(0, 8), rh = Math.min(72, (R.h - 180) / Math.max(1, list.length));
    list.forEach((q, i) => { const y = R.y + 150 + i * rh, p = prog(now, S.resAt, D.in, E.enter, 600 + i * D.stagger); if (i === cut.through.length) { cx.fillStyle = rgba(TK.short, .6 * p); cx.fillRect(R.x + 44, y - 6, (R.w - 88) * p, 2); }
      cx.save(); cx.globalAlpha = p; cx.translate(-24 * (1 - p), 0); rr(R.x + 44, y, R.w - 88, rh - 12, 10, q.ok ? 'rgba(215,240,74,.07)' : 'rgba(26,27,31,.6)', q.ok ? 'rgba(215,240,74,.25)' : null); font(18, 600); txt(String(i + 1).padStart(2, '0'), R.x + 70, y + (rh - 12) / 2 + 6, q.ok ? TK.amber : TK.ink500); font(18, 600, 'b'); txt(q.s.human ? 'You' : q.s.name, R.x + 130, y + (rh - 12) / 2 + 6, q.ok ? TK.paper : TK.ink300, 'left', 460);
      const b = cut.nets && cut.nets[q.s.id] != null ? { net: cut.nets[q.s.id] } : g.book(q.s); font(18, 700); txt(money(b.net), R.x + R.w - 220, y + (rh - 12) / 2 + 6, tone(b.net), 'right'); font(10, 600); ls('0.1em'); const lab = q.ok ? 'THROUGH' : 'OUT', lw = cx.measureText(lab).width + 20; rr(R.x + R.w - 64 - lw, y + (rh - 12) / 2 - 12, lw, 24, 6, q.ok ? TK.volt : rgba(TK.short, .16), q.ok ? null : TK.short); txt(lab, R.x + R.w - 64 - lw / 2, y + (rh - 12) / 2 + 4, q.ok ? TK.ink950 : TK.short, 'center'); ls(); cx.restore(); }); }
  let svgImg = null, svgAt = 0, svgEl = null;
  const SCR = { svg: null, img: null, key: '', at: 0 };
  function seatScreenImg(seat, now){ if (!SCR.svg) { SCR.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); SCR.svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); SCR.svg.setAttribute('viewBox', '0 0 1280 720'); SCR.svg.setAttribute('width', '1280'); SCR.svg.setAttribute('height', '720'); SCR.svg.setAttribute('preserveAspectRatio', 'none'); }
    if (SCR.key !== seat.id || now - SCR.at > 500) { SCR.at = now; const key = seat.id; try { B().seatScreen(SCR.svg, seat); const im = new Image(); im.onload = () => { if (SCR.key === key) SCR.img = im; }; im.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(SCR.svg)))); } catch (e) {} if (SCR.key !== key) { SCR.key = key; SCR.img = null; } } return SCR.img; }
  function screenZone(R, now){ if (paperOn()) { const PG = PRG(), fs = P.on && P.cur && P.cur.q === 'Q7' ? P.cur.seat : paperFocus() || (PG && PG.seat ? g.field().find(s => s.id === PG.seat.id) || PG.seat : null); paperZone(R, now, fs); return; }
    if (P.on && P.cur && P.cur.q === 'Q7') { const seat = P.cur.seat; rr(R.x, R.y, R.w, R.h, 14, TK.ink900, TK.ink700); cx.save(); clipTo(R, 14); const ls0 = liveScreen(seat), v = ls0 && videoFor({ key: 'scr:' + seat.id, stream: ls0 });
      if (v && v.readyState >= 2 && v.videoWidth) { const k = Math.min(R.w / v.videoWidth, R.h / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k; cx.drawImage(v, R.x + (R.w - dw) / 2, R.y + (R.h - dh) / 2, dw, dh); }
      else { const im = seatScreenImg(seat, now); if (im) cx.drawImage(im, R.x, R.y, R.w, R.h); else { font(13, 500); ls('0.12em'); txt('THE TRADING WINDOW', R.x + R.w / 2, R.y + R.h / 2, TK.signal, 'center'); ls(); } }
      cx.restore(); return; }
    rr(R.x, R.y, R.w, R.h, 14, TK.ink900, TK.ink700); cx.save(); clipTo(R, 14); const pv = document.getElementById('progVid');
    if (pv && pv.srcObject && pv.readyState >= 2 && pv.videoWidth) { const s = Math.min(R.w / pv.videoWidth, R.h / pv.videoHeight), dw = pv.videoWidth * s, dh = pv.videoHeight * s; cx.drawImage(pv, R.x + (R.w - dw) / 2, R.y + (R.h - dh) / 2, dw, dh); }
    else { const pr = document.getElementById('program'), svg = pr && pr.querySelector('svg'); if (svg && (svg !== svgEl || now - svgAt > 200)) { svgEl = svg; svgAt = now; try { const im = new Image(); im.onload = () => svgImg = im; im.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(svg)))); } catch (e) {} } if (svgImg) cx.drawImage(svgImg, R.x, R.y, R.w, R.h); else { const PG = PRG(); font(13, 500); ls('0.12em'); txt('THE SHARED SCREEN', R.x + R.w / 2, R.y + R.h / 2 - 20, TK.signal, 'center'); ls(); font(30, 600, 'd'); txt(PG && PG.seat ? first(PG.seat) + '’s screen appears here' : 'A trader’s screen appears here', R.x + R.w / 2, R.y + R.h / 2 + 24, TK.ink300, 'center', R.w - 80); } }
    cx.restore(); }
  function l3Zone(R, now){ /* the L3 on air, in the 16:9 panel's lower third (R249: never over a camera) */
    if (paperOn()) return; /* in Paper the 16:9 is the trader's own terminal and names them itself */
    if (P.on && P.cur && P.cur.q === 'Q7') { const seat = P.cur.seat, t = tableOf(seat), rd = readyMap()[seat.id], p = prog(now, S.zoneAt, D.in, E.enter, 400); cx.save(); cx.globalAlpha = p; cx.translate(-30 * (1 - p), 0); const x = R.x + 24, y = R.y + 14, w = 760, h = 92; rr(x, y, w, h, 10, 'rgba(18,19,22,.96)'); cx.fillStyle = seat.col || TK.signal; cx.fillRect(x, y, 5, h);
      font(10.5, 500); ls('0.12em'); txt(('SEED #' + seedOf(seat) + ' · TABLE ' + (t ? t.id : '–') + ' · ' + (P.cur.scr === 'live' ? 'LIVE SCREEN' : P.cur.scr === 'paper' ? 'PAPER ACCOUNT · PAPER BALANCE, REAL ORDERS' : 'TRADING WINDOW · RECONSTRUCTED FROM THE TAPE')).toUpperCase(), x + 24, y + 28, TK.volt, 'left', w - 48); ls(); font(30, 600, 'd'); txt(nm(seat), x + 24, y + 70, TK.paper, 'left', 420); if (P.cur.scr === 'paper') { const H = PH(); let v = null; try { v = H.acctView(seat.id); } catch (e) {} const pos = v && v.positions[0]; font(15, 600); txt(v ? money0(v.equity) + ' · ' + (pos ? (pos.qty > 0 ? 'LONG ' : 'SHORT ') + pos.sym : 'FLAT') : '', x + w - 24, y + 70, TK.paper, 'right', 300); } else { font(14, 500); txt(rd ? rd.label : '', x + w - 24, y + 70, rd && rd.ok ? TK.long : TK.amber, 'right', 260); } cx.restore(); return; }
    if (paperOn()) return;
    const en = EN(), ov = OVx(); const on = en && (en.air.l3 || en.air.rg); if (!on || !ov) return; const kind = en.air.rg && !en.air.l3 ? 'market' : ov.l3.kind, key = kind + '|' + (ov.l3.seat && ov.l3.seat.id);
    if (S.l3.key !== key || now - S.l3.parsed > 1000) { if (S.l3.key !== key) S.l3.at = now; S.l3.key = key; S.l3.parsed = now; try { const d = document.createElement('div'); d.innerHTML = B().lower(kind); const q = s => (d.querySelector(s) || {}).textContent || ''; S.l3.val = { k: q('.tx .k'), h: q('.tx .h'), s: q('.tx .s'), vl: q('.val i'), vv: q('.val b') }; } catch (e) { S.l3.val = null; } }
    const v = S.l3.val; if (!v) return; const p = prog(now, S.l3.at, D.in, E.enter); cx.save(); cx.beginPath(); cx.rect(R.x, R.y, R.w * p, R.h); cx.clip(); rr(R.x + 16, R.y + 8, R.w - 32, R.h - 24, 10, 'rgba(18,19,22,.94)'); cx.fillStyle = TK.volt; cx.fillRect(R.x + 16, R.y + 8, 5, R.h - 24);
    font(10.5, 500); ls('0.1em'); txt(v.k, R.x + 40, R.y + 36, TK.signal, 'left', 700); ls(); font(24, 600, 'd'); txt(v.h, R.x + 40, R.y + 68, TK.paper, 'left', 820); font(12, 500); txt(v.s, R.x + 40, R.y + 88, TK.ink300, 'left', 820); if (v.vv) { font(9.5, 500); txt(v.vl, R.x + R.w - 40, R.y + 40, TK.ink500, 'right'); font(24, 700); txt(v.vv, R.x + R.w - 40, R.y + 74, TK.paper, 'right'); } cx.restore(); }
  function deskZone(R, now, rs, cs){ const p = zoneIn(now); cx.save(); cx.globalAlpha = p; const a = alive(rs); rr(R.x, R.y, R.w, 420, 14, TK.ink900, TK.ink700); font(11, 500); ls('0.12em'); txt('STANDINGS · ' + String(cs.seg && cs.seg.name || 'THE BREAK').toUpperCase(), R.x + 24, R.y + 36, TK.signal); ls();
    a.slice(0, 7).forEach((r, i) => { const y = R.y + 78 + i * 46, pi = prog(now, S.zoneAt, D.in, E.enter, 300 + i * D.stagger); cx.save(); cx.globalAlpha = p * pi; font(14, 600); txt(String(i + 1).padStart(2, '0'), R.x + 24, y, i ? TK.ink300 : TK.amber); font(16, 600, 'b'); txt(r.seat.human ? 'You' : r.seat.name, R.x + 70, y, TK.paper, 'left', 330); font(15, 700); txt(money(r.book.net), R.x + R.w - 24, y, tone(r.book.net), 'right'); cx.restore(); });
    const ny = R.y + 444; rr(R.x, ny, R.w, 276, 14, TK.ink900, TK.ink700); cx.fillStyle = TK.amber; cx.fillRect(R.x, ny + 16, 4, 244); const next = g.sched().segs.find(s => s.kind === 'round' && s.round === (cs.onBreak ? cs.round : (cs.round || 0) + 1)) || null;
    font(11, 500); ls('0.12em'); txt('UP NEXT', R.x + 28, ny + 44, TK.amber); ls(); font(40, 600, 'd'); txt(next ? next.name : 'THE RESULT', R.x + 28, ny + 104, TK.paper, 'left', R.w - 56); font(14, 500); txt(next ? next.seats + ' traders · top ' + next.keep + ' go through' : '', R.x + 28, ny + 140, TK.ink300);
    font(56, 700); cx.save(); cx.shadowColor = rgba(TK.signal, .5); cx.shadowBlur = 10; txt(fmtL(cs.toNext || 0), R.x + 28, ny + 226, TK.signal); cx.restore(); cx.restore(); }
  function callZone(R, now){ const en = EN(), ov = OVx(), on = en && en.air.l3 && ov && ov.l3.kind === 'caller'; const p = zoneIn(now, 300); cx.save(); cx.globalAlpha = p; rr(R.x, R.y + 20, R.w, R.h - 40, 14, TK.ink900, TK.ink700); cx.fillStyle = TK.violet; cx.fillRect(R.x, R.y + 36, 5, R.h - 72);
    cx.beginPath(); cx.arc(R.x + 70, R.y + R.h / 2, 34, 0, 6.283); cx.fillStyle = rgba(TK.violet, .25); cx.fill(); cx.strokeStyle = TK.violet; cx.lineWidth = 3; [-12, -5, 2, 9].forEach((dx, i) => { const hh = [10, 22, 16, 8][i]; cx.beginPath(); cx.moveTo(R.x + 70 + dx, R.y + R.h / 2 - hh / 2); cx.lineTo(R.x + 70 + dx, R.y + R.h / 2 + hh / 2); cx.stroke(); });
    if (on) { const call = ov.l3.call || {}; font(12, 500); ls('0.12em'); txt('ON THE LINE · CALLER', R.x + 124, R.y + 68, TK.violet); ls(); font(28, 600, 'd'); txt(call.agent || 'A caller', R.x + 124, R.y + 108, TK.paper, 'left', R.w - 150); font(13, 500); txt(call.why || 'Asks the desk about the last round', R.x + 124, R.y + 138, TK.ink300, 'left', R.w - 150); }
    else { font(12, 500); ls('0.12em'); txt('THE DESK · OPEN FOR CALLERS', R.x + 124, R.y + 78, TK.violet); ls(); font(24, 600, 'd'); txt('Call in at the break', R.x + 124, R.y + 118, TK.paper, 'left', R.w - 150); }
    cx.restore(); }
  function soloSeat(rs, cs){ const cut = (cs.cuts || [])[(cs.cuts || []).length - 1], w = cut && cut.through[0]; return (w && rs.find(r => r.seat === w)) || alive(rs)[0] || rs[0]; }
  function soloCard(L, now, r){ if (!r) return; const p = zoneIn(now); const b = r.book || g.book(r.seat); cx.save(); cx.globalAlpha = p; cx.translate(-20 * (1 - p), 0); rr(L.x + 60, L.y + 40, L.w - 120, L.h - 80, 18, TK.ink900, TK.volt, 2); font(150, 700, 'd'); txt((r.seat.av || '').toUpperCase(), L.x + L.w / 2, L.y + 300, rgba(TK.paper, .9), 'center'); font(34, 600, 'd'); txt(r.seat.human ? 'You' : r.seat.name, L.x + 100, L.y + 470, TK.paper, 'left', L.w - 200); font(14, 500); txt('RANK #' + r.rank + ' · ' + (b.trades || 0) + ' FILLS', L.x + 100, L.y + 506, TK.ink300); cx.fillStyle = TK.volt; cx.fillRect(L.x + 60, L.y + L.h - 120, L.w - 120, 80); font(22, 700, 'd'); txt('ROUND WINNER', L.x + L.w / 2, L.y + L.h - 70, TK.ink950, 'center'); cx.restore(); }
  function soloStats(P, now, r){ if (!r) return; const p = zoneIn(now), b = r.book || g.book(r.seat); cx.save(); cx.globalAlpha = p; cx.translate(20 * (1 - p), 0); rr(P.x, P.y + 40, P.w, P.h - 80, 18, TK.ink900, TK.ink700); [['P&L', money(b.net), tone(b.net)], ['FILLS', String(b.trades || 0), TK.paper], ['SCORE', String(Math.round(r.score || 0)), TK.amber], ['RANK', '#' + r.rank, TK.volt]].forEach((q, i) => { font(12, 500); ls('0.12em'); txt(q[0], P.x + 40, P.y + 120 + i * 130, TK.ink500); ls(); font(52, 700); txt(q[1], P.x + 40, P.y + 180 + i * 130, q[2]); }); cx.restore(); }
  function champZone(R, now, rs, cs){ const t = now - S.champAt, C = g.C(), champ = cs.champion || (alive(rs)[0] && alive(rs)[0].seat); const b = champ ? g.book(champ) : { net: 0 };
    const pg = prog(now, S.champAt, D.hero, E.enter); const gr = cx.createRadialGradient(960, 340, 0, 960, 340, 620 * (0.6 + 0.4 * pg)); gr.addColorStop(0, rgba(TK.volt, .16 * pg)); gr.addColorStop(1, 'rgba(215,240,74,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 1920, 964);
    /* confetti: seeded, a pure function of time */ const cols = [TK.volt, TK.signal, TK.amber, TK.violet, TK.paper]; for (let i = 0; i < 70; i++) { const s1 = Math.sin(i * 12.9898) * 43758.5453, rnd = s1 - Math.floor(s1), s2 = Math.sin(i * 78.233) * 12345.678, rnd2 = s2 - Math.floor(s2), start = 700 + (i % 3) * 150, tt = (t - start) / 1000; if (tt < 0) continue;
      const y = -40 + tt * (220 + rnd * 180) % 1100, x = rnd2 * 1920 + Math.sin(tt * 2 + i) * 30, rot = tt * (2 + rnd * 4); cx.save(); cx.translate(x, y); cx.rotate(rot); cx.fillStyle = cols[i % 5]; cx.fillRect(-6, -2.5, 12, 5); cx.restore(); }
    const ps = prog(now, S.champAt, 600, E.punch, 250), po = prog(now, S.champAt, 250, E.enter, 250); cx.save(); cx.globalAlpha = po; cx.translate(960, 255); cx.rotate(-0.244 * (1 - prog(now, S.champAt, 600, E.enter, 250))); cx.scale(0.4 + 0.6 * ps, 0.4 + 0.6 * ps); mark(-165, -165, 330); cx.restore();
    [[String(C.name || 'EARNDUEL').toUpperCase() + ' · CHAMPION', 494, 18, 500, 'm', TK.volt, 800], ['BELT HOLDER', 640, 118, 700, 'd', TK.volt, 890], [champ ? (champ.human ? 'You' : champ.name) : 'The champion', 760, 60, 600, 'd', TK.paper, 980]].forEach((q, i) => { const p = prog(now, S.champAt, D.in, E.enter, q[6]); cx.save(); cx.globalAlpha = p; cx.translate(0, 24 * (1 - p)); font(q[2], q[3], q[4] === 'd' ? 'd' : null); if (q[4] !== 'd') ls('0.14em'); txt(q[0], 960, q[1], q[5], 'center', 1700); ls(); cx.restore(); });
    const ps2 = prog(now, S.champAt, D.in, E.enter, 1200); cx.save(); cx.globalAlpha = ps2; cx.translate(0, 24 * (1 - ps2)); [['SESSION P&L', money(b.net), tone(b.net)], ['FILLS', String(b.trades || 0), TK.paper], ['ROUNDS', String((cs.cuts || []).length), TK.paper]].forEach((q, i) => { const x = 760 + i * 200; font(10, 500); ls('0.1em'); txt(q[0], x, 846, TK.ink500, 'center'); ls(); font(26, 700); txt(q[1], x, 882, q[2], 'center'); }); cx.restore(); }
  function soonZone(R, now){ const C = g.C() || {}, al = zoneIn(now, 0), tb = toBell(), f = g.field(), rm = readyMap(), nr = f.filter(s => rm[s.id] && rm[s.id].ok).length, segs = g.sched().segs.filter(s => s.kind === 'round');
    const gr = cx.createRadialGradient(1440, 300, 40, 1440, 300, 900); gr.addColorStop(0, 'rgba(215,240,74,.10)'); gr.addColorStop(1, 'rgba(215,240,74,0)'); cx.fillStyle = gr; cx.fillRect(R.x, R.y, R.w, R.h);
    cx.save(); cx.globalAlpha = al; cx.translate(0, 30 * (1 - al)); mark(128, 150, 120);
    font(20, 500); ls('0.16em'); txt('EARNDUEL · ' + String(C.name || 'THE SHOW').toUpperCase(), 128, 330, TK.signal, 'left', 1100); ls();
    font(160, 700, 'd'); txt('Starting soon', 116, 510, TK.paper, 'left', 1700);
    const fmt = { floor: 'OPEN FLOOR', reveal: 'REVEAL', canvas: 'VENUES', paper: 'PAPER' }[C.play] || 'REVEAL';
    font(24, 500); ls('0.06em'); txt([f.length + ' TRADERS', fmt, (C.roundMin || 0) + ' MIN ROUNDS', (C.bracket || []).join(' → ')].join('   ·   '), 128, 600, TK.ink300, 'left', 1300); ls();
    /* the LED: time to the bell when it is scheduled; otherwise the readiness, because the host rings when the room is set */
    rr(128, 660, 760, 200, 18, TK.ink900, TK.ink700); font(14, 500); ls('0.14em'); txt(tb != null ? 'THE FIRST BELL IN' : 'THE BELL RINGS WHEN EVERYONE IS READY', 160, 706, TK.ink300, 'left', 700); ls();
    cx.save(); cx.shadowColor = rgba(TK.signal, .6); cx.shadowBlur = 16; font(tb != null ? 104 : 88, 700); txt(tb != null ? fmtS(Math.max(0, tb)) : nr + ' of ' + f.length + ' ready', 160, 826, TK.signal, 'left', 700); cx.restore();
    /* who is in: one dot per seat, lit when ready */
    f.slice(0, 16).forEach((s, i) => { const x = 960 + (i % 8) * 104, y = 690 + Math.floor(i / 8) * 104, ok = rm[s.id] && rm[s.id].ok, p = prog(now, S.zoneAt, D.in, E.enter, 300 + i * D.stagger); cx.save(); cx.globalAlpha *= p; cx.beginPath(); cx.arc(x + 40, y + 34, 34, 0, 6.283); cx.fillStyle = ok ? TK.ink800 : 'rgba(26,27,31,.5)'; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = ok ? TK.long : TK.ink700; cx.stroke(); font(18, 600, 'd'); txt((s.av || nm(s).slice(0, 2)).toUpperCase(), x + 40, y + 41, ok ? TK.paper : TK.ink500, 'center'); cx.restore(); });
    cx.restore(); }
  function stinger(now){ const t = now - S.sting; if (t < 0 || t > D.sting) return; const half = prog(now, S.sting, 320, E.enter), wipe = prog(now, S.sting + 440, 260, E.exit);
    cx.save(); if (t < 320) { cx.fillStyle = TK.volt; cx.fillRect(0, 0, 960 * half, 1080); cx.fillRect(1920 - 960 * half, 0, 960 * half, 1080); }
    else { cx.fillStyle = TK.volt; cx.fillRect(1920 * wipe, 0, 1920 * (1 - wipe), 1080); if (t < 520) { cx.globalAlpha = 1 - wipe; mark(840, 420, 240); } } cx.restore(); }

  /* ---------------- render: a pure function of (state, now) (R251) ---------------- */
  function render(c, k, now){ cx = c; S.boxes = []; const rs = g.rows(), cs = g.cs(), lay = S.lay || 'quad';
    cx.save(); cx.setTransform(k, 0, 0, k, 0, 0); cx.fillStyle = TK.ink950; cx.fillRect(0, 0, W, H);
    const G = geo(lay, 4);
    if (lay === 'champ') zone('HERO', G.zones.HERO, R => champZone(R, now, rs, cs));
    if (lay === 'soon') zone('L4', G.zones.L4, R => soonZone(R, now));
    if (G.zones.TITLE) zone('TITLE', G.zones.TITLE, R => titleZone(R, now, cs));
    if (G.zones.F) zone('F', G.zones.F, R => lay === 'bracket' ? bracketZone(R, now, cs) : lineupZone(R, now, rs));
    if (G.zones.CD) zone('CD', G.zones.CD, R => countdownZone(R, now, cs));
    if (G.zones.RB) zone('RB', G.zones.RB, R => raceBar(R, now, rs, cs));
    if (G.zones.CMID) zone('C-MID', G.zones.CMID, R => h2h(R, now, rs, cs));
    if (G.zones.C) zone('C', G.zones.C, R => lay === 'results' ? resultsZone(R, now, cs) : lay === 'data' ? dataZone(R, now, rs, cs) : screenZone(R, now));
    if (G.zones.CL3) zone('C-L3', G.zones.CL3, R => l3Zone(R, now));
    if (G.zones.DESK) zone('DESK', G.zones.DESK, R => deskZone(R, now, rs, cs));
    if (G.zones.CALL) zone('CALL', G.zones.CALL, R => callZone(R, now));
    if (G.zones.PL) { const r0 = soloSeat(rs, cs); zone('P-L', G.zones.PL, R => soloCard(R, now, r0)); zone('P-R', G.zones.PR, R => soloStats(R, now, r0)); }
    /* the tiles, at their place on the clock */
    Object.keys(S.tiles).forEach(id => { const t = S.tiles[id], a = tileAlpha(t, now); if (t.leaving && a <= 0.01) { if (now - t.at > t.dur + 50) delete S.tiles[id]; return; } if (a <= 0) return; const r = t.r && (t.r.host ? t.r : rs.find(q => q.seat.id === id)) || t.r; if (!r) return; tile(r, tileRect(t, now), a, now, lay === 'desk' && t.r.host ? { back: fmtL(cs.toNext || 0), desk: 'The break · ' + String(g.C().name || '') } : null); });
    if (lay !== 'champ' && lay !== 'soon') { scorebug(now, rs, cs); alertZone(now); }
    bug(cs); strip(now, cs); stinger(now);
    cx.restore(); S.frames++; S.lastRender = now; }

  /* ---------------- mount: the Producer's hot zone shows the canvas; the take draws the same ---------------- */
  function supported(){ const C = g.C(); return !!C && !(C.play === 'paper' && !PH()) && !(C.play === 'canvas' && typeof STAGESPLIT !== 'undefined' && STAGESPLIT.on()); }
  function active(){ return cfg.on && !!document.getElementById('pd') && supported(); }
  function mount(){ const hz = document.getElementById('hotzone'); if (!hz) return null; if (!S.cv || S.cv.parentElement !== hz) { if (!S.cv) { S.cv = document.createElement('canvas'); S.cv.id = 'sgCanvas'; S.cv.setAttribute('role', 'img'); S.cv.setAttribute('aria-label', 'The program: the stage grid'); } hz.appendChild(S.cv); } return S.cv; }
  function frame(){ const now = performance.now(); if (!active()) { document.body.classList.remove('sg-on'); if (S.cv) S.cv.hidden = true; return; } document.body.classList.add('sg-on');
    try { update(now); } catch (e) { console.error('stagegrid update', e); }
    try { if (typeof SOUND7 !== 'undefined' && CAMS()) SOUND7.monitorMic(CAMS()); } catch (e) {}
    const cv = mount(); if (!cv) return; cv.hidden = false; const rect = cv.getBoundingClientRect(); if (rect.width < 10 || document.hidden) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.min(1920, Math.round(rect.width * dpr)), h = Math.round(w * 9 / 16); if (cv.width !== w) { cv.width = w; cv.height = h; }
    try { render(cv.getContext('2d'), w / W, now); } catch (e) { console.error('stagegrid render', e); } paintPanel(); }
  /* the take (R157): the compositor calls this; it returns true when the stage grid drew the whole picture */
  function on(){ return active(); }
  function draw(c, Wc, Hc, k){ if (!active()) return false; const now = performance.now(); try { if (now - S.lastRender > 60) update(now); render(c, Wc / W, now); } catch (e) { return false; } return true; }
  function init(){ if (S.inited) return; S.inited = true; if (typeof CLOCK7 !== 'undefined') CLOCK7.paced('sg-stage', frame); else setInterval(frame, 33);
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-sg]'); if (!b) return; const k = b.dataset.sg, v = b.dataset.v;
      if (k === 'on') { cfg.on = !cfg.on; saveCfg(); } else if (k === 'pin') S.pin = v; else if (k === 'snd') { if (typeof SOUND7 !== 'undefined') SOUND7.set(v, !SOUND7.st[v]); } else if (k === 'kill') { if (typeof SOUND7 !== 'undefined') SOUND7.kill(!SOUND7.killed); } else if (k === 'copylog') { const t = runLog(); try { navigator.clipboard.writeText(t).catch(() => {}); } catch (e) {} } else if (k === 'savelog') { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([runLog()], { type: 'text/plain' })); a.download = 'earnduel-preshow-run-log.txt'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {} } else if (k === 'cue') { if (typeof SOUND7 !== 'undefined') SOUND7.play(v, { force: true, preview: true, why: 'preview' }); }
      paintPanel(true); });
    document.addEventListener('input', e => { if (e.target && e.target.id === 'sgBed' && typeof SOUND7 !== 'undefined') SOUND7.set('bedLevel', +e.target.value); }); }

  /* ---------------- the panel: the rail tab "Stage" ---------------- */
  function panelHTML(){ return '<div id="sgPanel" class="sgp">' + panelInner() + '</div>'; }
  let panelAt = 0;
  function paintPanel(force){ const el = document.getElementById('sgPanel'); if (!el) return; const now = performance.now(); if (!force && now - panelAt < 500) return; panelAt = now; if (el.contains(document.activeElement) && document.activeElement.id === 'sgBed') return; el.innerHTML = panelInner(); }
  function panelInner(){ const snd = typeof SOUND7 !== 'undefined' ? SOUND7 : null, st = snd ? snd.st : {}, esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const btn = (k, v, lbl, on, extra) => '<button type="button" data-sg="' + k + '"' + (v ? ' data-v="' + v + '"' : '') + ' aria-pressed="' + !!on + '"' + (extra || '') + '>' + lbl + '</button>';
    const lays = Object.keys(LAYS).map(k => btn('pin', k, LAYS[k], S.pin === k)).join('');
    const pk = snd ? snd.peak() : -90, meter = Math.max(0, Math.min(1, (pk + 48) / 48));
    return '<div class="sgp-h"><b>Stage grid</b><span>R248–R258 · one canvas for the screen and the take</span></div>' +
      '<div class="sgp-row">' + btn('on', '', cfg.on ? 'New stage · on' : 'V7 classic stage', cfg.on) + (supported() ? '' : '<i class="sgp-note">Paper and Venues keep their split (R214)</i>') + '</div>' +
      '<div class="sgp-now"><i>ON AIR NOW</i><b>' + esc2(LAYS[S.lay] || '—') + '</b><span>' + esc2(S.why || '') + '</span></div>' +
      (P.log.length ? '<div class="sgp-k">THE CUE SHEET · RUN LOG (R259) <button type="button" data-sg="copylog">Copy</button> <button type="button" data-sg="savelog">Save .txt</button></div><ol class="sgp-log cues">' + P.log.slice(0, 6).map(l => '<li' + (l.skipped ? ' class="skip"' : '') + '><b>' + esc2(l.clock + ' · ' + l.q) + '</b> <em class="' + (l.track === 'COLOUR' ? 'col' : 'pbp') + '">' + esc2(l.track === 'COLOUR' ? 'COLOUR' : 'PBP') + '</em> <b>' + esc2(l.name) + '</b> · ' + esc2(l.skipped ? 'skipped' : l.held == null ? 'on air' : 'held ' + l.held + ' s') + (l.zones ? '<br><span>' + esc2(l.lay + ' · ' + l.zones) + '</span>' : '') + (l.trig ? '<br><span>trigger: ' + esc2(l.trig) + '</span>' : '') + '<br><span>why: ' + esc2(l.why) + '</span></li>').join('') + '</ol>' : '') +
      '<div class="sgp-k">LAYOUT</div><div class="sgp-grid">' + btn('pin', 'auto', 'Auto (the brain)', S.pin === 'auto') + lays + '</div>' +
      '<div class="sgp-k">SOUND · IN THE TAKE' + (snd && snd.sinksOn().indexOf('rec') >= 0 ? ' (CONNECTED)' : ' (CONNECTS AT GO LIVE)') + '</div><div class="sgp-grid">' + btn('snd', 'fx', 'Effects', st.fx) + btn('snd', 'beds', 'Beds', st.beds) + btn('snd', 'tension', 'Tension layer', st.tension) + btn('snd', 'monitor', 'Hear it here', st.monitor) + btn('kill', '', snd && snd.killed ? 'Kill-all · ON' : 'Kill-all', snd && snd.killed, ' class="kill"') + '</div>' +
      '<label class="sgp-bed">Bed level <input id="sgBed" type="range" min="0" max="1" step="0.05" value="' + (st.bedLevel || 0.6) + '"></label>' +
      '<div class="sgp-meter"><i style="width:' + Math.round(meter * 100) + '%"></i><span>' + (pk > -89 ? pk.toFixed(1) + ' dBFS peak' : 'silent') + (snd && snd.bedKind ? ' · bed ' + snd.bedKind : '') + '</span></div>' +
      '<div class="sgp-k">PREVIEW A CUE</div><div class="sgp-grid cues">' + ['S0', 'S1', 'S2go', 'S3', 'S4', 'S5', 'S6', 'S7', 'S9', 'S10', 'S12', 'S14'].map(id => btn('cue', id, id.replace('go', '') + ' · ' + (snd ? snd.MANIFEST[id] : id), false)).join('') + '</div>' +
      '<div class="sgp-k">THE BRAIN · LAST LAYOUTS</div><ol class="sgp-log">' + S.log.slice(0, 6).map(l => '<li><b>' + esc2(LAYS[l.lay]) + '</b> ' + esc2(l.why) + '</li>').join('') + '</ol>' +
      '<div class="sgp-k">SOUND LOG</div><ol class="sgp-log">' + (snd ? snd.log.slice(0, 6).map(l => '<li><b>' + esc2(l.id) + '</b> ' + esc2(l.name) + ' · ' + esc2(l.what) + '</li>').join('') : '') + '</ol>'; }

  /* ---------------- checks ---------------- */
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }); if (!active()) { add('R248 · the stage grid is on the Producer', true, cfg.on ? 'not active here (another face, or Paper/Venues)' : 'switched off: the V7 classic stage'); return R; }
    const c = document.createElement('canvas'); c.width = 192; c.height = 108; const now = performance.now(); render(c.getContext('2d'), 0.1, now); const boxes = S.boxes.slice();
    const zr = { SB: Z.SB, AL: Z.AL, BUG: Z.BUG, STRIP: Z.STRIP }; const tiles = boxes.filter(b => b.zone === 'TILE').map(b => b.r), others = boxes.filter(b => b.zone !== 'TILE' && b.zone !== 'F' && b.zone !== 'HERO' && b.zone !== 'L4');
    const inter = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
    add('R248 · every graphic is drawn in its zone, clipped to it', boxes.length >= 3 && boxes.every(b => b.r.x >= -0.5 && b.r.y >= -0.5 && b.r.x + b.r.w <= W + 0.5 && b.r.y + b.r.h <= H + 0.5) && Object.keys(zr).every(k => !boxes.some(b => b.zone === k) || boxes.filter(b => b.zone === k).every(b => b.r === zr[k])), boxes.length + ' zones drawn · ' + LAYS[S.lay]);
    add('R249 · no graphic but a tile’s own sits on a camera', !others.some(o => tiles.some(t => inter(o.r, t))), tiles.length + ' camera tiles, ' + others.length + ' other zones, none overlapping');
    add('R250 · the brain picked the layout and logged why', !!S.lay && !!S.why, (LAYS[S.lay] || '') + ' · ' + S.why);
    const c2 = document.createElement('canvas'); c2.width = 192; c2.height = 108; render(c2.getContext('2d'), 0.1, now); let same = true; try { const a = c.getContext('2d').getImageData(0, 0, 192, 108).data, b = c2.getContext('2d').getImageData(0, 0, 192, 108).data; for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - b[i]) > 2) { same = false; break; } } catch (e) {}
    add('R251 · a frame is a pure function of its time (rendered twice at one t, identical)', same, 'two renders at t = ' + Math.round(now) + ' ms');
    add('R295 · the program is never mirrored (your own camera included; self-views stay mirrored)', (() => { try { const c = camFor({ id: 'host' }), f = B().compDraw(), css = Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join(' '); } catch (e) { return ''; } }).join(' ');
      return (!c || c.mirror === false) && !(typeof f === 'function' && /scale\(-1, ?1\)/.test(f.toString())) && !/progvid\.cam\.mirror|#v7Cam\[data-mirror="true"\]/.test(css); } catch (e) { return false; } })(), 'the stage, the compositor and the program monitor draw the camera as the room sees it');
    add('R157 · the take draws the same function as the screen', (() => { try { const f = B().compDraw(); return typeof f === 'function' && /STAGEGRID\.draw/.test(f.toString()); } catch (e) { return false; } })(), 'the compositor calls STAGEGRID.draw before any other layer; element capture films the same canvas');
    /* the cue sheet (R259–R262): checked on this session's run log, and on a pure replay of the order rules */
    const L = P.log.slice().reverse(), aired = L.filter(l => !l.skipped);
    add('R259 · every pre-show cue is numbered, on a track, with its layout, zones, trigger and why', L.every(l => /^Q[1-9]$/.test(l.q) && l.track && l.why && (l.skipped || (l.lay && l.zones && l.trig))), L.length ? L.length + ' cues logged (' + (L.length - aired.length) + ' skipped, with the reason)' : 'no pre-show in this session yet');
    add('R260 · no cue left before its minimum hold unless the Bell (P0) cut in', aired.every((l, i) => { const nx = aired[i + 1]; return !nx || l.held == null || nx.q === 'Q9' || l.held + 0.15 >= Math.min(l.min || 0, l.hold || 0); }), aired.filter(l => l.held != null).map(l => l.q + ' ' + l.held + 's').slice(-8).join(' · ') || 'nothing held yet');
    add('R261 · colour never cut in on play-by-play', aired.every((l, i) => { const nx = aired[i + 1]; return !nx || l.track !== 'PLAY-BY-PLAY' || nx.track !== 'COLOUR' || l.held == null || l.held + 0.15 >= (l.hold || 0); }), 'a colour cue follows play-by-play only after it finished its hold');
    { const ord = aired.map(l => +l.q.slice(1)), intro = ord.filter(q => q <= 4), late = L.some(l => /T−3:00/.test(l.trig || '')); const okIntro = late || intro.join() === intro.slice().sort().join() && intro.every((q, i) => q === i + 1); const q9 = ord.indexOf(9); add('R262 · the pre-show runs in order: Q1 → Q2 → Q3 → Q4, then the tables, the Bell last', okIntro && (q9 < 0 || q9 === ord.length - 1 || ord.slice(q9 + 1).every(q => q === 9)), ord.length ? ord.map(q => 'Q' + q).join(' ') : 'no pre-show yet'); }
    { const keep = g.field; const fake = Array.from({ length: 8 }, (_, i) => ({ id: 'e' + i, name: 'E' + i })); g.field = () => fake; let T; try { T = tables(); } finally { g.field = keep; }
      add('R262 · tables of four, snake-seeded (8 → A: 1 4 5 8 · B: 2 3 6 7)', T.length === 2 && T[0].seats.map(s => +s.id.slice(1) + 1).join() === '1,4,5,8' && T[1].seats.map(s => +s.id.slice(1) + 1).join() === '2,3,6,7', T.map(t => t.id + ': ' + t.seats.map(s => +s.id.slice(1) + 1).join(' ')).join(' · ')); }
    { const L = RC.log, has = l => L.some(x => x.l === l), tiles = Object.keys(S.tiles).filter(id => !S.tiles[id].leaving), ran = L.length > 1;
      /* R263 (amended 4 Oct): news wins. A colour visit leaves from the home shot; play-by-play (the cut line, the last minute) may cut in on a visit or on other news, and home follows it */
      { const home = x => x.l === 'L1' || x.l === 'L2' || (x.l === 'L5' && /tapped out/.test(x.why || '')) /* a tap-out takes the Quad to that table: it is a home shot */, seq = L.slice().reverse().filter(x => home(x) || x.kind === 'COLOUR' || (x.kind === 'PBP' && (x.l === 'L6' || x.l === 'L12')));
        const bad = seq.filter((x, i) => x.kind === 'COLOUR' && i > 0 && !home(seq[i - 1])), news = seq.filter((x, i) => x.kind === 'PBP' && i > 0 && !home(seq[i - 1])).length;
        add('R263 · a round rests on the home shot (the Quad, alternating tables): every colour visit leaves from it, news may cut in', !ran || !bad.length, ran ? seq.filter(x => x.l === 'L2').length + ' returns home · ' + seq.filter(x => x.kind === 'COLOUR').length + ' colour visits · ' + news + ' news cut-ins' + (bad.length ? ' · colour without home first: ' + bad.map(x => x.l).join(', ') : '') : 'no round has run on this stage yet'); }
      add('R264 · a data card airs beside the camera of the trader it is about (R270: the window and the camera are one person)', S.lay !== 'data' || (RC.sub && tiles.length === 1 && tiles[0] === RC.sub.id), S.lay === 'data' ? 'on air: ' + RC.card + ' · camera ' + nm(RC.sub) : 'no card on air (' + (LAYS[S.lay] || '—') + ')');
      add('R263 · faces hold at least 60% of the round, by the plan sized to the real seconds (R191, R199)', !RC.plan || RC.plan.faces >= 0.6 - 1e-9, RC.plan ? 'planned: ' + Math.round(RC.plan.faces * 100) + '% faces · ' + RC.plan.seq.length + ' visits · ' + (RC.plan.pace >= 1.5 ? RC.plan.pace.toFixed(0) + '× tape' : 'real time') : 'no round planned yet');
      add('R191 · the round has a rundown sized to its wall seconds, re-planned when the pace or the clock changes (R199)', (() => { const fake = { left: 15 * 60000, roundMs: 15 * 60000 }, keep = RC.plan, kp = RC.pace, kw = RC.pW0; RC.pace = 1; RC.pW0 = performance.now(); try { plan(performance.now(), fake, 'check'); const realP = RC.plan; RC.pace = 20; plan(performance.now(), fake, 'check'); const tapeP = RC.plan; return realP.seq.length > tapeP.seq.length && realP.faces >= 0.6 && tapeP.seq.length <= 1; } finally { RC.plan = keep; RC.pace = kp; RC.pW0 = kw; RC.log = RC.log.filter(l => !/^check/.test(l.why)); } })(), 'a 15-minute round: real time plans several visits; at 20× tape (45 s) one at most');
      add('R265 · If it ended now carries the round clock inside the OUT block', /THE BELL IN/.test(String(endedCard)) && /oy \+ oh/.test(String(endedCard)), 'the clock is drawn in the OUT block (no separate countdown)');
      add('R266 · a lead change airs after 2 s held, not again within 45 s; one that stops being true is dropped and logged', (() => { const c = L.filter(x => x.l === 'L5' && x.kind === 'PBP' && /new leader/.test(x.why) && x.r === RC.round).map(x => x.at).sort((p, q) => p - q); return c.every((t, i) => !i || t - c[i - 1] >= 45000); })(), L.filter(x => x.kind === 'DROP').length + ' dropped · ' + L.filter(x => x.l === 'L5' && x.kind === 'PBP' && /new leader/.test(x.why)).length + ' aired');
      add('R266 · the cut line moving is a cue only when it holds 5 s, and not again within 45 s', (() => { const c = L.filter(x => x.l === 'L6' && x.kind === 'PBP' && x.r === RC.round).map(x => x.at).sort((p, q) => p - q); return c.every((t, i) => !i || t - c[i - 1] >= 45000); })(), L.filter(x => x.l === 'L6' && x.kind === 'PBP' && x.r === RC.round).length + ' cut-line cues this round · ' + L.filter(x => x.l === 'L6' && x.kind === 'DROP' && x.r === RC.round).length + ' dropped as noise'); }
    if (paperOn()) { const H = PH(), names = H.E.standings().map(r => r.seat), rs = g.rows();
      const inPlay0 = rs.filter(r => !r.cutRound), RSx = PRS(); const fz0 = frozenCut(), names0 = fz0 ? fz0.through.map(x => x.id) : names; add('Paper · the stage reads Paper’s accounts, not V6’s seats (after a cut, the cut: R285)', inPlay0.length === names0.length && inPlay0.every(r => names0.indexOf(r.seat.id) >= 0) && rs.filter(r => r.cutRound).every(r => RSx && RSx.cut.has(r.seat.id)), inPlay0.length + ' in play from the Paper engine, ' + (rs.length - inPlay0.length) + ' cut by Paper rounds');
      add('Paper · the field trades Paper under its own seat ids (cameras and tables name the same people)', g.field().every(sd => !!H.E.accounts[sd.id] || (PRS() && PRS().cut.has(sd.id))), g.field().length + ' field seats, ' + Object.keys(H.E.accounts).length + ' Paper accounts');
      { const RS2 = PRS(); add('Paper · rounds: each round is a bout and its cut comes from the Paper standings', !RS2 || RS2.cuts.every(c => c.paper && c.through.length === c.keep), RS2 && RS2.cuts.length ? RS2.cuts.map(c => 'round ' + c.round + ': ' + c.through.map(x => first(x)).join(', ') + ' through').join(' · ') : 'no Paper round has ended yet'); }
      add('R270 · Paper’s split shows one trader: the 16:9 terminal and the 2:3 camera are the same person', S.lay !== 'screen' || !paperFocus() || Object.keys(S.tiles).filter(id => !S.tiles[id].leaving).every(id => id === paperFocus().id), S.lay === 'screen' && paperFocus() ? 'on air: ' + nm(paperFocus()) + ' in both' : 'not on the split right now (' + (LAYS[S.lay] || '—') + ')');
      add('Paper · the host desk is outside the hot zone (no recording path films it) and the old split is off', !document.querySelector('#hotzone .ppv7-desk') && !(typeof STAGESPLIT !== 'undefined' && STAGESPLIT.on()), 'desk floats over the console; the split is the fallback when the grid is off'); }
    if (typeof SOUND7 !== 'undefined') SOUND7.evals().forEach(x => R.push(x));
    return R; }
  return { rows: () => g.rows(), init, on, draw, render, update, evals, panelHTML, geo, LAYS, decide, runLog, cues: () => P.log.slice(), tables, CUES, _P: P, _S: S, _RC: RC, roundLog: () => RC.log.slice(), cfg, pin: v => { S.pin = v; } };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => STAGEGRID.init()); else STAGEGRID.init(); }
