/* ================= EarnDuel V5 · the auto-producer (AUTO) — doc: Auto-Producer Pipeline, R70–R79; runs on TIME (R80–R89) =================
   sources → events (stable ids) → detectors → cue rules C1–C30 → guards → traffic → director → output, with companions and one log.
   The engine is a factory: the live one drives Producer V5 (OV, ENGINE.air, PROGRAM, the L5 queue); a dry one replays a virtual
   show against a recorder, so the evals can run a whole show, go-live to champion, with no operator (R70). */
const AUTO = (function(){
  /* ---- §4 · the vocabulary: every line on air and in the log comes from here (R72) ---- */
  const nm = s => !s ? '—' : s.human || s === ME ? 'You' : ovFirst(s);
  const VERB = {
    'round.started': ev => ['THE BELL', 'ROUND ' + ev.round + ' IS LIVE', 'Round ' + ev.round + ' is live'],
    'card.dealt': ev => ['DEALT', 'CARD DEALT', (ev.call.instrument || SP.SYMBOL) + ' · ' + ev.call.side],
    'card.flipped': ev => ['THE FLIP', 'CARD TORN', ev.tally.back + ' BACK · ' + ev.tally.pass + ' SLIP'],
    'big.fill': ev => ['BANKS THE TAKE', 'BIG FILL', nm(ev.seat) + ' banks the take'],
    'position.stopped': ev => ['STOPPED OUT', 'STOPPED OUT', nm(ev.seat) + '’s stop is hit'],
    'combo': ev => ['ON A RUN', '3× COMBO', nm(ev.seat) + (ev.seat && ev.seat.human ? ' are' : ' is') + ' on a run'],
    'lead.changed': ev => ['TAKEOVER', 'NEW LEADER', nm(ev.seat) + ' take' + (ev.seat && ev.seat.human ? '' : 's') + ' #1'],
    'player.out': ev => ['TAPPED OUT', 'TAPPED OUT', nm(ev.seat) + (ev.seat && ev.seat.human ? ' are' : ' is') + ' tapped out'],
    'round.ended': ev => ['TIME', 'TIME', 'Round ' + ev.round + ' is over'],
    'copy.wave': ev => ['COPY WAVE', 'COPY WAVE', ev.n + ' viewers copied ' + nm(ev.seat) + '’s ' + (ev.call.side || '').toLowerCase()],
    'session.ended': ev => ['BELT HOLDER', 'CHAMPION', nm(ev.seat) + ' · belt holder'],
    'drawdown.danger': ev => ['ON THE ROPES', 'DRAWDOWN', nm(ev.seat) + ' is ' + (15 - ev.dd).toFixed(1) + ' points from the cap'],
    'comeback': ev => ['COMEBACK', 'COMEBACK', nm(ev.seat) + ' climbs from #' + ev.from + ' to #' + ev.to]
  };
  const line = ev => (VERB[ev.kind] ? VERB[ev.kind](ev)[2] : ev.kind);
  /* ---- §3 · the catalogue: every event kind has a rule, or is context for detectors, pacing and the log ---- */
  const CATALOGUE = { 'show.golive': 'C1', 'show.preshow': 'C1', 'preshow.walkout': 'C1', 'preshow.bracket': 'C1', 'round.ready': 'C2', 'round.start_3s': 'C3', 'round.started': 'C4', 'round.late': 'ctx', 'card.dealt': 'C5', 'window.opened': 'ctx', 'window.warning': 'C6', 'seat.locked': 'ctx', 'card.flipped': 'C7', 'card.void': 'ctx', 'crowd.split': 'ctx', 'trade.filled': 'C8', 'position.took': 'ctx', 'big.fill': 'C9', 'position.stopped': 'C10', 'position.expired': 'ctx', 'seat.liquidated': 'C14', 'combo': 'C11', 'rank.changed': 'ctx', 'lead.changed': 'C12', 'drawdown.warning': 'ctx', 'drawdown.danger': 'C13', 'player.out': 'C14', 'photo.finish': 'C15', 'copy.wave': 'C16', 'copy.capacity': 'ctx', 'round.last_minute': 'C17', 'round.ended': 'C18', 'break.started': 'C19', 'break.ending': 'C20', 'session.ended': 'C21', 'show.held': 'C22', 'show.resumed': 'C22', 'caller.reading': 'C23', 'screen.shared': 'C24', 'screen.stopped': 'ctx', 'regime.changed': 'C25', 'seat.intent': 'ctx', 'quiet': 'C26', 'comeback': 'C27', 'venue.featured': 'C28', 'venue.fault': 'C29', 'venue.intro': 'C30', 'clock.band': 'ctx' };
  const RULE_ON = {}; Object.entries(CATALOGUE).forEach(([k, r]) => { if (r !== 'ctx') (RULE_ON[r] = RULE_ON[r] || []).push(k); });
  const REVEAL_ONLY = ['C5', 'C6', 'C7', 'C16', 'C23'], FLOOR_ONLY = ['C24'], CANVAS_ONLY = ['C28', 'C29', 'C30'], FIELD2 = ['C12', 'C20'], FIELD4 = ['C15', 'C27'], TIMED = ['C1', 'C2', 'C3', 'C18', 'C19', 'C20', 'C21'];
  const HOLD = { alert: 4000, l3: 6000, versus: 5000, results: 8000 };
  const INTENSITY_ADD = { 'player.out': 40, 'lead.changed': 35, 'position.stopped': 20, 'big.fill': 20, 'combo': 15, 'drawdown.danger': 15, 'photo.finish': 30, 'card.flipped': 10, 'copy.wave': 10, 'comeback': 15 };
  const PRESCRIBE = /\b(buy now|sell now|go long|go short|copy now|guaranteed|can'?t lose|sure thing|you should)\b/i;
  const moScale = () => { try { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ed-motion-scale')) || 1; } catch (e) { return 1; } };

  /* ================= the engine ================= */
  function make(opt){ opt = opt || {};
    const dry = !!opt.dry, E = { dry, mode: opt.mode || 'auto', killed: false, log: [], seen: {}, cool: {}, moments: [], air: [], freeze: {}, pin: null, armed: [], held: false,
      st: { l3: null, mo: null, al: null, lb: null, q5: [], q4: [], p3: null, prog: { seat: null, kind: 'stage', at: -1e9 }, camBack: null, lastCut: -1e9, lastL3u: -1e9, lastL4u: -1e9, lastGfx: -1e9, gap5: 0 },
      ix: { v: 0, state: 'relax', since: 0, floor: 0, at: 0, peakAt: -1e9 }, det: { lead: null, cand: null, n: 0, ranks: {}, rr: {}, lastMarket: null, quietN: 0, rot: {}, regime: null, lastRank: -1e9, outc: {}, shared: null, caller: null }, F: null, w: 0, primed: !!opt.primeOff, ticks: 0 };
    const io = opt.io;                               // the output adapter (live or recorder)
    const W = () => E.w;
    const logd = (ev, rule, outcome, note, layer) => { E.log.push({ w: E.w, tape: E.F ? E.F.t : 0, id: ev ? ev.id : '', ev: ev ? ev.kind : '', rule: rule || '', outcome, note: note || '', layer: layer || 0 }); if (E.log.length > 600) E.log.splice(0, E.log.length - 600); };
    const prof = () => opt.profile ? opt.profile() : { play: 'reveal', field: 8, spons: 'off', style: 'standard', pace: 1 };
    const scale = () => (opt.scale ? opt.scale() : 1);
    const hold = ms => ms * scale();

    /* ---------- emit an event: stable id, fires once (R71) ---------- */
    function emit(ev){ if (E.seen[ev.id]) return; E.seen[ev.id] = 1; if (!E.primed) return;
      const add = INTENSITY_ADD[ev.kind]; if (add) { E.ix.v = Math.min(100, E.ix.v + add); E.ix.at = W(); }
      const rid = CATALOGUE[ev.kind];
      if (!rid) { logd(ev, '', 'unhandled'); return; }
      if (rid === 'ctx') return;
      if (E.freeze[rid]) { logd(ev, rid, 'frozen', 'frozen by the producer'); return; }
      const p = prof();
      if (p.play !== 'reveal' && REVEAL_ONLY.includes(rid)) { logd(ev, rid, 'profile', (p.play === 'canvas' ? 'Venues' : 'Open Floor') + ': no card or copy cues (R62)'); return; }
      if (p.play !== 'floor' && FLOOR_ONLY.includes(rid)) { logd(ev, rid, 'profile', p.play === 'canvas' ? 'Venues: the canvas is the screen' : 'Reveal: no shared screens'); return; }
      if (p.play !== 'canvas' && CANVAS_ONLY.includes(rid)) { logd(ev, rid, 'profile', 'no venue canvas in this format'); return; }
      if (p.field < 2 && FIELD2.includes(rid)) { logd(ev, rid, 'profile', 'solo: no ' + rid); return; }
      if (p.field < 4 && FIELD4.includes(rid)) { logd(ev, rid, 'profile', 'field under 4'); return; }
      const cues = RULES[rid](ev, p); if (!cues || !cues.length) return;
      cues.forEach(c => { c.rule = c.rule || rid; c.ev = ev; route(c); });
      companion(ev); }

    /* ---------- §12 · guards run before air (R73) ---------- */
    function guard(c){ const ev = c.ev, txt = [c.text, c.head, c.val].filter(Boolean).join(' ');
      if (PRESCRIBE.test(txt)) return 'blocked:prescribe';
      if (c.call && c.rule !== 'C5' && c.rule !== 'C6' && opt.sealOpen && opt.sealOpen(c.call, E.F)) return 'blocked:seal';
      if (c.cool) { const until = E.cool[c.cool[0]]; if (until && W() < until) return 'cooldown'; }
      return null; }
    /* ---------- routing: modes (R78), then traffic (R74) ---------- */
    function route(c){ const g = guard(c); if (g) { logd(c.ev, c.rule, g, c.label || '', c.layer); return; }
      if (c.cool) E.cool[c.cool[0]] = W() + c.cool[1];
      if (E.mode === 'manual') { logd(c.ev, c.rule, 'suggested', c.label || '', c.layer); if (c.layer === 5 && io.suggestAlert) io.suggestAlert(c); return; }
      if (E.killed) { logd(c.ev, c.rule, 'killed', 'graphics are held', c.layer); return; }
      if (E.mode === 'assist' && c.layer >= 3 && !c.persist) { E.armed.push({ c, at: W() }); logd(c.ev, c.rule, 'armed', (c.label || '') + ' · takes in 3 s', c.layer); return; }
      take(c); }
    const RANK = { C3: 0, C21: 0, C2: 1, C18: 1, C19: 3, C1: 4 };
    function take(c){ c.t0 = W(); if (c.rank == null) c.rank = RANK[c.rule] != null ? RANK[c.rule] + (c.kind === 'bracket' ? 1 : 0) : 5; const F0 = E.F;
      if (c.timed && F0 && c.seg == null) { c.seg = F0.segIx; if ((F0.kind === 'preshow' || F0.kind === 'break') && c.rule !== 'C3') c.deadline = W() + F0.left / Math.max(1, F0.pace) - 4200; }
      if (c.persist) { Object.entries(c.persist).forEach(([k, on]) => io.air(k, on)); logd(c.ev, c.rule, 'aired', c.label || 'persistent layers', c.layer); if (c.cam) cam(c); return; }
      if (c.layer === 5) { E.st.q5.push(c); E.st.q5.sort((a, b) => a.pri - b.pri || a.t0 - b.t0); logd(c.ev, c.rule, 'queued', c.label || '', 5); if (io.queueAlert) io.queueAlert(c); return; }
      if (c.layer === 4) { if (!c.timed && W() - E.st.lastL4u < 90000) { logd(c.ev, c.rule, 'blocked:budget', 'one unscheduled L4 per 90 s', 4); return; }
        if (!c.timed && ['amber', 'red'].includes(E.F && E.F.tone)) { logd(c.ev, c.rule, 'blocked:band', 'no new L4 in the last 10 s', 4); return; }
        E.st.q4.push(c); E.st.q4.sort((a, b) => a.pri - b.pri || a.rank - b.rank || a.t0 - b.t0); logd(c.ev, c.rule, 'queued', c.label || '', 4); return; }
      if (c.layer === 3) { if (!c.timed && !c.follow && W() - E.st.lastL3u < 20000) { logd(c.ev, c.rule, 'blocked:budget', 'one unscheduled L3 per 20 s', 3); return; }
        if (!c.timed && ['amber', 'red'].includes(E.F && E.F.tone)) { logd(c.ev, c.rule, 'blocked:band', 'no new L3 in the last 10 s', 3); return; }
        if (E.st.mo) { E.st.p3 = c; logd(c.ev, c.rule, 'queued', 'behind the L4 moment', 3); return; }
        airL3(c); return; }
      if (c.cam) cam(c); }
    function mark(layer, on, c){ E.air.push({ w: W(), tape: E.F ? E.F.t : 0, layer, on, kind: c ? c.kind : '', rule: c ? c.rule : '', seat: c && c.seat ? c.seat.id : null, ev: c && c.ev ? c.ev.id : '' }); if (on) E.st.lastGfx = W(); }
    function airL3(c){ const s = E.st; if (!fits(c, 3)) return; if (c.kind === 'lb') { if (s.lb) mark(3, false, s.lb); s.lb = c; c.until = W() + hold(c.hold); io.lb(true); mark(3, true, c); logd(c.ev, c.rule, 'aired', c.label, 3); if (c.cam) cam(c); return; }
      if (s.l3) mark(3, false, s.l3); s.l3 = c; c.until = W() + (c.hold === Infinity ? 1e12 : c.fixed ? c.hold : hold(c.hold)); if (!c.timed && !c.follow) s.lastL3u = W();
      io.l3(c.kind, c.seat || null, true); mark(3, true, c); logd(c.ev, c.rule, 'aired', c.label, 3); if (c.cam) cam(c); }
    function fits(c, layer){ const w = W(); if (c.seg != null && E.F && E.F.segIx !== c.seg && !['C18', 'C21'].includes(c.rule)) { logd(c.ev, c.rule, 'stale', 'the bell rang first', layer); return false; }
      if (c.deadline != null) { const room = c.deadline - w, h = c.hold === Infinity ? 1e12 : c.fixed ? c.hold : hold(c.hold); if (room < 2500) { logd(c.ev, c.rule, 'squeezed', 'no room before the bell at this pace', layer); return false; } if (h > room) { c.hold = room; c.fixed = true; } } return true; }
    function airL4(c){ const s = E.st; if (!fits(c, 4)) return; if (s.l3) { io.l3(null, null, false); mark(3, false, s.l3); s.l3 = null; } if (s.lb) { io.lb(false); mark(3, false, s.lb); s.lb = null; }
      if (s.mo) mark(4, false, s.mo); s.mo = c; c.until = W() + (c.hold === Infinity ? 1e12 : c.fixed ? c.hold : hold(c.hold)); if (!c.timed) s.lastL4u = W();
      io.mo(c.kind, true); mark(4, true, c); logd(c.ev, c.rule, 'aired', c.label, 4); if (c.cam) cam(c); }
    function airL5(c){ const s = E.st; s.al = c; c.until = W() + hold(c.hold); io.alert(c, true); mark(5, true, c); logd(c.ev, c.rule, 'aired', c.label, 5); if (c.cam) cam(c); }

    /* ---------- §7 · the traffic controller, every tick (R74) ---------- */
    function traffic(){ const s = E.st, w = W(), paused = E.held || E.killed;
      if (s.al && w >= s.al.until) { const done = s.al; io.alert(done, false); mark(5, false, done); s.al = null; s.gap5 = w + 600; if (done.then) done.then.forEach(x => { x.ev = done.ev; x.rule = x.rule || done.rule; x.follow = true; take(x); }); }
      if (s.mo && (w >= s.mo.until || (s.mo.untilSeg != null && E.F && E.F.segIx !== s.mo.untilSeg))) { io.mo(s.mo.kind, false); mark(4, false, s.mo); s.mo = null; }
      if (s.l3 && w >= s.l3.until) { io.l3(null, null, false); mark(3, false, s.l3); s.l3 = null; }
      if (s.lb && w >= s.lb.until) { io.lb(false); mark(3, false, s.lb); s.lb = null; }
      /* stale: queued alerts older than 20 s, queued moments past their ttl */
      s.q5 = s.q5.filter(c => { if (w - c.t0 > 20000 && c.pri > 0) { logd(c.ev, c.rule, 'stale', 'queued 20 s', 5); if (io.dropAlert) io.dropAlert(c); return false; } return true; });
      s.q4 = s.q4.filter(c => { if (w - c.t0 > (c.ttl || 20000)) { logd(c.ev, c.rule, 'stale', 'moment queued too long', 4); return false; } return true; });
      if (paused) return;
      /* L4: a P0 interrupts; otherwise one after another */
      if (s.q4.length) { const i0 = s.q4.findIndex(c => c.pri === 0); if (!s.mo || (i0 >= 0 && s.mo.pri !== 0)) { const c = s.q4.splice(i0 >= 0 && s.mo ? i0 : 0, 1)[0]; airL4(c); } }
      if (!s.mo && s.p3) { const c = s.p3; s.p3 = null; if (w - c.t0 < 10000) airL3(c); else logd(c.ev, c.rule, 'stale', 'the moment ran long', 3); }
      /* L5: one at a time, P0 first, 600 ms apart; an L4 moment or the amber/red band holds everything but P0 */
      if (!s.al && w >= s.gap5 && s.q5.length) { const c = s.q5[0], band = E.F && ['amber', 'red'].includes(E.F.tone);
        if (c.pri === 0 || (!s.mo && !band)) { s.q5.shift(); if (c.pri === 0 && s.mo && s.mo.pri !== 0) { io.mo(s.mo.kind, false); mark(4, false, s.mo); logd(c.ev, c.rule, 'interrupt', 'P0 cuts the moment', 4); s.mo = null; } airL5(c); } }
      /* assist: armed cues take after 3 s unless skipped */
      if (E.mode === 'assist') E.armed = E.armed.filter(a => { if (w - a.at >= 3000) { take(a.c); return false; } return true; }); }

    /* ---------- §8 · the director: camera and program (R75) ---------- */
    function aliveRows(){ return (E.rows || []).filter(r => !r.out); }
    function resolveSeat(x){ const rs = aliveRows(); if (x === 'leader') return rs[0] ? rs[0].seat : null; if (x === 'stage') return null; return x; }
    function cut(seat, kind, why, force){ const s = E.st, w = W(), p = prof();
      if (E.pin !== null && !force) return false;
      if (p.play === 'floor' && typeof FLOORSCREEN !== 'undefined' && !E.sim) seat = FLOORSCREEN.route(seat); /* R160 · Open Floor cuts only to a live screen */
      else if (p.play !== 'canvas' && typeof SEATCAM !== 'undefined' && !E.sim && seat && !SEATCAM.camOf(seat) && typeof camStream !== 'undefined' && camStream) seat = null; /* R186 · the director prefers a live picture: a seat with no camera is named in a lower third while the live camera stays on air */
      if (s.prog.seat === seat) return true;
      if (w - s.lastCut < 4000) return false;
      if (seat && seat.outAt != null && E.F && seat.outAt <= E.F.t && why !== 'C14') { const r = aliveRows()[0]; seat = r ? r.seat : null; }
      const k = seat ? (p.play === 'floor' ? 'screen' : p.play === 'canvas' ? 'canvas' : (kind || 'camera')) : 'stage';
      s.prog = { seat, kind: k, at: w }; s.lastCut = w; io.cut(seat, k); E.air.push({ w, tape: E.F ? E.F.t : 0, layer: 0, on: true, kind: k, rule: why || '', seat: seat ? seat.id : null, out: !!(seat && seat.outAt != null && E.F && seat.outAt <= E.F.t) });
      logd(null, why || 'dir', 'cut', seat ? 'PGM · ' + nm(seat) + (k === 'screen' ? ' · screen, 60 s late' : '') : 'PGM · the stage', 0); return true; }
    function cam(c){ let seat = c.cam === 'stage' ? null : resolveSeat(c.cam); const pri = c.pri == null ? 3 : c.pri, w = W(), dwell = w - E.st.lastCut;
      if (E.win && pri > 0 && c.rule !== 'C7') return;                      // sealed window: stay on the featured seat
      if (dwell < 6000 && pri > 1 && c.rule !== 'C19' && c.rule !== 'C18') { E.st.pendCut = { seat, rule: c.rule, at: w }; return; }
      if (cut(seat, null, c.rule) && c.camHold) E.st.camBack = { at: w + c.camHold, rule: c.rule }; else if (!E.st.prog || E.st.prog.seat !== seat) E.st.pendCut = { seat, rule: c.rule, at: w }; }
    function director(){ const s = E.st, w = W(), F = E.F; if (!F || !F.started || E.killed) return;
      if (s.camBack && w >= s.camBack.at) { const r = aliveRows()[0]; if (cut(r ? r.seat : null, null, 'back')) s.camBack = null; }
      if (s.pendCut && w - s.pendCut.at < 3000 && w - s.lastCut >= 6000) { if (cut(s.pendCut.seat, null, s.pendCut.rule)) s.pendCut = null; } else if (s.pendCut && w - s.pendCut.at >= 3000) s.pendCut = null;
      if (F.kind !== 'round') { if (s.prog.seat && !s.mo && w - s.lastCut >= 6000 && !(s.al)) cut(null, 'stage', 'phase'); return; }
      if (s.prog.seat && s.prog.seat.outAt != null && s.prog.seat.outAt <= F.t && !s.camBack && w - s.lastCut >= 4000) { const r = aliveRows()[0]; cut(r ? r.seat : null, null, 'out'); return; }
      if (E.win) { const fs = E.win.feat; if (fs && s.prog.seat !== fs && w - s.lastCut >= 4000) cut(fs, null, 'window'); return; }
      const maxDwell = E.ix.state === 'peak' ? 12000 : E.ix.state === 'build' ? 20000 : 40000;
      if (w - s.lastCut >= maxDwell || (!s.prog.seat && w - s.lastCut >= 6000)) { const rs = aliveRows().slice(0, prof().field > 4 ? 4 : 8); if (!rs.length) return;
        const pick = rs.filter(r => r.seat !== s.prog.seat).sort((a, b) => (E.det.rot[a.seat.id] || -1e9) - (E.det.rot[b.seat.id] || -1e9))[0] || rs[0];
        if (cut(pick.seat, null, 'rotation')) E.det.rot[pick.seat.id] = w; } }

    /* ---------- §10 of the Time Pipeline · intensity: relax · build · peak · fade (R88) ---------- */
    function pacing(){ const x = E.ix, w = W(), F = E.F; x.v = x.v * Math.pow(0.5, Math.max(0, w - (x.last || w)) / 20000); x.last = w;
      x.floor = !F || F.kind !== 'round' ? 0 : ['amber', 'red'].includes(F.tone) ? 100 : F.tone === 'last' ? 70 : F.tone === 'late' ? 30 : 0;
      const v = Math.max(x.v, x.floor), was = x.state; let st = was;
      if (v >= 70) { st = 'peak'; x.peakAt = w; } else if (was === 'peak') st = w - x.peakAt > 4000 ? 'fade' : 'peak'; else if (was === 'fade') st = v < 20 ? 'relax' : v >= 30 ? 'build' : 'fade'; else if (v >= 30) st = 'build'; else if (was === 'build' && v < 20) st = 'relax';
      if (st !== was) { x.state = st; x.since = w; logd(null, 'pace', 'state', was + ' → ' + st + ' · intensity ' + Math.round(v), 0); } x.value = v; }

    /* ---------- §13 · companions: every story leaves an asset (R77) ---------- */
    const ARCH = { 'big.fill': ['The Number', 0.7], 'position.stopped': ['Wipeout', 0.8], 'player.out': ['Wipeout', 0.8], 'lead.changed': ['Takeover', 0.9], 'card.flipped': ['The Card', 0.5], 'copy.wave': ['The Crowd', 0.6], 'session.ended': ['Belt', 1.0], 'round.ready': ['Versus', 0.6] };
    function companion(ev){ const a = ARCH[ev.kind]; if (!a) return; if (ev.kind === 'card.flipped' && !(ev.tally && ev.tally.back / Math.max(1, ev.tally.back + ev.tally.pass) >= 0.5)) return; if (ev.kind === 'round.ready' && !ev.final) return;
      const score = Math.min(1, a[1] + (ev.kind === 'big.fill' ? Math.min(0.2, (ev.pnl || 0) / 10000) : 0)), number = ev.pnl != null ? ovMoney(ev.pnl) : ev.kind === 'player.out' ? 'TAPPED OUT' : ev.kind === 'lead.changed' ? '#1' : ev.kind === 'copy.wave' ? String(ev.n) : ev.kind === 'session.ended' ? 'BELT HOLDER' : ev.kind === 'card.flipped' ? (ev.call.side + ' ' + (ev.call.instrument || '')) : 'THE FINAL';
      const m = { id: 'm|' + ev.id, event: ev.kind, eventId: ev.id, seat: ev.seat && ev.seat.id ? ev.seat.id : null, call: ev.call ? ev.call.id : null, data: { pnl: ev.pnl, n: ev.n, net: ev.net, prev: ev.prev, round: ev.round, tally: ev.tally, from: ev.from, to: ev.to, dd: ev.dd }, at: W(), tape: E.F ? E.F.t : 0, score: +score.toFixed(2), archetype: a[0], headline: VERB[ev.kind] ? line(ev) : ev.kind === 'round.ready' ? 'The final' : ev.kind, number, formats: score >= 0.8 ? ['16:9', '9:16', '1:1', '4:5', 'watch'] : score >= 0.6 ? ['16:9', '9:16'] : ['9:16', '1:1'], clip: [-8, 6] };
      E.moments.push(m); logd(ev, 'T0', 'moment', m.archetype + ' · ' + m.headline + ' · ' + m.score, 0); if (io.moment) io.moment(m); }

    /* ---------- §6 · the rulebook of cues ---------- */
    const L3 = (kind, seat, extra) => Object.assign({ layer: 3, kind, seat, hold: HOLD.l3, pri: 3, label: 'L3 · ' + kind + (seat ? ' · ' + nm(seat) : '') }, extra || {});
    const L4 = (kind, h, extra) => Object.assign({ layer: 4, kind, hold: h, pri: 2, timed: true, ttl: 30000, label: 'L4 · ' + kind }, extra || {});
    const L5 = (kind, head, val, tone, pri, h, extra) => Object.assign({ layer: 5, kind, head, val, tone, pri, hold: h || HOLD.alert, label: 'L5 · ' + head }, extra || {});
    const vsKind = n => n >= 4 ? 'lineup' : n === 3 ? 'threeway' : n === 2 ? 'versus' : 'battle';
    const RULES = {
      C1: (ev, p) => ev.kind === 'show.golive' ? [{ layer: 1, persist: Object.assign({ bug: true, sb: true }, p.spons !== 'off' ? { pt: true } : {}), cam: 'stage', pri: 0, label: 'L1 bug · L2 scorebug' + (p.spons !== 'off' ? ' · partners strip' : '') }]
        : ev.kind === 'preshow.walkout' ? [L4(vsKind(p.field), 8000, { label: 'L4 · walk-out · ' + vsKind(p.field) })]
        : ev.kind === 'preshow.bracket' ? (p.field >= 4 ? [L4('bracket', 8000, { label: 'L4 · bracket reveal' })] : []) : [],
      C2: (ev, p) => [L4('round', HOLD.versus, { label: 'L4 · round title · ' + (ev.name || 'round ' + ev.round) })].concat(p.field >= 2 ? [L4(vsKind(ev.alive || p.field), HOLD.versus, { label: 'L4 · ' + vsKind(ev.alive || p.field) })] : []),
      C3: ev => [L4('countdown', ev.wallLeft + 2500, { pri: 0, fixed: true, label: 'L4 · countdown 3·2·1·TRADE (on the clock)' })],
      C4: () => [{ layer: 2, persist: { sb: true, tk: true, bug: true }, cam: 'leader', pri: 1, label: 'L1 LIVE · L2 scorebug + tape' }],
      C5: ev => { if (E.det.lastMarket === (ev.call.instrument || SP.SYMBOL)) return []; E.det.lastMarket = ev.call.instrument || SP.SYMBOL; return [L3('market', null, { call: ev.call, cool: ['C5', 90000], text: VERB['card.dealt'](ev)[2], label: 'L3 · market · ' + VERB['card.dealt'](ev)[2] })]; },
      C6: ev => { logd(ev, 'C6', 'noted', 'the card’s ring goes amber · no graphic (the seal)', 2); return []; },
      C7: ev => [L5('torn', (ev.call.instrument || SP.SYMBOL) + ' · ' + ev.call.side, VERB['card.flipped'](ev)[2], 'sg', 4, HOLD.alert, { cam: ev.biggest || 'leader', text: VERB['card.flipped'](ev)[2] })],
      C8: ev => ev.seat === E.st.prog.seat ? [L3('trade', ev.seat, { call: ev.call, cool: ['C8|' + ev.seat.id, 45000], label: 'L3 · trade alert · ' + nm(ev.seat) })] : [],
      C9: ev => [L5('fill', line(ev), ovMoney(ev.pnl), 'up', 3, HOLD.alert, { seat: ev.seat, call: ev.call, cam: ev.seat, cool: ['C9|' + ev.seat.id, 60000] })],
      C10: ev => [L5('stop', line(ev), ovMoney(ev.pnl), 'dn', 2, HOLD.alert, { seat: ev.seat, call: ev.call, cam: ev.seat, cool: ['C10|' + ev.seat.id, 60000] })],
      C11: ev => [L5('combo', line(ev), ovMoney(ev.pnl), 'up', 4, 3000, { seat: ev.seat, cam: ev.seat })],
      C12: ev => [L5('lead', line(ev), ovMoney(ev.net), ovTone(ev.net), 1, HOLD.alert, { seat: ev.seat, cam: ev.seat, cool: ['C12', 120000], then: [L3('trader', ev.seat, { label: 'L3 · trader · ' + nm(ev.seat) + ' (after the alert)', delay: true })] })],
      C13: ev => [L3('dd', ev.seat, { cam: ev.seat, text: line(ev), label: 'L3 · drawdown vs the 15% cap · ' + nm(ev.seat) })],
      C14: ev => [L5('out', line(ev), ovMoney(ev.net), 'dn', 0, 5000, { seat: ev.seat, cam: ev.seat, camHold: 5000 })],
      C15: ev => [L3('racebar', null, { hold: Math.max(3000, ev.wallLeft), timed: true, cam: ev.above, label: 'L3 · race bar · ' + nm(ev.above) + ' vs ' + nm(ev.below) + ' at the cut' })],
      C16: ev => [L3('copy', ev.seat, { call: ev.call, cam: ev.seat, cool: ['C16|' + ev.seat.id, 180000], text: line(ev) + ' · same price · capped at 1.5%', label: 'L3 · copy CTA · ' + nm(ev.seat) })],
      C17: () => [L3('upnext', null, { timed: true, label: 'L3 · up next' })],
      C18: (ev, p) => [L5('time', line(ev), '00:00', 'volt', 0, HOLD.alert, { cam: ev.winner || 'leader', text: line(ev) })].concat(p.field >= 2 ? [L4('results', HOLD.results, { ttl: 40000 })] : []).concat(p.field >= 4 && !ev.final ? [L4('bracket', HOLD.results, { ttl: 50000, label: 'L4 · bracket advance' })] : []),
      C19: (ev, p) => [L4('tor', HOLD.results, { cam: 'stage', label: 'L4 · trade of the round' }), L4('clip', HOLD.results, { cam: 'stage', rank: 6, label: 'L4 · replay · the round’s best moment (the clip desk)' }), L3('lb', null, { timed: true, hold: 8000, label: 'L3 · leaderboard sidebar' })].concat(p.spons !== 'off' ? [{ layer: 2, persist: { pt: true }, label: 'L2 · partners strip' }] : []),
      C20: () => [L3('poll', null, { timed: true, hold: 30000, label: 'L3 · poll (from the crowd’s rides)' })],
      C21: ev => [L4('champion', 10000, { pri: 0, cam: ev.seat, ttl: 60000, label: 'L4 · champion · belt holder' }), L4('podium', HOLD.results, { ttl: 60000 }), L4('recap', HOLD.results, { ttl: 60000 }), L4('champion', Infinity, { ttl: 90000, label: 'L4 · champion (stays)' })],
      C22: ev => { E.held = ev.kind === 'show.held'; logd(ev, 'C22', 'aired', E.held ? 'bug HELD · every queue paused' : 'resumed · queues run', 1); return []; },
      C23: ev => [L3('caller', null, { call: ev.call, cool: ['C23', 120000], label: 'L3 · caller · ' + (ev.call.agent || '') })],
      C24: ev => [L3('floor', ev.seat, { cam: ev.seat, label: 'L3 · on the floor · ' + nm(ev.seat) + ' · 60 s late' })],
      C25: ev => [L3('market', null, { cool: ['C25', 300000], label: 'L3 · market · regime ' + ev.regime })],
      C26: ev => quiet(ev),
      C27: ev => [L3('trader', ev.seat, { cool: ['C27|' + ev.seat.id, 300000], text: line(ev), label: 'L3 · comeback · ' + line(ev) })],
      C28: ev => [L3('venue', ev.seat, { cam: ev.seat, cool: ['C28|' + ev.seat.id, 120000], label: 'L3 · on the ' + (ev.venue || 'venue') + ' canvas · ' + nm(ev.seat) + ' · a verified fill · 60 s late' })],
      C30: ev => [L5('venue', 'TONIGHT ON THE STAGE · ' + (ev.venue || 'THE VENUE').toUpperCase(), (ev.kindLabel || 'VENUES').toUpperCase(), 'signal', 2, HOLD.alert, { cam: 'stage', cool: ['C30', 600000], text: 'bring your own venue: tonight the canvas is ' + (ev.venue || 'the venue') + '\u2019s app', label: 'L5 · venue intro at the pre-show · once per show (R122)' })],
      C29: ev => [L5('venue', (ev.venue || 'VENUE').toUpperCase() + ' CANVAS · RECONNECTING', 'FALLBACK', 'volt', 1, HOLD.alert, { cam: 'stage', cool: ['C29', 60000], text: 'the stage shows EarnDuel\u2019s view until the widget answers', label: 'L5 · venue fault · cut to the stage (R114)' })]
    };
    /* §10 of the Auto-Producer · the quiet rotation: the most relevant item that has not aired for the longest */
    function quiet(ev){ if (E.ix.state === 'peak' || E.ix.state === 'fade') { logd(ev, 'C26', 'profile', 'the pace is ' + E.ix.state + ' · no rotation'); return []; }
      const rs = aliveRows(), F = E.F, frac = F && F.total ? F.elapsed / F.total : 0, p = prof(), w = W(), rot = E.det.rot, items = [];
      if (rs[1] && Math.abs((rs[0].ed || 0) - (rs[1].ed || 0)) < 10) items.push(['racebar', 3, L3('racebar', null, { label: 'L3 · race bar · top two' })]);
      if (w - E.det.lastRank < 180000) items.push(['lb', 2, L3('lb', null, { hold: 8000, label: 'L3 · leaderboard sidebar' })]);
      if (E.st.prog.seat) items.push(['stat', 1, L3('stat', E.st.prog.seat, { label: 'L3 · stat · ' + nm(E.st.prog.seat) })]);
      if (!E.det.mktRound || E.det.mktRound !== (F && F.round)) items.push(['market', 1, L3('market', null, { label: 'L3 · market' })]);
      if (p.field >= 2 && frac > .3 && frac < .7) items.push(['h2h', 2, L4('h2h', 7000, { timed: false, label: 'L4 · head-to-head' })]);
      if (frac > .5) items.push(['race', 2, L4('race', 7000, { timed: false, label: 'L4 · P&L race' })]);
      if (p.field >= 2 && frac > .3 && frac < .8 && E.det.pollRound !== (F && F.round)) items.push(['poll', 2, L3('poll', null, { hold: 8000, label: 'L3 · poll' })]);
      if (!items.length) return [];
      items.sort((a, b) => b[1] - a[1] || (rot['q|' + a[0]] || 0) - (rot['q|' + b[0]] || 0)); const pick = items.find(x => w - (rot['q|' + x[0]] || -1e9) > 180000) || items[items.length - 1];
      rot['q|' + pick[0]] = w; if (pick[0] === 'market') E.det.mktRound = F && F.round; if (pick[0] === 'poll') E.det.pollRound = F && F.round; pick[2].quiet = true; return [pick[2]]; }

    /* ---------- the clock events, from TIME (the Time Pipeline §12) ---------- */
    function onClock(ce){ const F = E.F || ce, base = { at: W(), round: ce.round };
      const put = (kind, id, x) => emit(Object.assign({ kind, id }, base, x || {}));
      if (ce.kind === 'clock.started') put('show.golive', 'golive|' + ce.id);
      else if (ce.kind === 'clock.segment') { const d = ce.data;
        if (d.kind === 'preshow') put('show.preshow', 'preshow|' + ce.id);
        else if (d.kind === 'round') { E.det.rr[d.round] = rankMap(); put('round.started', 'bell|' + ce.id, { round: d.round }); }
        else if (d.kind === 'break') put('break.started', 'break|' + ce.id);
        else if (d.kind === 'result') { const cs = opt.cs ? opt.cs() : null, ch = cs && cs.champion; put('session.ended', 'champ|' + ce.id, { seat: ch || (aliveRows()[0] || {}).seat || null }); } }
      else if (ce.kind === 'clock.bell') { const cs = opt.cs ? opt.cs() : null, cut0 = cs && cs.cuts.find(c => c.round === ce.data.round), last = E.F && E.F.rounds === ce.data.round;
        put('round.ended', 'cut|' + ce.id, { round: ce.data.round, winner: cut0 && cut0.through[0] || 'leader', final: last }); }
      else if (ce.kind === 'clock.ended') { if (!E.seen['champ-any']) {} }
      else if (ce.kind === 'clock.mark') { const m = ce.data.mark, F2 = E.F, wl = F2 ? F2.left / Math.max(1, F2.pace) : 4000, next = F2 && F2.next;
        if (m === 'walkout') put('preshow.walkout', 'walkout|' + ce.id);
        else if (m === 'bracket') put('preshow.bracket', 'bracketrev|' + ce.id);
        else if (m === 'ready') put('round.ready', 'ready|' + ce.id, { round: next && next.round, name: next && next.name, alive: aliveRows().length, final: next && next.round === (F2 && F2.rounds) });
        else if (m === 'count') put('round.start_3s', 'count|' + ce.id, { wallLeft: wl });
        else if (m === 'last') put('round.last_minute', 'lastmin|' + ce.id);
        else if (m === 'late') put('round.late', 'late|' + ce.id);
        else if (m === 'ending') put('break.ending', 'brkend|' + ce.id); }
      else if (ce.kind === 'clock.held') put('show.held', ce.id);
      else if (ce.kind === 'clock.resumed') put('show.resumed', ce.id);
      else if (ce.kind === 'clock.band') put('clock.band', ce.id, { tone: ce.data.tone }); }
    const rankMap = () => { const m = {}; aliveRows().forEach((r, i) => { m[r.seat.id] = i + 1; }); return m; };

    /* ---------- §5 · detectors over the folds (replayable, stable ids) ---------- */
    function detect(){ const F = E.F; if (!F || !F.started || F.kind === 'countdown') return; const src = opt.src(), rs = src.rows, tS = src.tS, p = prof(); E.rows = rs;
      const alive = rs.filter(r => !r.out), put = (kind, id, x) => emit(Object.assign({ kind, id, at: W(), round: F.round }, x || {}));
      /* ranks */ const rm = rankMap(); if (Object.keys(E.det.ranks).length && Object.keys(rm).some(k => E.det.ranks[k] && E.det.ranks[k] !== rm[k])) E.det.lastRank = W(); E.det.ranks = rm;
      /* lead change: a new #1 for three readings (R9) */
      const lead = alive.find(r => r.book.trades > 0);
      if (lead && alive.length >= 2) { const id = lead.seat.id; if (!E.det.lead) { if (E.det.cand === id) E.det.n++; else { E.det.cand = id; E.det.n = 1; } if (E.det.n >= 3) E.det.lead = id; }
        else if (id !== E.det.lead) { if (E.det.cand === id) E.det.n++; else { E.det.cand = id; E.det.n = 1; } if (E.det.n >= 3) { const prev = E.det.lead; E.det.lead = id; put('lead.changed', 'lead|' + id + '|' + Math.floor(tS / 60000), { seat: lead.seat, prev, net: lead.book.net }); } }
        else { E.det.cand = id; E.det.n = 0; } }
      /* drawdown and the tap-out (R6) */
      rs.forEach(r => { const s = r.seat, dd = r.book.ddPct || 0;
        if (r.book.out && !r.cutRound) put('player.out', 'out|' + s.id, { seat: s, net: r.book.net });
        if (!r.out && dd >= 10) put('drawdown.warning', 'dd10|' + s.id, { seat: s, dd });
        if (!r.out && dd >= 13) put('drawdown.danger', 'dd13|' + s.id, { seat: s, dd }); });
      /* the ledgers: fills, closes, combos */
      const t0 = F.startedAt || 0;
      rs.forEach(r => { const s = r.seat; if (r.out && r.cutRound) return; const closes = [];
        s.entries.forEach(e => { if (e.kind !== 'back' || !(e.t <= tS) || e.t < t0 || !e.call) return; const c = e.call;
          if (tS - e.t < 600000) put('trade.filled', 'trade|' + s.id + '|' + c.id + '|' + e.t, { seat: s, call: c });
          const o = outc(c); if (o.outcome === 'OPEN' || !(o.at <= tS) || o.at < e.t) return; const pnl = e.amt * e.lev * o.pts / c.stop; closes.push({ at: o.at, o, pnl, c });
          if (tS - o.at > 600000) return;
          if (o.outcome === 'TOOK') { put('position.took', 'took|' + s.id + '|' + c.id, { seat: s, call: c, pnl }); if (pnl >= 500) put('big.fill', 'big|' + s.id + '|' + c.id, { seat: s, call: c, pnl }); }
          else if (o.outcome === 'STOPPED') put('position.stopped', 'stop|' + s.id + '|' + c.id, { seat: s, call: c, pnl });
          else put('position.expired', 'exp|' + s.id + '|' + c.id, { seat: s, call: c, pnl }); });
        closes.sort((a, b) => a.at - b.at); let run = 0, lastAt = -1e15;
        closes.forEach(x => { if (x.o.outcome === 'TOOK' && x.pnl > 0 && x.at - lastAt <= 120000) run++; else run = x.o.outcome === 'TOOK' && x.pnl > 0 ? 1 : 0; lastAt = x.at; if (run === 3 && tS - x.at < 600000) put('combo', 'combo|' + s.id + '|' + x.c.id, { seat: s, pnl: x.pnl, run }); }); });
      if (F.kind === 'round') {
        /* comeback: bottom half at the bell, top half now */
        const r0 = E.det.rr[F.round], n = alive.length; if (r0 && n >= 4) alive.forEach((r, i) => { const was = r0[r.seat.id]; if (was && was > n / 2 && i + 1 <= n / 2) put('comeback', 'comeback|' + r.seat.id + '|' + F.round, { seat: r.seat, from: was, to: i + 1 }); });
        /* photo finish: the last minute, the cut line within 3 score points */
        const keep = F.seg && F.seg.keep; if (F.left <= 60000 && keep && alive.length > keep) { const a = alive[keep - 1], b = alive[keep]; if (a && b && Math.abs((a.ed || 0) - (b.ed || 0)) <= 3) put('photo.finish', 'photo|' + F.segIx, { above: a.seat, below: b.seat, gap: Math.abs((a.ed || 0) - (b.ed || 0)), wallLeft: F.left / Math.max(1, F.pace) }); }
        /* the cards (Reveal): dealt, warned, flipped, copied */
        if (p.play === 'reveal') { E.win = null; (opt.calls ? opt.calls() : []).forEach(c => { if (c.born > tS || c.born < t0 || c.born < F.seg.from) return; const end = c.born + (c.consent || 60) * 1000;
          put('card.dealt', 'dealt|' + c.id, { call: c });
          if (tS < end) { if (!E.win) E.win = { call: c, feat: opt.featured ? opt.featured(c) : (alive[0] || {}).seat }; put('window.opened', 'win|' + c.id, { call: c }); if (end - tS <= 10000) put('window.warning', 'warn|' + c.id, { call: c }); return; }
          const R = opt.result ? opt.result(c, tS) : null; if (!R) return;
          const big = R.seats.filter(x => x.verdict === 'back').sort((a, b) => b.risk - a.risk)[0], bseat = big ? rs.map(r => r.seat).find(s2 => s2.id === big.seat) : null;
          put('card.flipped', 'flip|' + c.id, { call: c, tally: R.tally, biggest: bseat || 'leader' });
          if (R.riders) Object.entries(R.riders.bySeat).forEach(([sid, x]) => { if (x.verdict === 'back' && x.n >= 100) { const s2 = rs.map(r => r.seat).find(z => z.id === sid) || (sid === ME.id ? ME : null); if (s2) put('copy.wave', 'wave|' + sid + '|' + c.id, { seat: s2, call: c, n: x.n }); } }); }); } }
      /* voice, screens and the regime (live sources only) */
      const ex = opt.extra ? opt.extra() : null; if (ex) { if (ex.caller) put('caller.reading', 'caller|' + ex.caller.id, { call: ex.caller }); if (ex.shared) put('screen.shared', 'share|' + ex.shared.since, { seat: ex.shared.seat }); if (ex.venue) put('venue.featured', 'venue|' + ex.venue.id, { seat: ex.venue.seat, venue: ex.venue.name }); if (ex.vfault) put('venue.fault', 'vfault|' + ex.vfault.n, { venue: ex.vfault.name }); if (ex.vintro) put('venue.intro', 'vintro|' + ex.vintro.key, { venue: ex.vintro.name, kindLabel: ex.vintro.kindLabel }); if (ex.regime && E.det.regime && ex.regime !== E.det.regime) put('regime.changed', 'regime|' + ex.regime + '|' + Math.floor(tS / 60000), { regime: ex.regime }); if (ex.regime) E.det.regime = ex.regime; }
      /* the quiet: 90 s with nothing on L3–L5 in a live round */
      if (F.kind === 'round' && !E.st.l3 && !E.st.mo && !E.st.al && !E.st.lb && W() - Math.max(E.st.lastGfx, E.st.lastCutGfx || -1e9, E.quietFrom || -1e9) >= 90000) { E.quietFrom = W(); put('quiet', 'quiet|' + F.segIx + '|' + (++E.det.quietN), {}); } }
    const outc = c => E.det.outc[c.id] || (E.det.outc[c.id] = SP.ticketOutcomeAt(M, c, M.tEnd));

    /* ---------- one tick (live: every 250 ms; dry: every replay step) ---------- */
    function tick(F, w, clockEvents){ E.w = w; E.F = F; E.ticks++;
      if (!E.primed) { E.primeRun = true; (clockEvents || []).forEach(onClock); detect(); E.primed = true; E.primeRun = false; logd(null, 'engine', 'started', Object.keys(E.seen).length + ' events already on record; the engine picks up from here'); pacing(); return; }
      (clockEvents || []).forEach(onClock);
      if (E.ticks % 2 === 0 || dry) detect();
      pacing(); traffic(); director(); }
    E.api = { tick, emit, onClock, traffic, director, guard, route, take, companion, RULES, get state(){ return E.st; } };
    return E; }

  /* ================= the live engine: Producer V5 ================= */
  let LIVE = null, iv = 0;
  const PROFILE = () => ({ play: CONTEST.play || 'reveal', field: Math.max(1, FIELD().length), spons: typeof GL !== 'undefined' && GL ? GL.state.spons : 'off', style: document.documentElement.dataset.showStyle || 'standard', pace: TIME.pace });
  function liveIO(){ const P = () => (typeof PED !== 'undefined' ? PED : null);
    return {
      air: (k, on) => { if (!!ENGINE.air[k] !== !!on) takeAir(k, !!on); },
      l3: (kind, seat, on) => { if (on) { OV.l3.kind = kind; OV.l3.seat = seat || null; takeAir('l3', true); } else { OV.l3.seat = null; takeAir('l3', false); } render(true); },
      lb: on => { takeAir('lb', !!on); render(true); },
      mo: (kind, on) => { if (on) { OV.mo.kind = kind; OV.mo.at = performance.now(); if (kind === 'clip') OV.mo.clip = typeof CLIPS !== 'undefined' ? CLIPS.best() : null; takeAir('mo', true); } else if (OV.mo.kind === kind || !kind) takeAir('mo', false); render(true); },
      queueAlert: c => { const p = P(); if (!p || !p.push) return; p.push(c.kind, c.ev.id, c.head, c.val, c.tone, { pri: c.pri, auto: true, rule: c.rule, hold: c.hold }); },
      suggestAlert: c => { const p = P(); if (p && p.push) p.push(c.kind, c.ev.id, c.head, c.val, c.tone, { pri: c.pri, rule: c.rule, suggested: true }); },
      dropAlert: c => { const p = P(); if (p) p.state.alerts = p.state.alerts.filter(a => a.id !== c.ev.id || a.status === 'air'); },
      alert: (c, on) => { const p = P(); if (!p) return; const S = p.state;
        if (on) { let a = S.alerts.find(x => x.id === c.ev.id); if (!a) { p.push(c.kind, c.ev.id, c.head, c.val, c.tone, { pri: c.pri, auto: true, rule: c.rule }); a = S.alerts.find(x => x.id === c.ev.id); } S.alerts.forEach(x => { if (x.status === 'air' && x !== a) x.status = 'done'; }); S.alerts = S.alerts.filter(x => x.status !== 'done'); if (a) { a.status = 'air'; a.upAt = performance.now(); OV.alert = a; S.fired++; } takeAir('al', true); }
        else { S.alerts = S.alerts.filter(x => x.id !== c.ev.id); if (OV.alert && OV.alert.id === c.ev.id) OV.alert = null; if (!S.alerts.some(x => x.status === 'air')) takeAir('al', false); }
        render(true); },
      cut: (seat, kind) => { AUTO._self = true; try { setProgram(seat, seat ? (kind === 'screen' ? 'screen' : 'camera') : 'stage'); } finally { AUTO._self = false; } },
      moment: m => { const p = P(); if (!p) return; p.state.clips.unshift({ at: UI.t, w: m.at, t: m.archetype.toUpperCase() + ' · ' + m.headline + ' · ' + m.number, moment: m }); if (p.state.clips.length > 40) p.state.clips.length = 40; }
    }; }
  function liveOpts(){ return { io: liveIO(), profile: PROFILE, scale: moScale, cs: () => ovCs(),
    src: () => { const d = FLOOR.on() ? FLOOR.delayTape() : 0, tS = UI.t - d; return { tS, rows: d ? standingsLive(tS) : (rows || standingsLive(UI.t)) }; },
    calls: () => CALLS, featured: c => (typeof FEATURE !== 'undefined' ? FEATURE.of(c) : null),
    result: (c, tS) => SEAL.results[c.id] || (SEAL.win[c.id] ? null : resultOf(c, tS, FIELD())),
    sealOpen: c => !!(c && SEAL.isOpen && SEAL.isOpen(c)),
    extra: () => ({ caller: CALLER.cur && CALLER.cur.c ? CALLER.cur.c : (CALLER.cur && CALLER.cur.id ? CALLER.cur : null), shared: FLOOR.on() && SCREEN.stream && SCREEN.since ? { seat: ME, since: SCREEN.since } : null, regime: typeof lastR !== 'undefined' && lastR ? SP.REGIMES[lastR.flow.regime] : null, venue: CANVAS.on() ? CANVAS.featured() : null, vfault: CANVAS.on() && CANVAS.state.faults ? { n: CANVAS.state.faults, name: CANVAS.venue().name } : null, vintro: CANVAS.on() && CONTEST.startedAt !== null && ['preshow', 'countdown'].includes(TIME.now().kind) ? { key: CONTEST.startedAt + '|' + CANVAS.venue().id, name: CANVAS.venue().name, kindLabel: CANVAS.venue().kindLabel } : null }) }; }
  /* the flip's tally when the seal module has not run the card (derived from the ledgers, same rule as SEAL.reveal) */
  function resultOf(c, tS, field){ const R = { tally: { back: 0, pass: 0 }, seats: [], riders: null }; field.forEach(s => { if (s.outAt != null && s.outAt <= tS) return; const b = s.entries.find(e => e.call === c && e.kind === 'back' && e.t <= tS); R.tally[b ? 'back' : 'pass']++; R.seats.push({ seat: s.id, verdict: b ? 'back' : 'pass', risk: b ? b.amt * b.lev : 0 }); }); return R; }
  function start(){ if (LIVE || !document.getElementById('hotzone') || (typeof SEAT !== 'undefined' && SEAT.isSeat && SEAT.isSeat())) return; /* R187 · the director runs wherever the host is, with or without the console; never on a seat */ LIVE = make(Object.assign({ mode: 'auto' }, liveOpts()));
    const pend = []; TIME.on(e => pend.push(e));
    iv = setInterval(() => { try { const F = TIME.now(); LIVE.api.tick(F, performance.now(), pend.splice(0)); } catch (e) { console.error('AUTO tick', e); } }, 250);
    /* every manual action goes into the same log (R78) */
    setProgram = (function(orig){ return function(seat, kind){ const r = orig.apply(this, arguments); if (!AUTO._self && LIVE) { LIVE.log.push({ w: performance.now(), tape: UI.t, id: '', ev: 'manual', rule: 'producer', outcome: 'manual', note: 'PGM · ' + (seat ? nm(seat) : 'the stage'), layer: 0 }); LIVE.st.prog = { seat, kind: kind || 'camera', at: performance.now() }; LIVE.st.lastCut = performance.now(); } return r; }; })(setProgram);
    document.addEventListener('click', e => { const b = e.target.closest('[data-ap]'); if (!b || !LIVE) return; const k = b.dataset.ap, v = b.dataset.v;
      if (k === 'mode') setMode(v); else if (k === 'kill') kill(!LIVE.killed); else if (k === 'take') { const a = LIVE.armed.shift(); if (a) LIVE.api.take(a.c); } else if (k === 'skip') { const a = LIVE.armed.shift(); if (a) LIVE.log.push({ w: performance.now(), tape: UI.t, id: a.c.ev.id, ev: a.c.ev.kind, rule: a.c.rule, outcome: 'skipped', note: a.c.label, layer: a.c.layer }); }
      else if (k === 'pin') { LIVE.pin = LIVE.pin ? null : (PROGRAM.seat ? PROGRAM.seat.id : 'stage'); } else if (k === 'freeze') { LIVE.freeze[v] = !LIVE.freeze[v]; }
      try { PED.paint(); } catch (x) {} }); }
  function setMode(m){ if (!LIVE) return; LIVE.mode = m; UI.auto = m === 'manual' ? false : UI.auto; LIVE.log.push({ w: performance.now(), tape: UI.t, ev: 'mode', rule: 'producer', outcome: 'mode', note: 'mode → ' + m.toUpperCase(), layer: 0 }); }
  function kill(on){ if (!LIVE) return; LIVE.killed = on; if (on) { const s = LIVE.st; ['l3', 'mo', 'al', 'lb'].forEach(k => { s[k] = null; }); s.q5 = []; s.q4 = []; s.p3 = null; takeAir('l3', false); takeAir('mo', false); takeAir('lb', false); takeAir('al', false); OV.alert = null; if (typeof PED !== 'undefined') PED.state.alerts = []; render(true); }
    LIVE.log.push({ w: performance.now(), tape: UI.t, ev: 'kill', rule: 'producer', outcome: on ? 'killed' : 'resumed', note: on ? 'graphics held: L3–L5 cleared, the engine paused' : 'the engine resumes', layer: 0 }); }

  /* ---- the Director tab (Producer V5 right rail) ---- */
  const OUTC = { noted: 'mu', squeezed: 'mu', aired: 'ok', cut: 'ok', moment: 'vi', queued: '', armed: 'am', suggested: 'am', interrupt: 'am', state: 'sg', 'blocked:seal': 'am', 'blocked:prescribe': 'am', 'blocked:budget': 'mu', 'blocked:band': 'mu', cooldown: 'mu', profile: 'mu', stale: 'mu', frozen: 'mu', killed: 'am', manual: 'sg', mode: 'sg', started: 'sg', skipped: 'mu', resumed: 'sg', unhandled: 'am' };
  function panelHTML(){ if (!LIVE) return '<div class="h"><b>Director</b></div><p>The auto-producer starts with the show.</p>'; const E = LIVE, F = TIME.now(), s = E.st, p = PROFILE(), esc2 = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const seg = ['auto', 'assist', 'manual'].map(m => '<button data-ap="mode" data-v="' + m + '" aria-pressed="' + (E.mode === m) + '">' + m.toUpperCase() + '</button>').join('');
    const air = [s.al ? 'L5 ' + s.al.head : '', s.mo ? 'L4 ' + s.mo.kind : '', s.l3 ? 'L3 ' + s.l3.kind : '', s.lb ? 'L3 leaderboard' : ''].filter(Boolean).join(' · ') || 'Scorebug only';
    const nx = F.next ? (F.next.kind === 'round' ? 'ROUND ' + F.next.round : F.next.name) + ' IN ' + TIME.fmt(F.next.in) : '—';
    const armed = E.armed[0] ? '<div class="apar"><div><i>ARMED · TAKES IN ' + Math.max(0, 3 - Math.floor((performance.now() - E.armed[0].at) / 1000)) + ' S</i><b>' + esc2(E.armed[0].c.label || '') + '</b></div><button data-ap="skip">SKIP</button><button data-ap="take" class="go">TAKE</button></div>' : '';
    const lines = E.log.slice(-40).reverse().map(l => '<div class="apl"><em>' + (CONTEST.startedAt !== null && l.tape >= CONTEST.startedAt ? TIME.fmtUp(l.tape - CONTEST.startedAt) : '—') + '</em><u>' + esc2(l.rule || '') + '</u><span>' + esc2(l.note || l.ev) + '</span><i class="' + (OUTC[l.outcome] || '') + '">' + esc2(l.outcome.replace('blocked:', '⊘ ')) + '</i></div>').join('');
    const frz = Object.keys(RULE_ON).sort((a, b) => +a.slice(1) - +b.slice(1)).map(r => '<button data-ap="freeze" data-v="' + r + '" aria-pressed="' + !!E.freeze[r] + '" title="' + RULE_ON[r].join(', ') + '">' + r + '</button>').join('');
    return '<div class="h"><b>Director</b><span class="pill ' + (E.killed ? 'am' : E.mode === 'auto' ? 'volt' : 'am') + '">' + (E.killed ? 'GRAPHICS HELD' : E.mode.toUpperCase()) + '</span></div>' +
      '<div class="apseg" role="group" aria-label="Mode">' + seg + '</div>' +
      '<div class="apst"><span><i>PROFILE</i><b>' + (p.play === 'canvas' ? 'VENUES · ' + (typeof CANVAS !== 'undefined' ? CANVAS.venue().name.toUpperCase() : '') : p.play === 'floor' ? 'OPEN FLOOR' : 'REVEAL') + ' · ' + p.field + (p.field === 1 ? ' SEAT' : ' SEATS') + ' · ' + p.spons.toUpperCase() + ' · ' + (TIME.pace > 1.5 ? 'REHEARSAL ' + Math.round(TIME.pace) + '×' : 'LIVE 1×') + '</b></span><span><i>PACE</i><b class="ap-' + E.ix.state + '">' + E.ix.state.toUpperCase() + ' · ' + Math.round(E.ix.value || 0) + '</b></span><span><i>ON AIR</i><b>' + esc2(air) + '</b></span><span><i>NEXT</i><b>' + esc2(nx) + '</b></span></div>' + armed +
      '<div class="apbtn"><button data-ap="kill" class="' + (E.killed ? 'on' : '') + '">' + (E.killed ? 'RESUME GRAPHICS' : 'HOLD GRAPHICS') + '</button><button data-ap="pin" aria-pressed="' + !!E.pin + '">' + (E.pin ? 'UNPIN PROGRAM' : 'PIN PROGRAM') + '</button><span>' + E.moments.length + ' MOMENTS → CLIPS</span></div>' +
      '<div class="aplog" aria-label="Director log">' + (lines || '<p>Waiting for the show.</p>') + '</div>' +
      '<details class="apfrz"><summary>Freeze a cue for this show</summary><div>' + frz + '</div></details>'; }

  /* ================= the dry engine: a virtual show for the evals ================= */
  function dryRun(o){ o = o || {}; const n = o.field || 8, pace = o.pace || 20, bracket = n >= 8 ? [8, 4, 2, 1] : n >= 4 ? [4, 2, 1] : n >= 2 ? [2, 1] : [1, 1];
    const saved = Object.assign({}, CONTEST), seats = SEATS.concat([YOU]).slice(0, n), rec = { l3: [], mo: [], al: [], cut: [], air: {} }, virt = { startedAt: M.t0 + 60000, endedAt: null, bracket, size: n, play: o.play || 'reveal', roundMin: o.roundMin || CONTEST.roundMin };
    const restore = () => { Object.keys(CONTEST).forEach(k => { if (!(k in saved)) delete CONTEST[k]; }); Object.assign(CONTEST, saved); };
    const within = fn => { Object.assign(CONTEST, virt); try { return fn(); } finally { restore(); } };
    Object.assign(CONTEST, virt);
    try { const sc = contestSchedule(CONTEST), io = { air: (k, on) => { rec.air[k] = on; }, l3: (k, s, on) => rec.l3.push([k, on]), lb: on => rec.l3.push(['lb', on]), mo: (k, on) => rec.mo.push([k, on]), alert: (c, on) => rec.al.push([c.kind, on]), cut: (s, k) => rec.cut.push([s ? s.id : null, k]), moment: () => {} };
      const E = make({ dry: true, mode: o.mode || 'auto', io, profile: () => ({ play: CONTEST.play, field: n, spons: o.spons || 'off', style: 'standard', pace }), scale: () => 1, cs: () => contestState(E.F.t, seats, (x, tt) => SP.seatBook(M, x, tt)),
        src: () => { const tS = E.F.t - (CONTEST.play && CONTEST.play !== 'reveal' ? 60000 * pace : 0); return { tS, rows: rowsFor(tS, seats) }; }, calls: () => CALLS, result: (c, tS) => resultOf(c, tS, seats), sealOpen: (c, F) => !!(c && F && F.t < c.born + (c.consent || 60) * 1000 && F.t >= c.born) });
      E.primed = true; let prev = null, w = 0; const step = o.step || 250, t1 = sc.to + 30000 * pace;
      for (let t = sc.from - 2000 * pace; t <= t1; t += step * pace) { const F = TIME.frameAt(t, { pace, wall: w }), ce = TIME.diff(prev, F); prev = F; E.api.tick(F, w, ce); w += step; }
      return { E, rec, sc, pace, seats, within }; }
    finally { restore(); } }
  function rowsFor(t, seats){ const rs = SP.standings(M, seats, t), cs = contestState(t, seats, (x, tt) => SP.seatBook(M, x, tt)), cut = {}; cs.cuts.forEach(c => c.out.forEach(o2 => { cut[o2.seat.id] = c.round; }));
    rs.forEach(r => { r.cutRound = cut[r.seat.id] || null; r.out = r.out || !!r.cutRound; }); rs.sort((a, b) => (a.out - b.out) || ((b.ed || 0) - (a.ed || 0)) || (b.score - a.score)); rs.forEach((r, i) => { r.rank = i + 1; }); return rs; }

  /* ================= §18 · evals ================= */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    { const kinds = Object.keys(CATALOGUE), rules = Object.keys(RULE_ON), missing = rules.filter(r => !make({ io: {} }).api.RULES[r]); add('AP · the catalogue and the rules agree', !missing.length && kinds.every(k => CATALOGUE[k] === 'ctx' || RULE_ON[CATALOGUE[k]]), kinds.length + ' event kinds · ' + rules.length + ' cue rules (C1–C30) · ' + kinds.filter(k => CATALOGUE[k] === 'ctx').length + ' context events' + (missing.length ? ' · missing ' + missing.join(', ') : '')); }
    let D; try { D = dryRun({ field: 8, pace: 4, roundMin: 10 }); } catch (e) { add('AP · a full rehearsal ran', false, String(e && e.stack || e).slice(0, 300)); return R; }
    const E = D.E, aired = E.log.filter(l => l.outcome === 'aired'), rules = new Set(aired.map(l => l.rule)), need = ['C1', 'C2', 'C3', 'C4', 'C18', 'C19', 'C20', 'C21'];
    const ch = E.air.filter(a => a.layer === 4 && a.on && a.kind === 'champion');
    add('AP · a full rehearsal from go-live to champion airs the whole run of show with no operator (R70)', need.every(r => rules.has(r)) && ch.length >= 1, 'run of show aired: ' + need.map(r => r + (rules.has(r) ? ' ✓' : ' ✗')).join(' ') + ' · ' + aired.length + ' cues aired · ' + E.air.filter(a => a.layer === 0).length + ' camera cuts · ' + E.moments.length + ' moments · champion ' + (ch.length ? 'on air' : 'missing'));
    { const before = Object.keys(E.seen).length; D.within(() => { E.api.tick(E.F, E.w + 250, []); E.api.tick(E.F, E.w + 500, []); }); const added = Object.keys(E.seen).slice(before); add('AP · reading the folds twice emits nothing new (R71)', !added.length, before + ' event ids; two more readings of the same frame add ' + added.length + (added.length ? ': ' + added.slice(0, 4).join(', ') : '')); }
    { const seal = E.log.filter(l => l.outcome === 'blocked:seal').length;
      const probe = make({ io: { l3: () => {}, air: () => {}, mo: () => {}, alert: () => {}, cut: () => {}, lb: () => {} }, sealOpen: () => true, profile: () => ({ play: 'reveal', field: 8, spons: 'off' }) });
      probe.primed = true; probe.w = 0; const g1 = probe.api.guard({ rule: 'C8', call: CALLS[0], ev: { id: 'x' } }), g2 = probe.api.guard({ rule: 'C9', head: 'Go long now, it is guaranteed', ev: { id: 'y' } });
      add('AP · the seal holds, and describe-never-prescribe (R73)', g1 === 'blocked:seal' && g2 === 'blocked:prescribe', 'a trade alert on an open card → ' + g1 + ' · a directive line → ' + g2 + ' · in the rehearsal ' + seal + ' cues were stopped by the seal'); }
    { let l5 = 0, max5 = 0, l3on = false, bad4 = 0, lastU = -1e9, budget = 0; const u3 = E.air.filter(a => a.layer === 3 && a.on);
      E.air.forEach(a => { if (a.layer === 5) { l5 += a.on ? 1 : -1; max5 = Math.max(max5, l5); } });
      const moOn = []; let mo = false; E.air.forEach(a => { if (a.layer === 4) mo = a.on; if (a.layer === 3 && a.on && mo) bad4++; });
      const unsched = E.log.filter(l => l.outcome === 'aired' && l.layer === 3 && !['C2', 'C15', 'C17', 'C19', 'C20', 'C12'].includes(l.rule)); unsched.forEach(l => { if (l.w - lastU < 19999) budget++; lastU = l.w; });
      add('AP · traffic: never two L5 on air, an L4 hides L3, the budget holds (R74)', max5 <= 1 && !bad4 && !budget, 'most L5 at once: ' + max5 + ' · L3 under an L4: ' + bad4 + ' · unscheduled L3 closer than 20 s: ' + budget + ' · ' + E.log.filter(l => l.outcome === 'blocked:budget').length + ' held back by the budget'); }
    { const cuts = E.air.filter(a => a.layer === 0); let close = 0, outLong = 0; cuts.forEach((c, i) => { if (i && c.w - cuts[i - 1].w < 3999) close++; if (c.out && c.rule !== 'C14') outLong++; });
      add('AP · camera: no cut within 4 s; an out seat is on program only for its tap-out (R75)', !close && !outLong, cuts.length + ' cuts · closer than 4 s: ' + close + ' · out seat outside its moment: ' + outLong); }
    { let F2, S2; try { F2 = dryRun({ field: 8, pace: 20, play: 'floor' }); S2 = dryRun({ field: 1, pace: 20 }); } catch (e) { add('AP · profiles ran', false, String(e).slice(0, 200)); return R; }
      const fa = F2.E.log.filter(l => l.outcome === 'aired' && ['C5', 'C7', 'C16'].includes(l.rule)).length, sa = S2.E.log.filter(l => l.outcome === 'aired' && (['C12', 'C15'].includes(l.rule) || /versus|lineup|threeway|bracket/.test(l.note))).length;
      add('AP · profiles: Open Floor fires no card or copy cues; solo fires no versus, bracket or lead change (R76)', !fa && !sa && F2.E.log.some(l => l.outcome === 'aired') && S2.E.log.some(l => l.outcome === 'aired' && l.rule === 'C21'), 'Open Floor card/copy cues aired: ' + fa + ' (' + F2.E.log.filter(l => l.outcome === 'profile').length + ' switched off by the profile) · solo versus/bracket/lead cues aired: ' + sa + ' · solo champion ' + (S2.E.log.some(l => l.outcome === 'aired' && l.rule === 'C21') ? 'aired' : 'missing')); }
    { const want = Object.keys(E.seen).filter(id => /^(lead|out|big)\|/.test(id)), have = new Set(E.moments.map(m => m.eventId)), miss = want.filter(id => !have.has(id));
      add('AP · every lead change, tap-out and big fill leaves a moment with an archetype (R77)', !miss.length && E.moments.every(m => m.archetype && m.score > 0 && m.formats.length), want.length + ' story events · ' + E.moments.length + ' moments (' + [...new Set(E.moments.map(m => m.archetype))].join(', ') + ')' + (miss.length ? ' · missing ' + miss.slice(0, 3).join(', ') : '')); }
    { let M2; try { M2 = dryRun({ field: 8, pace: 20, mode: 'manual' }); } catch (e) { add('AP · manual ran', false, String(e).slice(0, 200)); return R; }
      const airedM = M2.E.air.filter(a => a.on && a.layer >= 3).length, sug = M2.E.log.filter(l => l.outcome === 'suggested').length; let killOk = true;
      if (LIVE) { const was = LIVE.killed, l3 = ENGINE.air.l3; takeAir('l3', true); kill(true); killOk = !ENGINE.air.l3 && !ENGINE.air.mo && !ENGINE.air.al; kill(was); if (!l3) takeAir('l3', false); }
      add('AP · MANUAL airs nothing on its own; the kill switch clears L3–L5 (R78)', !airedM && sug > 0 && killOk, 'manual rehearsal: ' + airedM + ' graphics aired, ' + sug + ' suggestions logged · kill switch ' + (LIVE ? (killOk ? 'cleared the layers' : 'left a layer on') : 'checked on the live engine only')); }
    { const onAir = E.air.filter(a => a.on && a.layer >= 3), noLog = onAir.filter(a => !E.log.some(l => l.outcome === 'aired' && l.rule === a.rule && (!a.ev || l.id === a.ev)));
      add('AP · every aired graphic has a log line with its event and rule (R79)', !noLog.length && onAir.length > 10, onAir.length + ' graphics on air · ' + noLog.length + ' without a log line'); }
    { const band = E.log.filter(l => l.outcome === 'aired' && (l.layer === 3 || l.layer === 4) && !['C2', 'C3', 'C15', 'C18', 'C19', 'C20', 'C21', 'C1'].includes(l.rule)).filter(l => { const F3 = TIME.frameAt(l.tape, { pace: 4, C: Object.assign({}, CONTEST, { startedAt: M.t0 + 60000, bracket: [8, 4, 2, 1], size: 8, roundMin: 10 }) }); return F3.kind === 'round' && ['amber', 'red'].includes(F3.tone); });
      add('TP · no L3 or L4 goes up in the last 10 s of a round (R87)', !band.length, band.length ? band.length + ' went up in amber/red: ' + band.slice(0, 2).map(l => l.rule + ' ' + l.note).join('; ') : E.log.filter(l => l.outcome === 'blocked:band').length + ' held back by the band'); }
    { const st = E.log.filter(l => l.rule === 'pace').map(l => l.note.split(' · ')[0]); add('TP · pacing follows intensity: build, peak, fade and relax all happen in a show (R88)', ['→ build', '→ peak', '→ fade', '→ relax'].every(x => st.some(s => s.endsWith(x))), st.length + ' pace changes · ' + st.slice(0, 6).join(', ')); }
    return R; }

  /* R137 · a new show gets a fresh auto-producer: the queues, the armed takes and the log start empty, the mode is kept */
  function fresh(){ if (!LIVE) return; const md = LIVE.mode; kill(true); LIVE = make(Object.assign({ mode: md }, liveOpts())); }
  return { start, fresh, evals, panelHTML, dryRun, setMode, kill, get engine(){ return LIVE; }, get mode(){ return LIVE ? LIVE.mode : 'auto'; }, toggle(){ setMode(this.mode === 'manual' ? 'auto' : 'manual'); }, make, CATALOGUE, VERB, _self: false };
})();

/* ---- two new lower thirds the rules need: drawdown vs the cap (C13) and on the floor (C24); an L3 names its own subject ---- */
ovSubject = (function(orig){ return function(){ if (ENGINE.air.l3 && OV.l3 && OV.l3.seat) return OV.l3.seat; return orig(); }; })(ovSubject);
ovLower = (function(orig){ return function(kind){ const s = ovSubject();
  if (kind === 'dd') { const b = SP.seatBook(M, s, UI.t), dd = b.ddPct || 0, pct = Math.min(100, dd / 15 * 100);
    return '<div class="ovl3 lstat apdd"><i class="acc"></i><b class="bigstat dn">−' + dd.toFixed(1) + '%</b><div class="tx"><i class="k am">DRAWDOWN · THE CAP IS 15%</i><b class="h">' + ovEsc(ovFirst(s)) + ' is ' + Math.max(0, 15 - dd).toFixed(1) + ' points from the cap</b><span class="s"><span class="apddbar"><i style="width:' + pct.toFixed(1) + '%"></i></span></span></div></div>'; }
  if (kind === 'floor') return orig('trader').replace('<i class="k volt">', '<i class="k volt">ON THE FLOOR · 60 S LATE · ');
  if (kind === 'venue') return orig('trader').replace('<i class="k volt">', '<i class="k volt">ON THE ' + (typeof CANVAS !== 'undefined' ? CANVAS.venue().name.toUpperCase() : 'VENUE') + ' CANVAS · VERIFIED FILL · 60 S LATE · ');
  return orig(kind); }; })(ovLower);
