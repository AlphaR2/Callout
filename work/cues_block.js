  /* ---------------- the pre-show cue sheet (R259–R262 · Overlay Sequencing §16) ----------------
     The pre-show is a programme in order, run on numbered cues in one queue with two tracks:
       PLAY-BY-PLAY reacts (readiness, the clock, the bell); COLOUR explains and fills, and never interrupts.
     Each cue holds for its minimum before anything of equal or lower priority replaces it; a trigger must hold 2 s
     (settle) before it counts; a new cue never starts within 4 s of the last. The Bell (P0) cuts in at once.
     V7 has no heats: the field is presented as tables of four (decision A, 3 Oct), drawn by snake seeding. */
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
  function screenOf(seat, rm){ if (liveScreen(seat)) return 'live'; const r = rm[seat.id]; if (r && r.sim) return 'reconstructed'; const C = g.C(); return C && C.play === 'floor' ? null : 'reconstructed'; }
  /* who has met before: rooms on the ledger (not this one) that ended with both players in the last snapshot */
  function history(a, b){ let ev = []; try { ev = window.EDLEDGER ? window.EDLEDGER.events() : []; } catch (e) {} const C = g.C(), here = C && (C.id || ('local:' + (C.name || 'contest'))), by = {};
    ev.forEach(e => { if (e.room === here) return; const r = by[e.room] || (by[e.room] = { snap: null, ended: false, name: e.room, at: 0 }); if (e.type === 'room.created') r.name = (e.data && e.data.name) || e.room; else if (e.type === 'desk.snapshot') r.snap = (e.data && e.data.seats) || []; else if (e.type === 'room.ended') { r.ended = true; r.at = e.at; } });
    const met = []; Object.values(by).forEach(r => { if (!r.ended || !r.snap) return; const A = r.snap.find(x => x.id === a.id), Bq = r.snap.find(x => x.id === b.id); if (A && Bq) met.push({ name: r.name, at: r.at, a: +A.net || 0, b: +Bq.net || 0 }); });
    return met.sort((x, y) => y.at - x.at); }
  function pickPair(T){ let best = null; for (let i = 0; i < T.seats.length; i++) for (let j = i + 1; j < T.seats.length; j++) { const a = T.seats[i], b = T.seats[j], key = a.id + '|' + b.id; if (P.pairs[key]) continue; const h = history(a, b); if (h.length && (!best || h.length > best.h.length)) best = { a, b, h, key }; } return best; }
  const nm = s => !s ? '' : (s.human || s.me) ? 'You' : s.name;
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
      case 'Q7': return 'C: ' + nm(c.seat) + '’s trading window (' + c.scr + ') · CAM: ' + nm(c.seat) + ' · C-L3: seed ' + seedOf(c.seat) + ', Table ' + (tableOf(c.seat) || {}).id;
      case 'Q8': { const w = c.h.filter(m => m.a > m.b).length; return 'CAM-A: ' + nm(c.a) + ' · C-MID: ' + c.h.length + ' past meeting' + (c.h.length > 1 ? 's' : '') + ', ' + nm(c.a).split(' ')[0] + ' ' + w + '–' + (c.h.length - w) + ', last: ' + c.h[0].name + ' · CAM-B: ' + nm(c.b); }
      case 'Q9': return 'CD: 15 → GO · S1, S2 · CD · S3, S4: ' + T.map(t => 'Table ' + t.id).join(' then ');
    } return ''; }
  function cueEnd(now){ const L = P.log.find(l => !l.skipped && l.held == null); if (L) L.held = Math.max(0, Math.round((now - L.at) / 100) / 10); }
  function cueStart(q, o, now, trig, why){ const def = CUES[q]; if (P.cur) cueEnd(now);
    P.cur = Object.assign({ q, def, at: now, trig, why, lay: def.lay, min: def.min, hold: def.hold }, o || {}); if (q === 'Q5' && P.cur.v === 'bracket') { P.cur.lay = 'bracket'; P.cur.hold = 10000; }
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
      if (st.q === 'Q7') { const scr = screenOf(st.seat, rm); if (!scr) { cueSkip('Q7', 'Split · ' + nm(st.seat), now, 'skipped: no screen shared (never an empty window)'); continue; } P.q7done[st.seat.id] = 1; cueStart('Q7', { seat: st.seat, scr }, now, 'after the quad, each player of Table ' + B0.t.id + ' with a screen (' + scr + ')', 'what ' + nm(st.seat).split(' ')[0] + ' will trade on: the player and the trading window'); return true; }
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

