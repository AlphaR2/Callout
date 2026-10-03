/* =====================================================================
   EarnDuel V7 · R230 · The phone is the desktop, stacked.
   A host on a phone now opens the console (not the old desk). In portrait, while the director is on Auto or
   Assist: the program on top, then the session card (on-air switch, the bell, the face switch, the watch link,
   My seat, the test seat), and a short bottom bar (New contest, Camera, Screen, Record, More). The manual deck
   (graphics deck, alert queue, quick chips, the old tab bar) appears only in Manual, as on the desktop.
   ===================================================================== */
var PHONE7 = (function(){
  'use strict';
  const S = { stack: null, nav: null, home: null };
  const portrait = () => document.body.classList.contains('pd') && (document.body.dataset.layout === 'portrait' || innerWidth <= 760);
  const ico = { newc: '<path d="M10 4.5V15.5M4.5 10H15.5"/>', cam: '<rect x="3" y="6" width="10" height="8" rx="1.5"/><path d="M13 9l4-2v6l-4-2"/>', screen: '<rect x="3" y="4.5" width="14" height="9" rx="1.2"/><path d="M7.5 16.5h5M10 13.5v3"/>', rec: '<circle cx="10" cy="10" r="5.5"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/>', set: '<path d="M4 6h12M4 10h12M4 14h12"/><circle cx="8" cy="6" r="1.6"/><circle cx="12.5" cy="10" r="1.6"/><circle cx="7" cy="14" r="1.6"/>' };
  const items = [['newc', 'New contest'], ['cam', 'Camera'], ['screen', 'Screen'], ['rec', 'Record'], ['set', 'More']];
  function nav(){ if (S.nav) return S.nav; const n = document.createElement('nav'); n.id = 'v7Nav'; n.setAttribute('aria-label', 'Console');
    n.innerHTML = items.map(([k, l]) => '<button data-v7nav="' + k + '"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ico[k] + '</svg><span>' + l + '</span></button>').join('');
    n.addEventListener('click', e => { const b = e.target.closest('[data-v7nav]'); if (!b) return; const k = b.dataset.v7nav;
      if (k === 'newc') { if (typeof NEWC !== 'undefined') NEWC.open(1); return; }
      const d = document.querySelector('#pdDock [data-lay="' + k + '"]'); if (d) d.click(); });
    document.body.appendChild(n); S.nav = n; return n; }
  function tick(){ const pd = document.getElementById('pd'); if (!pd) return; document.body.classList.toggle('v7-sheet', !!document.querySelector('.sheet.on')); const sess = document.getElementById('pdSess'); if (!sess) return;
    if (!S.home) S.home = { parent: sess.parentElement, next: sess.nextElementSibling };
    const on = portrait(); const railOn = typeof RAIL7 !== 'undefined' && RAIL7.isOn && RAIL7.isOn();
    document.body.classList.toggle('v7-phone', on);
    /* R231 · on the rail the session card lives in the Show sheet: the phone no longer stacks it */
    if (on && railOn) { nav(); S.nav.querySelectorAll('[data-v7nav]').forEach(b => { const d = document.querySelector('#pdDock [data-lay="' + b.dataset.v7nav + '"]'); if (d) b.classList.toggle('on', d.classList.contains('on')); }); return; }
    if (railOn) return;
    if (on) { if (!S.stack) { S.stack = document.createElement('div'); S.stack.id = 'v7Stack'; } const prog = document.getElementById('pdProg') || document.getElementById('pdRow');
      if (prog && S.stack.previousElementSibling !== prog) prog.insertAdjacentElement('afterend', S.stack);
      if (sess.parentElement !== S.stack) S.stack.appendChild(sess); nav();
      /* the dock's live state shows on the phone bar */
      S.nav.querySelectorAll('[data-v7nav]').forEach(b => { const d = document.querySelector('#pdDock [data-lay="' + b.dataset.v7nav + '"]'); if (d) b.classList.toggle('on', d.classList.contains('on')); }); }
    else if (sess.parentElement !== S.home.parent) { S.home.parent.insertBefore(sess, S.home.next && S.home.next.parentElement === S.home.parent ? S.home.next : S.home.parent.firstChild); } }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; setInterval(() => { try { tick(); } catch (e) { console.error('phone7', e); } }, 400); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R230 · ' + n, ok: !!ok, detail: d || '' }); if (!document.getElementById('pd')) return R;
    if (portrait() && !(typeof RAIL7 !== 'undefined' && RAIL7.isOn && RAIL7.isOn())) { const s = document.getElementById('pdSess'), r = s && s.getBoundingClientRect(); add('on a phone the session card (the bell, My seat, the watch link) is on screen', !!r && r.left >= 0 && r.right <= innerWidth + 1, r ? Math.round(r.left) + ' px from the left' : 'no card'); }
    return R; }
  return { tick, init, evals, portrait };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PHONE7.init()); else PHONE7.init(); }
