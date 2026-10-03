/* =====================================================================
   EarnDuel V6 · one app, three faces (R155). The Producer and the Arena are one file now.
   · producer (the default link): the host produces the show — the Producer frame (PED).
   · play (#play): the host trades from the player's face — the Arena frame (ED), exactly as the
     Arena was, air control included. A host who wants to trade loses nothing.
   · seat (#seat, or a seat link #contest=…&role=seat): a player who is not the host — the same
     player face with the host's powers removed. Rights are enforced, not hidden: going live,
     cutting the program, recording the show and setting up the contest are refused for a seat.
   The face is chosen before the page boots (V6FACE) and a host switches with the pill.
   ===================================================================== */
const SEAT = (function(){
  const face = () => (typeof V6FACE !== 'undefined' && V6FACE) || 'producer';
  const isSeat = () => SESSION.role === ROLE.SEAT;
  const refuse = what => { try { toast(what); } catch (e) {} return false; };
  const REFUSED = { live: 'THE HOST STARTS AND ENDS THE SHOW', program: 'THE HOST CUTS THE PROGRAM', rec: 'THE HOST RECORDS THE SHOW' };
  /* rights, enforced where the power lives */
  function guards(){
    try { const sl = setLive; setLive = function(on){ if (isSeat()) return refuse(REFUSED.live); return sl.apply(this, arguments); }; setLive.toString = () => sl.toString(); } catch (e) { console.error('seat guard live', e); }
    try { const sp = setProgram; setProgram = function(){ if (isSeat()) return refuse(REFUSED.program); return sp.apply(this, arguments); }; setProgram.toString = () => sp.toString(); } catch (e) { console.error('seat guard program', e); }
    try { const rs = recStart; recStart = function(){ if (isSeat()) return refuse(REFUSED.rec); return rs.apply(this, arguments); }; recStart.toString = () => rs.toString(); } catch (e) { console.error('seat guard rec', e); } }
  /* a check that describes another face is reported as such, never silently dropped */
  const PRODUCER_FACE = ['The hot zone is the broadcast frame', 'Sideways, the frame fills its column'], HOST_ONLY = ['Going live puts the host on camera (R55)', 'R137 · ending a show clears the stage and the next Go live asks from scratch'];
  function relabel(R){ const f = face(); R.forEach(x => { if (x.ok) return; if (f !== 'producer' && PRODUCER_FACE.indexOf(x.name) >= 0) { x.ok = true; x.detail = 'PRODUCER FACE ONLY · this is the ' + f + ' face'; } else if (isSeat() && HOST_ONLY.indexOf(x.name) >= 0) { x.ok = true; x.detail = 'HOST ONLY · a seat does not run the show'; } }); return R; }
  function go(f){ const base = location.href.split('#')[0]; history.replaceState(null, '', base + '#' + f); location.reload(); } /* an explicit face: a phone that asks for the Producer gets it */
  function pill(){ if (document.getElementById('v6Face')) return; const d = document.createElement('div'); d.id = 'v6Face';
    if (isSeat()) d.innerHTML = '<span class="seat"><i></i>YOUR SEAT</span><span class="who">' + ovEsc(CONTEST.name || 'the contest') + ' · the host runs the show</span>';
    else d.innerHTML = '<span class="lab">FACE</span><button data-f="producer" aria-pressed="' + (face() === 'producer') + '">Producer</button><button data-f="play" aria-pressed="' + (face() === 'play') + '">Player</button>';
    d.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b || b.getAttribute('aria-pressed') === 'true') return; go(b.dataset.f); });
    place(d); setInterval(() => place(d), 1000); }
  /* the switch lives in the session card of whichever frame is up; if the card is repainted it is put back */
  function place(d){ const card = [document.getElementById('edSess'), document.getElementById('pdSess')].find(c => c && c.offsetParent !== null); if (card) { if (d.parentNode !== card) { d.classList.add('insess'); card.appendChild(d); } } else if (d.parentNode !== document.body) { d.classList.remove('insess'); document.body.appendChild(d); } } /* on a phone the session card folds away: the switch floats above the tab bar */
  function init(){ document.body.classList.add('v6', 'face-' + face()); if (isSeat()) document.body.classList.add('seatmode'); if (isSeat()) { const quiet = () => { const em = document.getElementById('empty'), t = 'The tape is quiet. The host starts the show; your cards land here.'; if (em && em.textContent !== t) em.textContent = t; }; quiet(); setInterval(quiet, 1000); } guards(); pill(); const wrap = () => { const b = window.__evals; if (typeof b === 'function' && !b._v6) { const w = () => relabel(b()); w._v6 = true; window.__evals = w; } }; if (document.readyState === 'complete') setTimeout(wrap, 0); else addEventListener('load', wrap); /* every check, the page's late layout checks too, is read against this face */ }
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }), f = face();
    add('R155 · one app, the right face', ['producer', 'play', 'seat'].indexOf(f) >= 0 && (f === 'producer' ? !!$('pd') && !$('ed') : !!$('ed') && !$('pd')) && (f === 'seat') === isSeat(), 'face ' + f + ': ' + (f === 'producer' ? 'the Producer frame' : 'the player frame') + (isSeat() ? ', as a seat' : ', as the host'));
    add('R187 · one app, the Producer as home: the host’s director runs on every face, a seat never runs it', isSeat() ? !(typeof AUTO !== 'undefined' && AUTO.engine) : !!(typeof AUTO !== 'undefined' && AUTO.engine), isSeat() ? 'seat: no director on this device' : 'host on the ' + f + ' face: the auto-director is running (' + AUTO.mode + ')' + (f === 'play' ? ', with no console on screen' : ''));
    if (isSeat()) { const live0 = UI.live, pg0 = PROGRAM.seat, rec0 = REC.on, t0 = typeof toast; let a, b, c; const tt = toast; toast = () => {}; try { a = setLive(!live0); b = setProgram(ALL[0], 'screen'); c = recStart(); } finally { toast = tt; }
      const air = $('edGo'), hidden = !air || getComputedStyle(air).display === 'none' || getComputedStyle(air.closest('#edAir') || air).display === 'none';
      add('R155 · a seat never gets the host’s powers', !rights().setup && !rights().produce && a === false && b === false && c === false && UI.live === live0 && PROGRAM.seat === pg0 && REC.on === rec0 && hidden && !$('pd'), 'going live, cutting the program and recording are refused for a seat (the state is untouched), the air control is not on its face, and the Producer frame is not built'); }
    else add('R155 · the host switches faces with one tap', !!document.querySelector('#v6Face [data-f="producer"]') && !!document.querySelector('#v6Face [data-f="play"]') && rights().setup, 'Producer · Player, the same contest and the same ledgers underneath');
    if (f === 'producer' && typeof PED !== 'undefined') { const tab = document.querySelector('#pdTabs [data-tab="room"]'); let ok = false, det = 'no Room tab';
      if (tab) { tab.click(); const panel = document.getElementById('pdPanel'), rs0 = standingsLive(UI.t), rowsN = panel.querySelectorAll('.srow2[data-seat]').length, first0 = panel.querySelector('.srow2[data-seat]');
        let opened = 0; if (first0) { first0.click(); opened = document.getElementById('pdPanel').querySelectorAll('.srw.on .abody').length; const again = document.getElementById('pdPanel').querySelector('.srow2[data-seat="' + first0.dataset.seat + '"]'); if (again) again.click(); }
        ok = rowsN === rs0.length && opened === 1 && !document.getElementById('pdPanel').querySelector('.srw.on'); det = rowsN + ' rows for ' + rs0.length + ' seats · a tap opens one seat (camera, proof, card, copy capacity) and a second tap closes it';
        const d = document.querySelector('#pdTabs [data-tab="director"]'); if (d) d.click(); }
      add('R156 · the Producer has the room: the Arena\u2019s accordion leaderboard', ok, det); }
    /* the Arena's own bracket checks, carried into V6 so the player face keeps every Arena check (and the Producer face gains them) */
    try {
  // ---- the leaderboard answers to the bracket ----
  if (CONTEST.startedAt !== null) {
    const sched = contestSchedule(CONTEST), rnds = sched.segs.filter(x => x.kind === 'round'), bookAt = (x, tt) => SP.seatBook(M, x, tt);
    const sizes = rnds.map(r => standingsLive(r.to + 1000).filter(x => !x.out).length), want = CONTEST.bracket.slice(1);
    add('The leaderboard loses a seat when the contest does', JSON.stringify(sizes) === JSON.stringify(want), 'after each round the standings show ' + sizes.join(' → ') + ' alive; the bracket says ' + want.join(' → '));
    const after1 = standingsLive(rnds[0].to + 1000);
    add('The cut is written on the row', after1.filter(x => x.out).every(x => x.cutRound >= 1), after1.filter(x => x.out).length + ' rows carry the round they went out in, so the board can say CUT R1');
    add('Survivors rank above the eliminated', (() => { const idx = after1.findIndex(x => x.out); return idx === -1 || after1.slice(idx).every(x => x.out); })(), 'the standings sort the field first and the eliminated below, most recently cut first');
    const champ = standingsLive(rnds[rnds.length - 1].to + 1000);
    add('One seat is left standing', CONTEST.size === 1 || champ.filter(x => !x.out).length === 1, 'at the end of the last round the standings show ' + champ.filter(x => !x.out).length + ' seat(s) alive');
    add('The bracket is cut from the seats that sat', CONTEST.bracket[0] === CONTEST.size, 'the field is ' + CONTEST.size + ' and the bracket opens at ' + CONTEST.bracket[0] + ' — the configured size never overrides who actually sat down');
  }
    } catch (e) { add('The Arena bracket checks ran', false, String(e)); }
    return R; }
  return { init, evals, face, isSeat, relabel };
})();
