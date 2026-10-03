/* ================= the turn: sealed reveal (R56–R58) =================
   There are no turns. Every call opens to every seat at the same moment for one window.
   Decisions are held face down until the lock: yours here in SEAL.mine, every other seat's
   lifted out of view (t = Infinity) so no ledger, board, crawl, table or intent can show it.
   At the lock every seat's entries are written at one tape time and every back fills at one
   print; then the table flips together. Nothing in this block gates one seat on another. */
const sealEsc = x => String(x).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const SEAL = {
  window: 60, warn: 10, flip: 5000,
  HIDE_KINDS: ['backed', 'passed', 'faded', 'expired', 'holding'],
  BLANK_KINDS: ['sizing', 'sizingup', 'opening', 'studying', 'holding'],
  mine: {},      // callId → your SealedDecision; published nowhere until the lock
  win: {},       // callId → { c, landed, done } — a window runs whether or not its card is still on your deck
  held: {},      // callId → [{ seat, e, t0 }] — other seats' entries on the call, face down
  results: {},   // callId → Reveal
  log: [],       // { kind: 'open' | 'lock' | 'unlock' | 'reveal' | 'release' | 'refused', call, at }
  isOpen(c){ const w = c && this.win[c.id]; return !!(w && !w.done); },
  openCalls(){ return Object.values(this.win).filter(w => !w.done).map(w => w.c); },
  /* every frame: a window whose minute has run, or whose call the tape has settled, locks — card or no card */
  tick(now){ Object.values(this.win).forEach(w => { if (w.done) return; const d = DECK[w.c.id]; if (d && !d.gone && w.landed === Infinity) w.landed = d.landed; if (w.landed === Infinity) return; if (now >= w.landed + w.c.consent * 1000 || SP.ticketOutcomeAt(M, w.c, UI.t).outcome !== 'OPEN') this.reveal(w.c); }); },
  canLock(c){ return this.isOpen(c) && !myEntryFor(c, UI.t); },   // R56: no seat argument — nobody's turn is anybody else's
  /* the window opens: every other seat's decision on this call goes face down */
  open(c){ const d = DECK[c.id]; if (!d) return; const w0 = this.win[c.id]; if (w0) { if (w0.landed !== Infinity) d.landed = w0.landed; d.sealOpen = !w0.done; d.sealDone = w0.done; return; } /* a card that lands again keeps its window's clock */ d.sealOpen = true; this.win[c.id] = { c, landed: d.landed, done: false }; const held = this.held[c.id] = [];
    ALL.forEach(seat => { if (seat === ME) return; let moved = false;
      seat.entries.forEach(e => { if (e.call === c && (e.kind === 'judge' || e.kind === 'back' || e.kind === 'pass')) { held.push({ seat, e, t0: e.t }); e.t = Infinity; e.sealed = true; moved = true; } });
      if (moved) seat.entries.sort((a, b) => a.t - b.t); });
    for (let i = FEED.length - 1; i >= 0; i--) if (FEED[i].e.call === c) FEED.splice(i, 1);
    RIDERS.deal(c); this.log.push({ kind: 'open', call: c.id, at: UI.t }); },
  /* a call that leaves the deck unopened keeps its nominal lock — nothing was decided here */
  release(c){ const hs = this.held[c.id] || [], touched = new Set(); hs.forEach(h => { h.e.t = h.t0; h.e.sealed = false; touched.add(h.seat); }); touched.forEach(s => s.entries.sort((a, b) => a.t - b.t)); delete this.held[c.id]; delete this.mine[c.id]; RIDERS.drop(c); const d = DECK[c.id]; if (d) d.sealDone = true; if (this.win[c.id]) this.win[c.id].done = true; this.log.push({ kind: 'release', call: c.id, at: UI.t }); },
  releaseAll(){ this.openCalls().forEach(c => this.release(c)); this.mine = {}; },
  lock(c, dec, quiet){ if (!this.canLock(c)) { this.log.push({ kind: 'refused', call: c.id, at: UI.t }); if (!quiet) toast(this.results[c.id] ? 'THE TABLE HAS FLIPPED · IT IS LOCKED' : 'THE WINDOW IS CLOSED'); return false; }
    const prev = this.mine[c.id]; this.mine[c.id] = Object.assign({ call: c.id, seat: ME.id, lockedAt: Date.now(), changes: prev ? prev.changes + 1 : 0 }, dec);
    this.log.push({ kind: 'lock', call: c.id, at: UI.t }); INTENT.raise(ME.id, 'sealed', c);
    if (dec.verdict === 'pass') toast('LOCKED FACE DOWN · PASS · CHANGE IT UNTIL THE LOCK');
    const d = DECK[c.id]; if (d) this.paint(d); if (UI.table) renderTable(); return true; },
  unlock(c){ if (!this.isOpen(c) || !this.mine[c.id]) return false; const was = this.mine[c.id]; delete this.mine[c.id]; this.log.push({ kind: 'unlock', call: c.id, at: UI.t, changes: was.changes });
    toast('UNLOCKED · DECIDE AGAIN BEFORE THE LOCK'); const d = DECK[c.id]; if (d) this.paint(d); if (UI.table) renderTable(); return true; },
  describe(dec){ return dec.verdict === 'back' ? 'BACK ' + (dec.perp ? dec.lev + '× ON ' + usd(dec.amt) : usd(dec.amt)) + ' · ' + Math.round(dec.conf * 100) + '%' : 'PASS · ' + Math.round(dec.conf * 100) + '%'; },
  /* the lock print: the tape's next print after the lock — the price every back and every copy fills at */
  printAt(c, t){ const Mc = SP.marketOf(c) || M, i = SP.idxAt(Mc, t), ev = Mc.events[Math.min(Mc.events.length - 1, i + 1)]; return ev ? ev.p : c.px; },
  /* one seat's held entries turned face up at the lock. Pure over the seat it is given, so the evals can run it on a copy. */
  settleSeat(seat, hs, c, lockT, px, voided){ const bk = hs.find(h => h.e.kind === 'back');
    /* the gate and the floor are read before this call's entries come back into view, so a back never counts against itself */
    const why = bk ? (voided ? 'void' : seat.outAt && lockT >= seat.outAt ? 'out' : SP.seatBook(M, seat, lockT).open.length >= SP.RULES.maxOpen ? 'gate' : null) : null;
    hs.forEach(h => { h.e.t = lockT; h.e.sealed = false; h.e.lockPx = px; });
    if (bk) {
      if (why) { const k = seat.entries.indexOf(bk.e), pe = { kind: 'pass', t: lockT, call: c, why, void: why === 'void', gated: why === 'gate', lockPx: px }; if (k >= 0) seat.entries[k] = pe; bk.e = pe; } }
    seat.entries.sort((a, b) => a.t - b.t); },
  /* the lock and the flip */
  reveal(c){ const d = DECK[c.id]; if (this.results[c.id]) return this.results[c.id]; if (this.win[c.id]) this.win[c.id].done = true; if (d) { d.sealDone = true; d.holdUntil = Math.max(d.holdUntil || 0, performance.now() + this.flip); }
    const lockT = UI.t, px = this.printAt(c, lockT), jj = SP.ticketOutcomeAt(M, c, lockT), voided = jj.outcome !== 'OPEN' ? 'decided' : null;
    const bySeat = new Map(); (this.held[c.id] || []).forEach(h => { if (!bySeat.has(h.seat)) bySeat.set(h.seat, []); bySeat.get(h.seat).push(h); });
    bySeat.forEach((hs, seat) => this.settleSeat(seat, hs, c, lockT, px, voided)); delete this.held[c.id];
    const my = this.mine[c.id]; delete this.mine[c.id]; const book = SP.seatBook(M, ME, lockT);
    if (my) { if (!myJudgeFor(c, lockT)) addEntry({ kind: 'judge', t: lockT, call: c, verdict: my.verdict, conf: my.conf, lockPx: px });
      if (my.verdict === 'back') { const why = voided ? 'void' : book.out ? 'out' : book.open.length >= SP.RULES.maxOpen ? 'gate' : null;
        if (why) addEntry({ kind: 'pass', t: lockT, call: c, why, void: why === 'void', gated: why === 'gate', lockPx: px });
        else addEntry({ kind: 'back', t: lockT, call: c, amt: my.amt, lev: my.lev, asked: my.asked, lever: my.lever, perp: my.perp, quoted: c.px, filled: px, lockPx: px }); }
      else addEntry({ kind: 'pass', t: lockT, call: c, lockPx: px }); }
    else if (UI.live && !myEntryFor(c, lockT)) addEntry({ kind: 'pass', t: lockT, call: c, missed: true, void: !!voided, lockPx: px });
    /* the flip counts every seat in the field that is still in */
    const field = FIELD().map(x => x === YOU ? ME : x).filter(s => !(s.outAt && lockT >= s.outAt)), R = { call: c.id, lockT, px, void: voided, tally: { back: 0, pass: 0 }, seats: [], field: field.length, riders: null };
    field.forEach(s => { const b = s.entries.find(e => e.call === c && e.kind === 'back' && e.t <= lockT), p = s.entries.find(e => e.call === c && e.kind === 'pass' && e.t <= lockT), jd = s.entries.find(e => e.call === c && e.kind === 'judge' && e.t <= lockT);
      const v = b ? 'back' : 'pass'; R.tally[v]++; R.seats.push({ seat: s.id, name: s === ME ? 'YOU' : s.name.split(' ')[0], verdict: v, conf: jd ? jd.conf : null, amt: b ? b.amt : 0, lev: b ? b.lev : 0, risk: b ? b.amt * b.lev : 0, why: p && p.why ? p.why : p && p.missed ? 'missed' : null }); });
    R.riders = RIDERS.settle(c, R); this.results[c.id] = R; this.log.push({ kind: 'reveal', call: c.id, at: lockT });
    if (d) { const sp = d.el.querySelector('.stamp'); if (sp && !myEntryFor(c, lockT)) { sp.className = 'stamp ' + (voided ? 'miss' : 'up'); sp.textContent = voided ? 'VOID' : 'FLIPPED'; d.el.classList.add('done'); } this.paint(d); }
    notify(voided ? 'wr' : 'up', 'THE FLIP · ' + this.flipLine(R, true), voided ? 'THE TAPE DECIDED INSIDE THE WINDOW · NOBODY FILLED' : 'EVERY BACK FILLED AT ' + (+px).toFixed(c.dec != null ? c.dec : 2) + ' · THE SAME PRINT FOR EVERY SEAT');
    const top = RIDERS.top(R); if (top && !voided) setTimeout(() => notify('up', top.pct + '% RODE ' + top.name.toUpperCase(), RIDERS.line(R, top)), this.flip);
    if (UI.table) renderTable(); render(true); return R; },
  flipLine(R, caps){ const t = R.void ? 'VOID · THE TAPE DECIDED FIRST' : R.tally.back + ' BACK · ' + R.tally.pass + ' PASS'; return caps ? t : '<b>The flip:</b> ' + t + (R.void ? '' : ' — every back filled at ' + R.px + ', one print for the whole table.'); },
  /* R56 · a seat's card says it has locked, never what. Simulated seats lock at a moment of their own inside the window. */
  frac(seat, c){ let h = 2166136261; const k = seat.id + '|' + c.id; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } return .15 + ((h >>> 0) % 1000) / 1000 * .7; },
  lockedFor(seat, c, d, now){ if (seat === ME) return !!this.mine[c.id]; const w = this.win[c.id], landed = w ? w.landed : d ? d.landed : Infinity; if (landed === Infinity) return false; return now >= landed + this.frac(seat, c) * c.consent * 1000; },
  paint(d){ const c = d.c, row = d.el.querySelector('.sealrow'), bar = d.el.querySelector('.sealbar'); if (!row) return; const R = this.results[c.id], now = performance.now();
    const field = FIELD().map(x => x === YOU ? ME : x).filter(s => !(s.outAt && UI.t >= s.outAt)), ini = s => (s === ME ? 'YOU' : s.name.split(' ')[0].slice(0, 3).toUpperCase());
    let h; const MAX = 4;
    if (R) { h = R.seats.slice(0, MAX).map(x => '<i class="' + (x.verdict === 'back' ? 'b' : 'p') + (x.seat === ME.id ? ' me' : '') + '">' + sealEsc(x.name.slice(0, 3).toUpperCase()) + ' ' + (x.verdict === 'back' ? 'B' : 'P') + '</i>').join('') + (R.seats.length > MAX ? '<i>+' + (R.seats.length - MAX) + '</i>' : '') + '<span class="scap flip">' + (R.void ? 'VOID' : R.tally.back + ' BACK · ' + R.tally.pass + ' PASS') + '</span>'; }
    else { let n = 0; h = field.map(s => { const lk = this.lockedFor(s, c, d, now); if (lk) n++; return { s, lk }; }).slice(0, MAX).map(x => '<i class="' + (x.lk ? 'lk' : '') + (x.s === ME ? ' me' : '') + '">' + sealEsc(ini(x.s)) + '</i>').join('') + (field.length > MAX ? '<i>+' + (field.length - MAX) + '</i>' : '') + '<span class="scap">' + n + '/' + field.length + ' LOCKED</span>'; }
    if (row._h !== h) { row._h = h; row.innerHTML = h; }
    const my = this.mine[c.id]; if (bar) { const tx = my ? 'LOCKED · ' + this.describe(my) : ''; const b = bar.querySelector('b'); if (b.textContent !== tx) b.textContent = tx; }
    d.el.classList.toggle('sealed', !!my && !R); },
  /* ---- evals ---- */
  evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }), res = Object.values(this.results);
    // 1 · the old turn is gone, not hidden
    const code = [...document.querySelectorAll('script')].map(x => x.textContent).join('\n'), css = [...document.querySelectorAll('style')].map(x => x.textContent).join('\n'), txt = document.body.innerText || '';
    const pats = [['FI', 'RST\\s*[.=]', ''], ['first', '[\\s-]?look', 'i'], ['closed', 'ToMe', ''], ['\\.card\\.wait', 'ing', '']].map(p => new RegExp(p[0] + p[1], p[2]));
    const hits = pats.filter(p => p.test(code) || p.test(css) || p.test(txt)).map(p => p.source), els = document.querySelectorAll('.' + 'first' + 'look').length;
    add('R56 · no trace of the retired R19 turn', !hits.length && !els, hits.length || els ? 'still present: ' + hits.join(', ') + (els ? ' · ' + els + ' banner element(s)' : '') : 'no rotation object, no banner, no dimming rule, none of its words in the code, the styles or the page');
    // 2 · nobody is gated
    const dimRule = /\.ctab\.yes[^{}]*\{[^}]*pointer-events\s*:\s*none/.test(css), openCards = Object.values(DECK).filter(d => this.isOpen(d.c) && d.revealed && !this.mine[d.c.id]), dead = openCards.filter(d => { const y = d.el.querySelector('.ctab.yes'); return y && (getComputedStyle(y).pointerEvents === 'none' || +getComputedStyle(y).opacity < .5); });
    add('R56 · every seat can lock every open call', !dimRule && !dead.length && this.canLock.length === 1, (dimRule ? 'a stylesheet still disables the back button · ' : '') + openCards.length + ' open card(s) on the deck, ' + dead.length + ' with a dead back button · the lock takes a call, never a seat');
    // 3 · the seal holds
    const leaks = []; this.openCalls().forEach(c => {
      ALL.forEach(s => { if (s === ME) return; s.entries.forEach(e => { if (e.call === c && e.t <= UI.t) leaks.push(s.name + ' in the ledger'); }); });
      if (myEntryFor(c, UI.t) || myJudgeFor(c, UI.t)) leaks.push('your decision written early');
      FEED.forEach(f => { if (f.e.call === c) leaks.push('the crawl'); });
      Object.values(INTENT.by).forEach(sig => { if (sig.call === c && (this.HIDE_KINDS.includes(sig.kind) || (sig.detail && this.BLANK_KINDS.concat(['sealed']).includes(sig.kind)))) leaks.push('intent ' + sig.kind); });
      if (this.results[c.id]) leaks.push('a reveal before the lock'); });
    const probe = this.dry(); if (probe && probe.visibleWhileHeld) leaks.push('a held entry still counted by the book');
    add('R56 · while a window is open no decision on it is visible', !leaks.length, leaks.length ? 'leaks: ' + [...new Set(leaks)].join(', ') : this.openCalls().length + ' window(s) open now, nothing of any seat\'s decision in the ledgers, the crawl or the intent pipeline' + (probe ? ' · dry run on a copy of ' + probe.seat + ': the held back vanished from the book and came back at the lock' : ''));
    // 4 · one price
    let bad = []; res.filter(r => !r.void).forEach(r => { ALL.forEach(s => s.entries.forEach(e => { if (e.call && e.call.id === r.call && e.kind === 'back' && (e.t !== r.lockT || e.lockPx !== r.px)) bad.push(s.name); }));
      ME.entries.forEach(e => { if (e.call && e.call.id === r.call && e.kind === 'back' && e.fills) { const inst = SP.instrumentOf(e.call), slip = RULES.slipTicks * (inst.tick || 0.25) * (e.call.side === 'LONG' ? 1 : -1); if (Math.abs(e.fills[0].px - slip - r.px) > 1e-6) bad.push('your venue fill'); } }); });
    if (probe && !probe.onePrice) bad.push('the dry run');
    add('R56 · every back on a revealed call fills at one time and one print', !bad.length, bad.length ? 'off the lock print: ' + [...new Set(bad)].join(', ') : res.filter(r => !r.void).length + ' flip(s) this session, every back at its lock time and lock print' + (probe ? ' · dry run: ' + probe.backs + ' back(s) at ' + probe.px : ''));
    // 5 · change until the lock, never after
    const after = this.log.filter(l => (l.kind === 'lock' || l.kind === 'unlock') && this.results[l.call] && l.at > this.results[l.call].lockT), revealedOne = res.length ? res[0] : null;
    let refusedOK = true; if (revealedOne) { const c = CALLS.find(x => x.id === revealedOne.call); if (c) { const had = this.mine[c.id]; const ok = this.lock(c, { verdict: 'pass', conf: .7 }, true); refusedOK = !ok && this.mine[c.id] === had; } }
    const changes = this.log.filter(l => l.kind === 'unlock').length;
    add('R56 · a decision can be changed until the lock and never after', !after.length && refusedOK, changes + ' change(s) made inside windows · ' + (revealedOne ? 'a lock on a flipped call is refused' : 'no call has flipped yet; the lock refuses a closed window by construction'));
    // 6 · the flip counts everyone
    const miscount = res.filter(r => r.tally.back + r.tally.pass !== r.field || r.seats.length !== r.field);
    add('R56 · the flip accounts for every seat, back or pass', !miscount.length, res.length ? res.length + ' flip(s): ' + res.slice(-3).map(r => r.tally.back + ' back · ' + r.tally.pass + ' pass of ' + r.field).join(' | ') : 'no flip yet this session');
    // 7 · a settled call fills nobody
    const vr = res.filter(r => r.void), vbad = vr.filter(r => ALL.some(s => s.entries.some(e => e.call && e.call.id === r.call && e.kind === 'back' && e.t === r.lockT)) || (r.riders && Object.values(r.riders.bySeat).some(x => x.filled > 0)));
    const vp = this.dry(true);
    add('R56 · a call the tape decides inside the window is void for every seat', !vbad.length && (!vp || vp.backs === 0), vr.length + ' void flip(s) this session, none filled' + (vp ? ' · dry run of a void lock: ' + vp.converted + ' back(s) turned into passes' : ''));
    // 8 · riders
    const rbad = []; res.forEach(r => { if (!r.riders) return; Object.values(r.riders.bySeat).forEach(x => { if (x.filled > x.cap + 1e-6 || x.filled > x.want + 1e-6 || (x.verdict !== 'back' && x.filled > 0) || (x.filled > 0 && x.px !== r.px) || Math.abs(x.filled - x.want * x.scale) > 1e-6) rbad.push(r.call); }); });
    const hiddenOK = this.openCalls().every(c => !this.results[c.id]) && !/RODE/.test(Object.values(DECK).filter(d => this.isOpen(d.c)).map(d => d.el.textContent).join(''));
    const rp = RIDERS.dry();
    add('R57 · riders fill at the players\' print, pro-rata under the cap; the split is hidden until the flip', !rbad.length && hiddenOK && rp.ok, (res.length ? res.length + ' flip(s) settled for riders' : 'no flip yet') + ' · dry run: ' + rp.detail + (hiddenOK ? ' · no crowd number on any open window' : ' · A CROWD NUMBER SHOWED EARLY'));
    // 9 · the featured seat
    const f = FIELD(), cnt = {}; for (let i = 0; i < f.length * 6; i++) { const w = FEATURE.of({ seq: i }); if (w) cnt[w.id] = (cnt[w.id] || 0) + 1; } const v = Object.values(cnt), even = !v.length || Math.max.apply(null, v) - Math.min.apply(null, v) <= 1, gates = /FEATURE/.test(this.lock.toString() + this.canLock.toString() + String(consent));
    add('R58 · the featured seat rotates and gates nothing', even && !gates, f.length + ' in the field; over ' + f.length * 6 + ' calls each is featured ' + (v.length ? Math.min.apply(null, v) + '–' + Math.max.apply(null, v) : 0) + ' times · the lock and consent never read it');
    return R; },
  /* a dry run on a copy of one simulated seat: hide its entries on a call it backed, check the book, settle at a lock */
  dry(voidIt){ const src = SEATS.find(s => s.entries.some(e => e.kind === 'back' && e.t <= UI.t && !e.sealed)); if (!src) return null;
    const be = src.entries.find(e => e.kind === 'back' && e.t <= UI.t && !e.sealed), c = be.call, copy = { id: src.id + '~dry', name: src.name, entries: src.entries.map(e => Object.assign({}, e)), curve: [], outAt: null };
    const hs = copy.entries.filter(e => e.call === c && (e.kind === 'judge' || e.kind === 'back' || e.kind === 'pass')).map(e => ({ seat: copy, e, t0: e.t }));
    const before = SP.seatBook(M, copy, UI.t).trades; hs.forEach(h => { h.e.t = Infinity; }); copy.entries.sort((a, b) => a.t - b.t); const hidden = SP.seatBook(M, copy, UI.t).trades;
    const lockT = be.t, px = this.printAt(c, lockT); this.settleSeat(copy, hs, c, lockT, px, voidIt ? 'decided' : null);
    const backs = copy.entries.filter(e => e.call === c && e.kind === 'back'), conv = copy.entries.filter(e => e.call === c && e.kind === 'pass' && e.void).length;
    return { seat: src.name.split(' ')[0], visibleWhileHeld: hidden !== before - 1, onePrice: backs.every(e => e.t === lockT && e.lockPx === px), backs: backs.length, converted: conv, px }; },
};
/* R57 · the audience rides a person. The viewer app is a seam: this is a simulated crowd, picks weighted by the standings,
   dealt when the window opens and read only at the lock. Copies ride at the player's print, pooled, capped at 10× the
   player's own risk, scaled pro-rata above the cap — never first come, first served. */
