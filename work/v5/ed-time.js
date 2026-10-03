/* ================= EarnDuel V5 · the time pipeline (TIME) — doc: Time Pipeline, R80–R89 =================
   One clock. The game, the LED, the scorebug, the compositor, the timeline and the auto-producer read this frame;
   nothing keeps its own timer (R80). Three bases: show (the tape, the game clock), wall (performance.now, what people
   perceive), program (show minus the broadcast delay) (R81). Bands are data (R83). */
const TIME = (function(){
  const wallNow = () => performance.now();
  /* marks: [id, ms left, base]. A wall mark is converted through the pace so it lands that many wall seconds before the bell. */
  const MARKS = {
    preshow: [['walkout', 120000, 'wall'], ['bracket', 60000, 'wall'], ['ready', 15000, 'wall'], ['count', 4000, 'wall']],
    break: [['ending', 45000, 'wall'], ['ready', 15000, 'wall'], ['count', 4000, 'wall']],
    round: [['late', 300000, 'show'], ['last', 60000, 'show']]
  };
  const TONES = ['idle', 'calm', 'late', 'last', 'amber', 'red', 'held', 'done'];
  const COLOR = { idle: '#4FD6C8', calm: '#4FD6C8', late: '#4FD6C8', last: '#F5F3EE', amber: '#F0AE3C', red: '#F0445A', held: '#A7ADB6', done: '#A7ADB6' };
  const P = { pace: 1, lastT: null, lastW: null, prev: null, cur: null, curKey: '', log: [], subs: [], seen: {}, holds: 0, heldMs: 0, heldAt: null, iv: 0, ticks: 0 };
  const secs = ms => Math.max(0, Math.ceil(Math.round(ms) / 1000));
  const fmt = ms => { const s = secs(ms); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const fmtUp = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const thr = (m, pace) => m[2] === 'wall' ? m[1] * Math.max(1, pace || 1) : m[1];
  function toneOf(F){ if (!F.started) return 'idle'; if (F.held) return 'held'; if (F.kind === 'done' || F.kind === 'result') return 'done'; const l = F.left;
    if (l <= 5000) return 'red'; if (l <= 10000) return 'amber'; if (l <= 60000) return 'last'; if (F.kind === 'round' && l <= 300000) return 'late'; return 'calm'; }
  /* the frame: a pure function of show time and a contest (so evals and replays can run a virtual show) */
  function frameAt(t, o){ o = o || {}; const C = o.C || CONTEST, pace = o.pace != null ? o.pace : P.pace, started = C.startedAt !== null && C.startedAt !== undefined;
    const F = { t, wall: o.wall != null ? o.wall : wallNow(), pace, started, held: !!o.held, kind: 'idle', seg: null, segIx: -1, left: 0, elapsed: 0, total: 0, round: 0, rounds: Math.max(1, C.bracket.length - 1), next: null, marks: [], showElapsed: 0, showTotal: 0, startedAt: C.startedAt };
    if (!started) { F.left = F.total = C.roundMin * 60000; F.round = 1; }
    else { const sc = contestSchedule(C); F.showTotal = sc.runtime; F.showElapsed = Math.max(0, Math.min(sc.runtime, t - sc.from));
      if (t < sc.from) { F.kind = 'countdown'; F.left = sc.from - t; F.total = F.left; }
      else { const ix = sc.segs.findIndex(s => t >= s.from && t < s.to);
        if (ix < 0) { F.kind = 'done'; F.segIx = sc.segs.length; F.round = F.rounds; }
        else { const s = sc.segs[ix]; F.kind = s.kind; F.seg = s; F.segIx = ix; F.left = s.to - t; F.elapsed = t - s.from; F.total = s.to - s.from;
          F.round = s.kind === 'round' ? s.round : s.kind === 'break' ? s.after + 1 : s.kind === 'preshow' ? 1 : F.rounds;
          const nx = sc.segs[ix + 1]; F.next = nx ? { kind: nx.kind, name: nx.name, round: nx.round || null, at: nx.from, in: nx.from - t } : { kind: 'end', name: 'THE SHOW ENDS', at: s.to, in: s.to - t }; } } }
    F.marks = (MARKS[F.kind] || []).filter(m => F.left <= thr(m, pace)).map(m => m[0]);
    F.tone = toneOf(F); F.txt = F.kind === 'done' || F.kind === 'result' ? '00:00' : fmt(F.left); F.color = COLOR[F.tone];
    return F; }
  /* the events between two frames. Ids are stable (R71): replaying the same frames emits the same ids. */
  function diff(a, b){ const ev = [], base = b.startedAt, put = (kind, id, data) => ev.push({ id, kind, at: b.wall, show: b.t, seg: b.segIx, segKind: b.kind, round: b.round, data: data || {} });
    if (!b.started) return ev;
    if (!a || !a.started || a.startedAt !== b.startedAt) put('clock.started', 'start|' + base, { kind: b.kind });
    const newSeg = !a || a.segIx !== b.segIx || a.startedAt !== b.startedAt;
    if (newSeg) { if (a && a.started && a.kind === 'round' && a.startedAt === b.startedAt) put('clock.bell', 'bell|' + base + '|' + a.segIx, { round: a.round, name: a.seg && a.seg.name });
      if (b.kind === 'done') put('clock.ended', 'end|' + base); else put('clock.segment', 'seg|' + base + '|' + b.segIx, { kind: b.kind, round: b.round, name: b.seg ? b.seg.name : '' }); }
    const had = newSeg ? [] : a.marks; b.marks.forEach(m => { if (!had.includes(m)) put('clock.mark', 'mark|' + base + '|' + b.segIx + '|' + m, { mark: m, kind: b.kind, round: b.round, left: b.left }); });
    if ((newSeg || a.tone !== b.tone) && !['held', 'idle'].includes(b.tone)) put('clock.band', 'band|' + base + '|' + b.segIx + '|' + b.tone, { tone: b.tone, kind: b.kind });
    if (a && !a.held && b.held) put('clock.held', 'held|' + base + '|' + (P.holds + 1), { kind: 'tech' });
    if (a && a.held && !b.held) put('clock.resumed', 'resumed|' + base + '|' + P.holds, {});
    return ev; }
  /* a virtual show, frame by frame, at a given pace and wall step (for evals and the auto-producer's dry run) */
  function replay(C, pace, stepWall, from, to){ const out = [], frames = []; let prev = null, w = 0; for (let t = from; t <= to; t += stepWall * pace) { const f = frameAt(t, { C, pace, wall: w }); diff(prev, f).forEach(e => out.push(e)); frames.push(f); prev = f; w += stepWall; } return { events: out, frames }; }
  function live(){ return CONTEST.startedAt !== null && CONTEST.endedAt === null; }
  function now(){ const held = live() && !UI.playing, key = UI.t + '|' + held + '|' + CONTEST.startedAt + '|' + (P.pace | 0); if (P.cur && P.curKey === key) return P.cur; P.curKey = key; P.cur = frameAt(UI.t, { held }); return P.cur; }
  function on(fn){ P.subs.push(fn); }
  function emit(e){ if (P.seen[e.id]) return; P.seen[e.id] = 1; P.log.push(e); if (P.log.length > 400) P.log.splice(0, P.log.length - 400); P.subs.forEach(fn => { try { fn(e); } catch (x) { console.error('TIME subscriber', x); } }); }
  function tick(){ const w = wallNow(); P.ticks++;
    if (P.lastT !== null && UI.playing) { const dW = w - P.lastW, dT = UI.t - P.lastT; if (dW > 50 && dT >= 0 && dT / dW < 400) { const inst = dT / dW; P.pace = Math.max(0.05, P.pace * 0.6 + inst * 0.4); } }
    P.lastT = UI.t; P.lastW = w;
    const f = now(); if (f.held && P.heldAt === null) { P.heldAt = w; P.holds++; } if (!f.held && P.heldAt !== null) { P.heldMs += w - P.heldAt; P.heldAt = null; }
    diff(P.prev, f).forEach(emit); P.prev = f; paint(f); }
  /* ---- surfaces ---- */
  function led(F){ F = F || now(); return ED.sevenSeg(F.txt, 'tp ' + F.tone); }
  function heldFor(){ return P.heldMs + (P.heldAt !== null ? wallNow() - P.heldAt : 0); }
  function tlLabel(F){ F = F || now(); if (!F.started) return 'NOT STARTED';
    if (F.kind === 'done') return 'SHOW OVER · ' + fmtUp(F.showTotal); if (F.kind === 'countdown') return 'STARTS IN ' + F.txt;
    const nm = F.seg ? (F.seg.kind === 'round' ? F.seg.name : F.seg.kind === 'preshow' ? 'PRE-SHOW' : F.seg.kind === 'break' ? 'BREAK' : 'RESULT') : '';
    return (nm + ' · ' + fmtUp(F.elapsed) + ' IN · ' + F.txt + ' LEFT' + (F.held ? ' · HELD ' + fmtUp(heldFor()) : P.heldMs > 999 ? ' · HELD ' + fmtUp(P.heldMs) + ' IN ALL' : '')).toUpperCase(); }
  function markTicks(sc){ const span = Math.max(1, sc.runtime), pace = P.pace; let h = '';
    sc.segs.forEach(s => (MARKS[s.kind] || []).forEach(m => { if (m[0] === 'late') return; const at = Math.max(s.from, s.to - thr(m, pace)), x = (at - sc.from) / span * 100; h += '<i class="tpmk ' + m[0] + '" data-mk="' + m[0] + '" style="left:' + x.toFixed(3) + '%" title="' + m[0] + '"></i>'; }));
    return h; }
  /* paint the timelines in unison with the LED (R84): the same frame sets the playhead's tone and segment */
  function paint(F){ if (F.started) { const html = led(F), k = F.txt + '|' + F.tone; ['hBig', 'pdPillLed', 'edLed', 'edPillLed'].forEach(id => { const n = document.getElementById(id); if (!n || n._tpk === k) return; n._tpk = k; n.innerHTML = html; if (id === 'hBig') { n._v = F.txt + '|' + F.tone; n.setAttribute('aria-label', F.txt); } if (id === 'edLed') { n.dataset.v = F.txt; n.dataset.t = F.txt + '|tp ' + F.tone; } }); }
    document.querySelectorAll('#pdTl, #edTl').forEach(tl => { tl.dataset.tone = F.tone; tl.dataset.seg = F.segIx; tl.querySelectorAll('.segs .tseg').forEach((n, i) => { const cur = F.started && i === F.segIx; n.classList.toggle('tpcur', cur); n.classList.toggle('tpdone', F.started && i < F.segIx); if (cur) n.style.setProperty('--tpf', (F.elapsed / Math.max(1, F.total) * 100).toFixed(2) + '%'); }); });
    document.querySelectorAll('#pdTlClk, #edTlClk').forEach(n => { const s = tlLabel(F); if (n.textContent !== s) n.textContent = s; n.title = 'Local time ' + clockOf(UI.t) + ' ET'; });
    const sc = contestSchedule(F.started ? CONTEST : Object.assign({}, CONTEST, { startedAt: M.t0 })), key = sc.from + '|' + sc.segs.length + '|' + Math.round(P.pace);
    document.querySelectorAll('#pdTl .track, #edTl .track').forEach(tr => { let box = tr.querySelector('.tpmks'); if (!box) { box = document.createElement('div'); box.className = 'tpmks'; tr.appendChild(box); } if (box._k !== key) { box._k = key; box.innerHTML = markTicks(sc); } box.querySelectorAll('.tpmk').forEach(i => i.classList.toggle('lit', F.started && parseFloat(i.style.left) <= F.showElapsed / Math.max(1, sc.runtime) * 100)); }); }
  function start(){ if (P.iv) return; P.iv = setInterval(() => { try { tick(); } catch (e) { console.error('TIME tick', e); } }, 250); try { tick(); } catch (e) {} }
  /* ---- evals (Time Pipeline §16) ---- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    const C = Object.assign({}, CONTEST, { startedAt: M.t0, bracket: CONTEST.bracket.length > 1 ? CONTEST.bracket.slice() : [2, 1] }), sc = contestSchedule(C), r1 = sc.segs.find(s => s.kind === 'round');
    tick(); const F = now();
    { const vals = [], led1 = document.querySelector('#hBig .led7, #edLed .led7, #edLed svg'), lab = (document.getElementById('hBig') || document.getElementById('edLed') || {}), sb = typeof ovClock === 'function' ? ovClock() : F.txt;
      const ledTx = lab.getAttribute ? (lab.getAttribute('aria-label') || lab.dataset.v || '') : '', ledTone = led1 ? [...led1.classList].find(c => TONES.includes(c)) : F.tone;
      add('TP · one clock: the LED, the scorebug and the timeline read one frame (R80)', (!ledTx || ledTx === F.txt || !F.started) && sb === F.txt && (!led1 || ledTone === F.tone), 'frame ' + F.txt + ' ' + F.tone + ' · LED ' + (ledTx || '—') + ' ' + (ledTone || '—') + ' · scorebug ' + sb + ' · timeline “' + tlLabel(F) + '”'); }
    { let ok = true, prev = null, n = 0; for (let t = r1.from; t < r1.to; t += 1000) { const f = frameAt(t, { C, pace: 1 }); if (prev && (secs(f.left) > secs(prev.left) || f.elapsed < prev.elapsed)) ok = false; prev = f; n++; }
      add('TP · what ends counts down; the timeline’s elapsed counts up (R82)', ok, n + ' seconds of ' + r1.name + ': the LED never goes up and the elapsed never goes down'); }
    { const at = ms => frameAt(r1.to - ms, { C, pace: 1 }), b = [[61000, 'late'], [60000, 'last'], [11000, 'last'], [10000, 'amber'], [6000, 'amber'], [5000, 'red'], [1000, 'red'], [301000, 'calm'], [300000, 'late']], bad = b.filter(([ms, tn]) => at(ms).tone !== tn);
      const ev = diff(at(1000), frameAt(r1.to, { C, pace: 1 })), bell = ev.some(e => e.kind === 'clock.bell');
      add('TP · bands: last minute at 60 s, amber at 10 s, red at 5 s, the bell at zero (R83)', !bad.length && bell && at(9000).txt === '00:09' && at(10000).color === '#F0AE3C', bad.length ? 'wrong: ' + bad.map(x => x[0] / 1000 + ' s → ' + at(x[0]).tone).join(', ') : 'every threshold lands on its second; 00:09 is amber; the bell is an event'); }
    { const tl = document.querySelector('#pdTl, #edTl'); add('TP · the timeline and the LED move in unison (R84)', !tl || (tl.dataset.seg === String(F.segIx) && tl.dataset.tone === F.tone), tl ? 'timeline segment ' + tl.dataset.seg + ' · ' + tl.dataset.tone + ' · frame ' + F.segIx + ' · ' + F.tone : 'no timeline on this surface'); }
    { const f1 = frameAt(r1.from + 60000, { C, held: true }); add('TP · a hold freezes the clock and says so (R85)', f1.tone === 'held' && f1.txt === frameAt(r1.from + 60000, { C }).txt, 'held frame reads ' + f1.txt + ' · ' + f1.tone); }
    { const pre = sc.segs[0], rp = replay(C, 20, 250, pre.from, r1.from + 5000), cnt = rp.events.find(e => e.id.endsWith('|count') && e.seg === 0), rdy = rp.events.find(e => e.id.endsWith('|ready') && e.seg === 0), bell = rp.frames.find(f => f.kind === 'round');
      const wl = x => bell && x ? (bell.wall - x.at) / 1000 : -1;
      add('TP · timed cues are scheduled ahead so they land on the bell (R87)', cnt && rdy && wl(cnt) >= 3.5 && wl(cnt) <= 4.3 && wl(rdy) >= 14.5 && wl(rdy) <= 15.3, 'at 20× pace: ready ' + wl(rdy).toFixed(2) + ' s and count ' + wl(cnt).toFixed(2) + ' s before the bell, in wall time'); }
    { const a = replay(C, 20, 500, sc.from, sc.to + 1000).events.map(e => e.id).join(','), b = replay(C, 20, 500, sc.from, sc.to + 1000).events.map(e => e.id).join(','), n = a.split(',').length;
      add('TP · replaying the clock gives the same events (R71 · R89)', a === b && n > 8 && /clock/.test(replay(C, 20, 500, sc.from, sc.to + 1000).events.map(e => e.kind).join()), n + ' clock events, identical on replay'); }
    return R; }
  return { frameAt, diff, replay, now, on, tick, start, led, tlLabel, evals, fmt, fmtUp, secs, COLOR, TONES, MARKS, state: P, get pace(){ return P.pace; }, wall: wallNow, toShow: ms => ms * Math.max(1, P.pace), toWall: ms => ms / Math.max(1, P.pace), heldFor };
})();
