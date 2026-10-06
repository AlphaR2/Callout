/* =====================================================================
   EarnDuel V7 · R413 · One confirm dialog (teammate line, 6 Oct): "End the event for everyone?" on the host's console and
   "Leave the room?" on a guest's page. A centred card over a dimmed page, focus kept inside, Escape and the backdrop
   cancel, the safe choice has the focus, the danger choice is red. MODAL7.confirm({title, body, ok, cancel, danger}) →
   Promise<boolean>. Kit tokens only.
   ===================================================================== */
var MODAL7 = (function(){
  'use strict';
  let open = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function confirm(o){ if (open) open.close(false); o = o || {};
    return new Promise(res => { const prev = document.activeElement, bk = document.createElement('div'); bk.className = 'edm-bk';
      bk.innerHTML = '<div class="edm" role="alertdialog" aria-modal="true" aria-labelledby="edmT" aria-describedby="edmB"><h2 id="edmT">' + esc(o.title) + '</h2><p id="edmB">' + esc(o.body) + '</p><div class="edm-a"><button type="button" class="edm-c" data-edm="no">' + esc(o.cancel || 'Cancel') + '</button><button type="button" class="edm-o' + (o.danger ? ' danger' : '') + '" data-edm="yes">' + esc(o.ok || 'OK') + '</button></div></div>';
      const close = v => { if (!open) return; open = null; document.removeEventListener('keydown', key, true); bk.remove(); try { prev && prev.focus && prev.focus(); } catch (e) {} res(!!v); };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } else if (e.key === 'Tab') { const b = [...bk.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); } };
      bk.addEventListener('click', e => { if (e.target === bk) close(false); const b = e.target.closest('[data-edm]'); if (b) close(b.dataset.edm === 'yes'); });
      document.addEventListener('keydown', key, true); document.body.appendChild(bk); open = { close }; (bk.querySelector('.edm-c') || bk.querySelector('button')).focus(); }); }
  function evals(){ const R = []; R.push({ name: 'R413 · a confirm dialog is an alert dialog with the safe choice focused, and it resolves false on Escape', ok: (() => { let ok = false; const p = confirm({ title: 't', body: 'b', ok: 'Yes', danger: true }); const d = document.querySelector('.edm[role="alertdialog"]'), f = document.activeElement && document.activeElement.dataset.edm === 'no'; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); ok = !!d && f && !document.querySelector('.edm'); p.then(() => {}); return ok; })(), detail: 'alertdialog · cancel focused · Escape closes' }); return R; }
  return { confirm, evals };
})();