const RIDERS = { ticket: 25, capX: 10, picks: {},
  deal(c){ const field = FIELD().map(x => x === YOU ? ME : x), rs = standingsLive(UI.t), rank = s => { const r = rs.find(x => x.seat === s); return r ? r.rank : rs.length; };
    const crowd = 240 + 60 * field.length + ((c.seq || 0) * 37) % 180, feat = FEATURE.of(c), w = field.map(s => (1 / rank(s)) + (s === feat ? .35 : 0) + .15), tw = w.reduce((a, b) => a + b, 0) || 1;
    this.picks[c.id] = { crowd, by: field.map((s, i) => ({ seat: s, n: Math.round(crowd * w[i] / tw) })) }; },
  drop(c){ delete this.picks[c.id]; },
  settle(c, R){ const p = this.picks[c.id]; delete this.picks[c.id]; if (!p) return null; const by = {};
    p.by.forEach(x => { const st = R.seats.find(y => y.seat === x.seat.id), back = st && st.verdict === 'back' && !R.void, want = back ? x.n * this.ticket : 0, cap = back ? this.capX * st.risk : 0, filled = Math.min(want, cap), scale = want ? filled / want : 0;
      by[x.seat.id] = { name: x.seat === ME ? 'You' : x.seat.name.split(' ')[0], n: x.n, verdict: st ? st.verdict : 'pass', want, cap, filled, scale, px: filled > 0 ? R.px : null }; });
    return { crowd: p.crowd, ticket: this.ticket, capX: this.capX, bySeat: by }; },
  top(R){ if (!R.riders) return null; const xs = Object.values(R.riders.bySeat).sort((a, b) => b.n - a.n); if (!xs.length) return null; const t = xs[0]; return Object.assign({ pct: Math.round(100 * t.n / Math.max(1, R.riders.crowd)) }, t); },
  line(R, t){ return t.verdict === 'back' ? t.n + ' RIDERS · ' + usd(t.filled) + ' FILLED AT ' + R.px + (t.scale < 1 ? ' · CAPPED, EVERY RIDER AT ' + Math.round(t.scale * 100) + '%' : '') : t.n + ' RIDERS · ' + t.name.toUpperCase() + ' PASSED, SO NOTHING FILLED'; },
  html(R){ if (!R.riders || R.void) return ''; const xs = Object.values(R.riders.bySeat).sort((a, b) => b.n - a.n);
    return '<div class="kvs">' + xs.slice(0, 4).map(x => '<div class="kv"><div class="l">' + sealEsc(x.name.toUpperCase()) + ' · ' + Math.round(100 * x.n / Math.max(1, R.riders.crowd)) + '% RODE</div><div class="v">' + (x.verdict === 'back' ? usd(x.filled) : '—') + '</div></div>').join('') + '</div><p class="note">' + R.riders.crowd + ' viewers rode this call (simulated — the viewer app is a seam). Copies fill at the players\' print, ' + R.px + ', pooled and capped at ' + R.riders.capX + '× the player\'s risk; above the cap every rider is scaled by the same fraction. The split is shown only now, after the flip.</p>'; },
  dry(){ const R = { px: 100, void: null, seats: [{ seat: 'a', verdict: 'back', risk: 200 }, { seat: 'b', verdict: 'back', risk: 5000 }, { seat: 'c', verdict: 'pass', risk: 0 }] };
    const fake = { id: 'dry' }; this.picks.dry = { crowd: 1000, by: [{ seat: { id: 'a', name: 'A' }, n: 600 }, { seat: { id: 'b', name: 'B' }, n: 300 }, { seat: { id: 'c', name: 'C' }, n: 100 }] };
    const r = this.settle(fake, R), a = r.bySeat.a, b = r.bySeat.b, cc = r.bySeat.c;
    const ok = a.filled === 2000 && Math.abs(a.scale - 2000 / 15000) < 1e-9 && b.filled === 7500 && b.scale === 1 && cc.filled === 0 && a.px === 100 && b.px === 100;
    return { ok, detail: '600 riders on a $200 back capped to $2,000 (each at ' + Math.round(a.scale * 100) + '%), 300 on a $5,000 back filled in full, 100 on a pass filled nothing' }; } };
/* R58 · the featured seat: the director's face for the silent window. A camera choice; nothing reads it but the camera. */
const FEATURE = { of(c){ const f = FIELD().map(x => x === YOU ? ME : x).filter(s => !(s.outAt && UI.t >= s.outAt)); return f.length ? f[(c.seq || 0) % f.length] : null; },
  now(){ const w = Object.values(SEAL.win).filter(x => !x.done).sort((a, b) => b.c.born - a.c.born)[0]; return w ? this.of(w.c) : null; } };
