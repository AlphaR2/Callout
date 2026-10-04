/* =====================================================================
   EarnDuel V7 · R296 · A pass opened where its room is not known.
   Until passes travel (Live Rooms, R237), a room and its passes live in the host's browser. A pass link opened in
   another browser used to show V6's default contest ("Thursday Open", a draft, simulated copiers): invented facts on
   screen. Now the head flag PASSHOLD (ed-rec7.js) decides before anything paints, and this screen shows only what the
   link itself carries: the contest id and the pass code. One action: copy them for the host.
   Designed in Figma: Screens · "Pass not in this browser · invitee (R296)" (268:11045).
   ===================================================================== */
var PASSHOLD7 = (function(){
  const S = { el: null };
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
  function details(h){ return 'EarnDuel boarding pass · contest ' + h.contest + ' · pass ' + h.pass + ' · opened in a browser that does not have this room'; }
  function show(){ const h = PASSHOLD; if (S.el) return;
    S.el = document.createElement('main'); S.el.id = 'v7PassHold'; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-modal', 'true'); S.el.setAttribute('aria-labelledby', 'ph7T');
    S.el.innerHTML = html(h); document.body.appendChild(S.el);
    Array.from(document.body.children).forEach(n => { if (n !== S.el) { try { n.inert = true; n.setAttribute('aria-hidden', 'true'); } catch (e) {} } });
    S.el.addEventListener('click', e => { const b = e.target.closest('[data-ph7=copy]'); if (!b) return; const st = S.el.querySelector('.ph7-st'), txt = details(h);
      const ok = () => { st.textContent = 'Copied. Send it to the host.'; }, fail = () => { st.textContent = txt; };
      try { navigator.clipboard.writeText(txt).then(ok, fail); } catch (x) { fail(); } });
    try { document.title = 'EarnDuel · boarding pass'; } catch (e) {} }
  function init(){ if (on()) show(); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    if (on()) { const r = S.el && S.el.getBoundingClientRect(), t = S.el ? S.el.textContent : '';
      add('R296 · a pass whose room is not in this browser shows the holding screen, full window', !!r && r.width >= innerWidth - 1 && r.height >= innerHeight - 1, r ? Math.round(r.width) + '×' + Math.round(r.height) : 'not shown');
      add('R296 · it shows only what the link carries: the contest id and the pass code', t.includes(PASSHOLD.contest) && t.includes(PASSHOLD.pass), PASSHOLD.contest + ' · ' + PASSHOLD.pass);
      const others = Array.from(document.body.children).filter(n => n !== S.el && n.nodeType === 1 && getComputedStyle(n).visibility !== 'hidden' && n.getClientRects().length);
      add('R296 · nothing else on the page is visible behind it (no default contest, seat or numbers)', !others.length, others.length ? others.slice(0, 3).map(n => n.id || n.tagName).join(', ') : 'everything else hidden and inert'); }
    else add('R296 · no holding screen without a pass link to an unknown room', !document.getElementById('v7PassHold'), location.hash.slice(0, 40) || 'no hash');
    return R; }
  return { init, evals, details, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PASSHOLD7.init()); else PASSHOLD7.init(); }
