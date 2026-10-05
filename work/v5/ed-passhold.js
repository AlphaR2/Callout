/* =====================================================================
   EarnDuel V7 · R296 · A pass opened where its room is not known.
   Until passes travel (Live Rooms, R237), a room and its passes live in the host's browser. A pass link opened in
   another browser used to show V6's default contest ("Thursday Open", a draft, simulated copiers): invented facts on
   screen. Now the head flag PASSHOLD (ed-rec7.js) decides before anything paints, and this screen shows only what the
   link itself carries: the contest id and the pass code. One action: copy them for the host.
   Designed in Figma: Screens · "Pass not in this browser · invitee (R296)" (268:11045).
   R300 · Live Rooms P1 (5 Oct): served over https, the pass asks the room service (GET /v1/invites/:token). Found, it
   shows the room as the room holds it and one action, Take my seat (accept, then join: the host sees it at once); a
   seated pass shows its seat. Unknown or revoked keeps the holding screen and says which. Offline (file://) is R296.
   Figma: Screens · "Pass found · invitee (R300)" (273:11064) and "Pass found · seated (R300)" (273:11083).
   ===================================================================== */
var PASSHOLD7 = (function(){
  const S = { el: null, net: null, room: null, pass: null, why: '' };
  const API = () => /^https?:$/.test(location.protocol) ? '/v1' : null;
  const PLAY = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
  const DOORS = { draft: 'When the host goes live', doors: 'Open now', live: 'The show is live', break: 'The show is live', ended: 'This show has ended', closed: 'This room is closed' };
  function req(method, path){ const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); /* R302: a cold database can take ~6 s to wake */
    return fetch(API() + path, { method, headers: { accept: 'application/json' }, signal: c.signal, credentials: 'same-origin' }).then(r => r.json().then(b => ({ status: r.status, body: b }), () => ({ status: r.status, body: {} }))).finally(() => clearTimeout(t)); }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const on = () => typeof PASSHOLD !== 'undefined' && !!PASSHOLD;
  function html(h){ return '<div class="ph7-in">' +
      '<svg class="ph7-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg>' +
      '<p class="ph7-k">Boarding pass · EarnDuel</p>' +
      '<h1 id="ph7T">This pass opens on the host’s computer for now</h1>' +
      '<p class="ph7-b">The room it belongs to is kept in the host’s browser. Passes reach other phones and computers when Live Rooms launches. Until then, the host can seat you from their console.</p>' +
      '<div class="ph7-card" role="group" aria-label="What this link carries"><p class="ph7-k">What this link carries</p>' +
        '<div class="ph7-row"><span>Contest</span><code>' + esc(h.contest) + '</code></div>' +
        '<div class="ph7-row"><span>Pass</span><code>' + esc(h.pass) + '</code></div>' +
        '<div class="ph7-row"><span>In this browser</span><b>Not found</b></div></div>' +
      '<p class="ph7-n">No contest, seat or numbers are shown until the room is reachable</p>' +
      '<button type="button" class="ph7-btn" data-ph7="copy">Copy pass details for the host</button>' +
      '<p class="ph7-st" role="status" aria-live="polite"></p></div>'; }
  function foundHtml(room, pass){ const seated = ['joined', 'ready'].indexOf(pass.status) >= 0, over = ['ended', 'closed'].indexOf(room.state) >= 0;
    const rows = seated ? [['Room', room.name], ['Seat', pass.seat || '—'], ['Status', pass.status === 'ready' ? 'Ready' : 'Joined']] : [['Room', room.name], ['Format', (PLAY[room.play] || room.play) + ' · ' + room.size + ' traders'], ['Doors', DOORS[room.state] || room.state]];
    return '<div class="ph7-in">' +
      '<svg class="ph7-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg>' +
      '<p class="ph7-k">Boarding pass · EarnDuel</p>' +
      '<h1 id="ph7T">' + (seated ? 'You’re in · seat ' + esc(pass.seat || '') : 'You’re invited to ' + esc(room.name)) + '</h1>' +
      '<p class="ph7-b">' + (seated ? 'The host sees you as joined. Keep this tab open. Your camera and trading from this device join the show in the next Live Rooms phase; until then the host runs your seat at the desk.'
        : over ? 'This show is over, so its seats are closed.' : 'Your seat is reserved. Take it to tell the host you’re in. This link is yours alone, so keep it to yourself.') + '</p>' +
      '<div class="ph7-card" role="group" aria-label="' + (seated ? 'Your seat' : 'Your pass') + '"><p class="ph7-k">' + (seated ? 'Your seat' : 'Your pass') + '</p>' +
        rows.map((r, i) => '<div class="ph7-row"><span>' + r[0] + '</span>' + (i === 2 ? '<b>' + esc(r[1]) + '</b>' : '<code>' + esc(r[1]) + '</code>') + '</div>').join('') + '</div>' +
      '<p class="ph7-n">' + (seated ? 'The host sees this the moment you take your seat' : 'Everything here comes from the room itself (R289)') + '</p>' +
      (seated ? '<button type="button" class="ph7-btn" data-ph7="copyseat">Copy my seat details</button>' : over ? '' : '<button type="button" class="ph7-btn pri" data-ph7="take">Take my seat</button>') +
      '<p class="ph7-st" role="status" aria-live="polite"></p></div>'; }
  function siteHtml(){ return '<div class="ph7-in">' +
      '<svg class="ph7-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg>' +
      '<p class="ph7-k">Boarding pass · EarnDuel</p>' +
      '<h1 id="ph7T">This address opens boarding passes</h1>' +
      '<p class="ph7-b">Open the link in your invitation to see your pass and take your seat. Nothing else lives here.</p>' +
      '<div class="ph7-card" role="group" aria-label="This address"><p class="ph7-k">This address</p>' +
        '<div class="ph7-row"><span>Opens</span><code>Boarding passes</code></div>' +
        '<div class="ph7-row"><span>Needs</span><code>Your invitation link</code></div>' +
        '<div class="ph7-row"><span>Pass in this link</span><b>None</b></div></div>' +
      '<p class="ph7-n">No contest, seat or numbers are shown without a pass</p></div>'; }
  function holdWhy(why){ const b = S.el && S.el.querySelector('.ph7-b'), w = S.el && S.el.querySelector('.ph7-row b');
    if (why === 'revoked') { if (b) b.textContent = 'The host revoked this pass, so it no longer opens a seat. Ask the host for a new one.'; if (w) w.textContent = 'Revoked'; }
    const t1 = S.el && S.el.querySelector('#ph7T');
    if (why === 'unreachable') { if (t1) t1.textContent = 'The room did not answer'; if (b) b.textContent = 'Check your connection and reload this page. If it keeps happening, copy the details below for the host.'; if (w) w.textContent = 'No answer'; return; }
    if (t1) t1.textContent = why === 'revoked' ? 'This pass was revoked' : 'This pass is not known to the room';
    if (why === 'unknown') { if (b) b.textContent = 'The room service does not know this pass. Check the link with the host, or ask for a new pass.'; if (w) w.textContent = 'Not known'; } }
  function paintFound(){ S.el.innerHTML = foundHtml(S.room, S.pass); S.net = 'found'; try { document.title = 'EarnDuel · ' + S.room.name; } catch (e) {} }
  function asking(){ const t1 = S.el.querySelector('#ph7T'), b = S.el.querySelector('.ph7-b'), w = S.el.querySelector('.ph7-row b'), n = S.el.querySelector('.ph7-n');
    if (t1) t1.textContent = 'Finding your pass…'; if (b) b.textContent = 'Asking the room this pass belongs to. This takes a few seconds the first time.'; if (w) w.textContent = 'Looking up'; if (n) n.textContent = 'No contest, seat or numbers are shown until the room answers'; }
  function online(h){ if (!API()) return; S.net = 'asking'; asking(); let tries = 0;
    req('GET', '/invites/' + encodeURIComponent(h.pass)).then(r => {
      if (r.status === 200 && r.body.room && r.body.room.id === h.contest) { S.room = r.body.room; S.pass = r.body.pass; paintFound(); return; }
      S.net = 'held'; S.why = r.status === 410 ? 'revoked' : 'unknown'; holdWhy(S.why);
    }, () => { if (++tries < 3) { setTimeout(() => online2(), 1500); return; } S.net = 'offline'; holdWhy('unreachable'); });
    function online2(){ req('GET', '/invites/' + encodeURIComponent(h.pass)).then(r => { if (r.status === 200 && r.body.room && r.body.room.id === h.contest) { S.room = r.body.room; S.pass = r.body.pass; paintFound(); return; } S.net = 'held'; S.why = r.status === 410 ? 'revoked' : 'unknown'; holdWhy(S.why); }, () => { if (++tries < 3) { setTimeout(online2, 2500); return; } S.net = 'offline'; holdWhy('unreachable'); }); } }
  function take(btn){ const h = PASSHOLD, st = S.el.querySelector('.ph7-st'); btn.disabled = true; btn.textContent = 'Taking your seat…';
    req('POST', '/invites/' + encodeURIComponent(h.pass) + '/accept').then(a => a.status === 200 ? req('POST', '/invites/' + encodeURIComponent(h.pass) + '/join') : a).then(j => {
      if (j.status !== 200) throw new Error((j.body.error && j.body.error.message) || 'the room refused');
      S.pass = j.body.pass; try { sessionStorage.setItem('ed.seat.' + h.contest, j.body.seatToken); } catch (e) {} paintFound();
    }).catch(e => { btn.disabled = false; btn.textContent = 'Take my seat'; st.textContent = 'Could not take the seat: ' + (e && e.message || 'no connection') + '. Try again.'; }); }
  function details(h){ return 'EarnDuel boarding pass · contest ' + h.contest + ' · pass ' + h.pass + ' · opened in a browser that does not have this room'; }
  function show(){ const h = PASSHOLD; if (S.el) return;
    S.el = document.createElement('main'); S.el.id = 'v7PassHold'; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-modal', 'true'); S.el.setAttribute('aria-labelledby', 'ph7T');
    S.el.innerHTML = h.site ? siteHtml() : html(h); document.body.appendChild(S.el); if (!h.site) online(h);
    Array.from(document.body.children).forEach(n => { if (n !== S.el) { try { n.inert = true; n.setAttribute('aria-hidden', 'true'); } catch (e) {} } });
    S.el.addEventListener('click', e => { const tk = e.target.closest('[data-ph7=take]'); if (tk) { take(tk); return; }
      const cs = e.target.closest('[data-ph7=copyseat]'); if (cs) { const st = S.el.querySelector('.ph7-st'), txt = 'EarnDuel · ' + S.room.name + ' · seat ' + (S.pass.seat || '') + ' · ' + S.pass.status; try { navigator.clipboard.writeText(txt).then(() => { st.textContent = 'Copied.'; }, () => { st.textContent = txt; }); } catch (x) { st.textContent = txt; } return; }
      const b = e.target.closest('[data-ph7=copy]'); if (!b) return; const st = S.el.querySelector('.ph7-st'), txt = details(h);
      const ok = () => { st.textContent = 'Copied. Send it to the host.'; }, fail = () => { st.textContent = txt; };
      try { navigator.clipboard.writeText(txt).then(ok, fail); } catch (x) { fail(); } });
    try { document.title = 'EarnDuel · boarding pass'; } catch (e) {} }
  /* R301: a new link pasted into the same tab only changes the #, which does not reload: re-read it so the right pass shows */
  function init(){ if (on()) { show(); addEventListener('hashchange', () => { try { location.reload(); } catch (e) {} }); } }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    if (on()) { const r = S.el && S.el.getBoundingClientRect(), t = S.el ? S.el.textContent : '';
      add('R296 · a pass whose room is not in this browser shows the holding screen, full window', !!r && r.width >= innerWidth - 1 && r.height >= innerHeight - 1, r ? Math.round(r.width) + '×' + Math.round(r.height) : 'not shown');
      if (PASSHOLD.site) add('R301 · the pass site without a pass shows only that it opens passes (no console, no contest)', /This address opens boarding passes/.test(t) && !/Thursday Open/.test(t), 'pass site');
      else if (S.net === 'found') add('R300 · a pass the room service knows shows that room’s name and nothing invented', t.includes(S.room.name) && !/Thursday Open/.test(t), S.room.name + ' · ' + S.pass.status);
      else add('R296 · it shows only what the link carries: the contest id and the pass code', t.includes(PASSHOLD.contest) && t.includes(PASSHOLD.pass), PASSHOLD.contest + ' · ' + PASSHOLD.pass);
      const others = Array.from(document.body.children).filter(n => n !== S.el && n.nodeType === 1 && getComputedStyle(n).visibility !== 'hidden' && n.getClientRects().length);
      add('R296 · nothing else on the page is visible behind it (no default contest, seat or numbers)', !others.length, others.length ? others.slice(0, 3).map(n => n.id || n.tagName).join(', ') : 'everything else hidden and inert'); }
    else add('R296 · no holding screen without a pass link to an unknown room', !document.getElementById('v7PassHold'), location.hash.slice(0, 40) || 'no hash');
    return R; }
  return { init, evals, details, _S: S, get state(){ return S.net; } };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PASSHOLD7.init()); else PASSHOLD7.init(); }
