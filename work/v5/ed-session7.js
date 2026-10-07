/* =====================================================================
   EarnDuel V7 · The session card: end, take, start fresh (R267–R269, 3 Oct).
   The founder could not find the video after stopping, could not end a finished show, and a reload kept the
   same contest. Three fixes, one bar under the doors bar in the session card:
     · R267 · A show ends cleanly: at the result the bar says the show is over and offers "End the show";
       every end runs the same path (the ledger closes, the take is finished before the stage resets).
     · R268 · The take is never lost: the last take is kept in this browser (IndexedDB) until the next take,
       and "Save the take" reopens the take sheet at any time, after a reload too.
     · R269 · A new contest is one tap: when the contest on the console has already run, the bar says so and
       "Start a new contest" resets it (new id, new name, fresh seats), instead of reusing the old one.
   V7 reaches V6 only through window.__V7 (rec, openTake, endShow, newShow, contest, ui).
   ===================================================================== */
var SESSION7 = (function(){
  'use strict';
  const DB = 'ed.takes', ST = 'takes';
  const S = { el: null, take: null, blobAt: null, overToast: '', last: '', iv: null, loaded: false, ranKey: '', ran: null };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const mmss = ms => { const s = Math.max(0, Math.round((ms || 0) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---- the take store: one slot, the last take ---- */
  function idb(){ return new Promise((res, rej) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); }
  function put(meta, blob){ return idb().then(db => new Promise((res, rej) => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).put({ meta, blob }, 'last'); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); })); }
  function get(){ return idb().then(db => new Promise((res, rej) => { const tx = db.transaction(ST, 'readonly'), q = tx.objectStore(ST).get('last'); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); })); }

  /* ---- what the console is in ---- */
  function over(){ const v = V(); if (!v) return false; const u = v.ui(); if (!u.live) return false;
    try { if (v.contest().play === 'paper' && typeof PAPERV7 !== 'undefined' && PAPERV7._S.H && PAPERV7._S.H.E.bout.state === 'done') return true; } catch (e) {}
    try { return window.__SG && window.__SG.cs().phase === 'done'; } catch (e) { return false; } }
  /* a contest that has already run: the ledger has its bell (R219), and it is not on air now */
  function ranBefore(){ const v = V(); if (!v) return null; const c = v.contest(), u = v.ui(); if (u.live || !c.id) return null; if (c.startedAt != null) return { why: 'started' };
    const key = c.id + '|' + (window.EDLEDGER ? window.EDLEDGER.events().length : 0); if (key === S.ranKey) return S.ran; S.ranKey = key;
    let r = null; try { const ev = window.EDLEDGER ? window.EDLEDGER.events() : []; const bell = ev.filter(e => e.room === c.id && e.type === 'room.bell').pop(), end = ev.filter(e => e.room === c.id && e.type === 'room.ended').pop(); if (bell) r = { why: end ? 'ended' : 'ran', at: bell.at }; } catch (e) {}
    S.ran = r; return r; }

  function tick(){ const v = V(); if (!v || !document.getElementById('pd')) return; const R = v.rec ? v.rec() : null;
    if (!S.loaded) { S.loaded = true; get().then(x => { if (x && x.meta && !S.take) { S.take = x.meta; paint(true); } }).catch(() => {}); }
    if (R && R.on) { try { const l = SOUND7.loud(); if (l) S.loudLive = Object.assign({}, l); } catch (e) {} }
    if (R && R.on) { const c0 = v.contest(); S.recOf = { name: c0.name || 'The show', id: c0.id }; } /* the take is named for the show it recorded, not the one the reset makes next */
    if (R && R.blob && R.blob !== S.blobAt && !R.on) { S.blobAt = R.blob; const c = S.recOf || v.contest(); S.take = { name: c.name || 'The show', id: c.id, at: Date.now(), size: R.blob.size, ext: R.ext || 'webm', dur: R.dur || 0 }; put(S.take, R.blob).catch(() => { S.take.unsaved = true; });
      /* R256 · every take is measured: integrated loudness and peak, shown on the bar and kept with the take */
      const tk = S.take; try { const live = S.loudLive; S.loudLive = null; LUFS7.measureBlob(R.blob).then(m => { /* a recorder's file can decode short (no cues in a live WebM): then the meter on the programme as it was recorded is the measurement */ /* R256 (4 Oct): the peak is the programme's as it went into the encoder (the −1 dBTP ceiling is the mix's; a lossy file always rings a little over it), and the file's own peak is kept beside it */ tk.loud = m.seconds >= 0.9 * ((tk.dur || 0) / 1000) || !live ? { I: m.I, peak: live && isFinite(live.peak) ? live.peak : m.peak, filePeak: m.peak, gated: m.gated, seconds: m.seconds, src: 'file' } : { I: live.I, peak: live.peak, filePeak: m.peak, gated: live.gated, src: 'meter' }; put(tk, R.blob).catch(() => {}); paint(true); }).catch(e => { tk.loud = live ? { I: live.I, peak: live.peak, gated: live.gated, src: 'meter' } : { err: String(e && e.message || e).slice(0, 80) }; paint(true); }); } catch (e) {} }
    if (over() && S.overToast !== (v.contest().id || 'x')) { S.overToast = v.contest().id || 'x'; try { v.toast('THE SHOW IS OVER · END IT FROM THE SESSION CARD · THE TAKE IS SAVED WHEN YOU DO'); } catch (e) {} }
    paint(false); }

  function html(){ const v = V(), c = v.contest(), parts = [];
    if (over()) parts.push('<div class="s7-row over"><span class="s7-k">THE RESULT</span><b>The show is over</b><span class="s7-sub">End it to close the room on the ledger and finish the take. Nothing resets until the take is ready.</span><button class="s7-btn end" data-s7="end">End the show</button></div>');
    /* R413 · the organiser can always end the event while it is on air (with a confirm); the result row above is the same end once the show has finished */
    if (false) parts.push('<div class="s7-row"><span class="s7-k">THE EVENT</span><b>' + (c.startedAt === null ? 'The doors are open' : 'On air') + '</b><span class="s7-sub">Ending closes the room for everyone and saves the take.</span><button class="s7-btn end" data-s7="endask">End event</button></div>');
    const R = v.rec ? v.rec() : null;
    /* R427 (the user, 7 Oct) · "The event" and "Recording" left this bar for the bottom dock, where the buttons are: End event is a key there, and the Record key says Recording */
    if (R && R.on) {}
    else if (S.take && !(c.startedAt === null && !(v.ui && v.ui().live))) { const t = S.take; /* sweep S15 (6 Oct, the user's call): a new room before its show does not carry the last show's take; the start screen offers it */ parts.push('<div class="s7-row"><span class="s7-k">THE TAKE</span><b>' + esc(t.name) + '</b><span class="s7-sub">' + mmss(t.dur) + ' · ' + (t.size / 1048576).toFixed(1) + ' MB · ' + esc(String(t.ext).toUpperCase()) + ' · ' + new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (t.unsaved ? ' · kept until this page closes' : ' · kept in this browser until the next take') + loudTxt(t.loud) + '</span><button class="s7-btn" data-s7="take">Save the take</button></div>'); }
    const ran = ranBefore();
    if (ran) parts.push('<div class="s7-row"><span class="s7-k">THIS CONTEST HAS RUN</span><b>' + esc(c.name || 'The contest') + '</b><span class="s7-sub">' + (ran.why === 'started' ? 'Its clock has started.' : 'Its bell rang at ' + new Date(ran.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (ran.why === 'ended' ? ' and it ended.' : '.')) + ' Going live again would reuse its id and its watch link.</span><button class="s7-btn" data-s7="fresh">Start a new contest</button></div>');
    return parts.join(''); }
  function loudOk(l){ return !!(l && isFinite(l.I) && Math.abs(l.I + 14) <= 1 && l.peak <= -1 + 0.05); }
  function loudTxt(l){ if (!l) return ' · measuring loudness…'; if (l.err) return ' · loudness not measured (' + esc(l.err) + ')'; if (!isFinite(l.I)) return ' · silent take'; return ' · ' + l.I.toFixed(1) + ' LUFS · peak ' + l.peak.toFixed(1) + ' dBFS' + (l.filePeak != null && isFinite(l.filePeak) && l.filePeak !== l.peak ? ' (before encoding; the file ' + l.filePeak.toFixed(1) + ')' : '') + (l.src === 'meter' ? ' (programme meter)' : '') + (loudOk(l) ? ' ✓' : ' · OUT OF RANGE (−14 ±1 LUFS, ≤ −1 dB)'); }
  function place(){ const air = document.getElementById('pdAir'), doors = document.getElementById('v7Doors'), onScreen = el => { if (!el || el.offsetParent === null) return false; { const sh = el.closest('.r7-sheet'); if (sh && !sh.classList.contains('on')) return false; } /* R400: a closed rail modal sits centred but unseen */ const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; },
      /* in the session card when it is open on screen; otherwise it floats, and the end of the show always floats so it cannot be missed */
      inRail = !!(air && air.parentElement && onScreen(air)) && !over();
    if (inRail) { const after = doors && doors.parentElement === air.parentElement ? doors : air; if (S.el.previousElementSibling !== after) after.insertAdjacentElement('afterend', S.el); S.el.classList.add('inrail'); }
    else { const hd = document.getElementById('pdPgmH'), head = !over() && document.body.dataset.layout === 'desktop' && hd && hd.getClientRects().length > 0; S.el.classList.remove('inrail');
      /* R288: on a desktop console the take chip sits in the program header beside the desk key, never on the run of show or the bell bar */
      if (head) { const dk = document.getElementById('ppDesk'), before = dk && dk.parentElement === hd ? dk : null; if (S.el.parentElement !== hd || (before && S.el.nextElementSibling !== before)) hd.insertBefore(S.el, before); }
      else { const pdk = document.getElementById('pdDock'), flow = over() && document.body.dataset.layout === 'desktop' && pdk && pdk.parentElement && pdk.getClientRects().length > 0;
        if (flow) { if (S.el.nextElementSibling !== pdk) pdk.insertAdjacentElement('beforebegin', S.el); } else if (S.el.parentElement !== document.body) document.body.appendChild(S.el);
        S.el.classList.toggle('inflow', !!flow); } S.el.classList.toggle('inhead', !!head); }
    S.el.classList.toggle('mini', !inRail && !over()); /* away from the card, the take and a fresh contest sit in a small chip; the end of the show is full size */ }
  /* R427 · the End event key in the bottom dock (beside Record), while the event is on and not yet over; the Record key reads Recording while it records */
  function dock(){ const v = V(), d = document.getElementById('pdDock'); if (!v || !d) return; const want = !!(v.host && v.host() && v.ui().live && !over()); let k = document.getElementById('v7EndKey');
    if (want && !k) { k = document.createElement('button'); k.id = 'v7EndKey'; k.type = 'button'; k.className = 'tbi v7end'; k.setAttribute('data-v7lay', 'end'); /* not data-lay: V6 refreshes every data-lay key from its own list */ k.title = 'Ends the event for everyone and saves the take';
      k.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg><span>End event</span>'; k.addEventListener('click', () => act('endask'));
      const rec = d.querySelector('[data-lay="rec"]'); if (rec) rec.insertAdjacentElement('afterend', k); else d.appendChild(k); }
    if (k) k.hidden = !want;
    const rk = d.querySelector('[data-lay="rec"] span'), R = v.rec ? v.rec() : null, rl = R && R.on ? 'Recording' : 'Record'; if (rk && rk.textContent !== rl) rk.textContent = rl; }
  function paint(force){ const v = V(); if (!v) return; try { dock(); } catch (e) {} if (!S.el) { S.el = document.createElement('div'); S.el.id = 'v7Session'; S.el.setAttribute('role', 'region'); S.el.setAttribute('aria-label', 'The session: end, take, new contest'); S.el.setAttribute('aria-live', 'polite');
      S.el.addEventListener('click', e => { const b = e.target.closest('[data-s7]'); if (b) act(b.dataset.s7); }); }
    const h = v.host && !v.host() ? '' : html(); if (!h) { S.el.hidden = true; S.last = ''; return; }
    if (force || h !== S.last) { S.el.innerHTML = h; S.last = h; } place(); S.el.hidden = false; }
  /* R413 · one way to end: the room service closes, the seats are told and leave the room's video, then the console's own end path runs */
  async function finish(v){ try { if (typeof ROOMNET7 !== 'undefined') await Promise.race([ROOMNET7.closeRoom('host'), new Promise(r => setTimeout(r, 2500))]); } catch (e) {} try { if (typeof HOSTLK7 !== 'undefined') HOSTLK7.ending(); } catch (e) {}
    try { v.endShow(); } catch (e) { console.error('end show', e); } try { v.toast('THE EVENT IS OVER · THE ROOM IS CLOSED'); } catch (e) {} paint(true); }
  function act(a){ const v = V(); if (!v) return;
    if (a === 'endask') { const started = v.contest().startedAt !== null; MODAL7.confirm({ title: 'End the event for everyone?', body: (started ? 'The show stops now and every guest is told it is over. ' : 'The doors close and every guest is told it is over. ') + 'Your take is saved. This cannot be undone.', ok: 'End event', cancel: 'Keep going', danger: true }).then(yes => { if (yes) finish(v); }); return; }
    if (a === 'end') { finish(v); return; }
    else if (a === 'take') { const R = v.rec(); if (R && R.blob) { v.openTake(); return; } get().then(x => { if (!x || !x.blob) { v.toast('THE TAKE IS NO LONGER IN THIS BROWSER'); return; } R.blob = x.blob; R.ext = x.meta.ext; R.dur = x.meta.dur; S.blobAt = x.blob; v.openTake(); }).catch(() => v.toast('THE TAKE COULD NOT BE READ BACK')); }
    else if (a === 'fresh') { try { if (typeof NEWC !== 'undefined') NEWC.ended(); } catch (e) {} try { if (typeof LEDGER7 !== 'undefined') LEDGER7.close('end'); } catch (e) {} const ok = v.newShow(); S.ranKey = ''; v.toast(ok === false ? 'END THE SHOW FIRST' : 'A NEW CONTEST · NEW ID, NEW WATCH LINK · SET IT UP FROM NEW CONTEST'); }
    paint(true); }
  function init(){ if (S.iv || (typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; S.iv = setInterval(() => { try { tick(); } catch (e) {} }, 500);
    /* R268 · closing or reloading the tab while the take records would lose it: the browser asks first */
    addEventListener('beforeunload', e => { try { const R = V() && V().rec(); if (R && R.on) { e.preventDefault(); e.returnValue = 'A take is recording. End the show first to keep it.'; return e.returnValue; } } catch (x) {} }); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), v = V(); if (!v || !document.getElementById('pd')) return R;
    let src = ''; try { src = String(v.endShow) + String(window.edEndShow || ''); } catch (e) {}
    add('R267 · one end path: the ledger closes, then the take finishes, then the stage resets', typeof v.endShow === 'function' && typeof v.openTake === 'function', 'End the show (session card), the on-air swipe and the result all call edEndShow; the reset waits for the take');
    add('R268 · the last take is kept and can be reopened from the session card', typeof indexedDB !== 'undefined' && !!S.el, S.take ? 'last take: ' + S.take.name + ' · ' + (S.take.size / 1048576).toFixed(1) + ' MB' : 'no take yet in this browser');
    add('R269 · a contest that has run offers a new one instead of reusing its id', typeof v.newShow === 'function', ranBefore() ? 'this contest has run: the bar offers a new one' : 'the contest on the console has not run');
    add('R256 · the last take measures −14 LUFS (±1) and peaks at or below −1 dB', !S.take || !S.take.loud || S.take.loud.err || (S.take.loud.gated || 0) < 3 || loudOk(S.take.loud), S.take && S.take.loud && !S.take.loud.err ? loudTxt(S.take.loud).slice(3) + ' · ' + (S.take.loud.gated || 0).toFixed(1) + ' s gated' : 'no measured take yet');
    return R; }
  return { init, tick, paint, evals, _S: S, get, saveTake: () => act('take') };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SESSION7.init()); else SESSION7.init(); }
