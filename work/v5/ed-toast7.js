/* =====================================================================
   EarnDuel V7 · R412 · One notification component for the whole app (teammate line, 6 Oct).
   V6's toast was one line of text in one fixed spot, under every sheet (the Passes page covered it: "Copy link" worked and
   said nothing). Now every toast(msg) in V6 and V7 comes here: a card above every page and sheet, with a tone (done ·
   heads-up · problem) read from the message (or passed), a sentence-case message (V6 writes them in capitals), a timer
   that waits for the reader (longer for longer messages, paused while the pointer is on it), stacking (three at most,
   the same message twice is one), a close button, and the right live-region role (alert for a problem, status
   otherwise). Phones put it at the bottom, above the thumb; desktops at the top centre.
   ===================================================================== */
var TOAST7 = (function(){
  'use strict';
  const S = { el: null, items: [], seq: 0 };
  const BAD = /\b(COULD NOT|CANNOT|CAN NOT|NOT (?:REACHABLE|GRANTED|SHARED|CLOSED|FREE|SET|FOUND)|FAILED|REFUSED|BLOCKED|NO SEAT|NO REHEARSAL|NOBODY|ERROR|REVOKED|STARTED: |LOCKED|ONLY THE HOST|TOO |INVALID)\b/i;
  const OK = /\b(COPIED|SENT|SAVED|LET IN|IS IN\b|JOINED|READY|CREATED|CLOSED|OPEN|ON AIR|DONE|LINK COPIED|UNMUTED|MUTED)\b/i;
  const tone = (m, t) => t === 'ok' || t === 'bad' || t === 'info' ? t : BAD.test(m) ? 'bad' : OK.test(m) ? 'ok' : 'info';
  /* V6 writes in capitals: first part as a sentence, later parts (names, usually) kept short and capitalised */
  function nice(m){ m = String(m == null ? '' : m).trim(); if (!m || m !== m.toUpperCase() || !/[A-Z]{3}/.test(m)) return m;
    const parts = m.split(/\s+·\s+/), sent = s => { s = s.toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }, title = s => s.toLowerCase().replace(/(^|[\s(\-'’])([a-z])/g, (x, a, c) => a + c.toUpperCase());
    return parts.map((p, i) => i === 0 || p.split(/\s+/).length > 3 ? sent(p) : title(p)).join(' · '); }
  const ICON = { ok: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', bad: '<path d="M10 5.5v5.5M10 14.2v.1"/>', info: '<path d="M10 9v5M10 6v.1"/>' };
  function ensure(){ if (S.el) return S.el; const el = document.createElement('div'); el.id = 'edToasts'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Notifications'); document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-tx]'); if (b) drop(+b.dataset.tx); }); S.el = el; return el; }
  function drop(id){ const i = S.items.findIndex(x => x.id === id); if (i < 0) return; const it = S.items[i]; clearTimeout(it.t); S.items.splice(i, 1); it.node.classList.add('out'); setTimeout(() => it.node.remove(), 200); }
  function arm(it){ clearTimeout(it.t); it.t = setTimeout(() => drop(it.id), it.ms); }
  function show(msg, t, ms){ if (typeof document === 'undefined' || !document.body) return; const text = nice(msg); if (!text) return; const el = ensure(), tn = tone(String(msg), t);
    (S.log || (S.log = [])).push({ at: Date.now(), text, tone: tn }); if (S.log.length > 40) S.log.shift(); /* the last notifications, for the checks (read only) */
    const same = S.items.find(x => x.text === text); if (same) { arm(same); same.node.classList.remove('bump'); void same.node.offsetWidth; same.node.classList.add('bump'); return; }
    const it = { id: ++S.seq, text, ms: ms || Math.min(9000, Math.max(2600, 1400 + text.length * 55)) };
    const n = document.createElement('div'); n.className = 'edt'; n.dataset.tone = tn; n.setAttribute('role', tn === 'bad' ? 'alert' : 'status');
    n.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (tn === 'info' ? '<circle cx="10" cy="10" r="7.2"/>' : tn === 'bad' ? '<path d="M10 3.2l7.2 12.6H2.8z"/>' : '<circle cx="10" cy="10" r="7.2"/>') + ICON[tn] + '</svg><span></span><button type="button" data-tx="' + it.id + '" aria-label="Dismiss">×</button><i style="animation-duration:' + it.ms + 'ms"></i>';
    n.querySelector('span').textContent = text; it.node = n;
    n.addEventListener('pointerenter', () => { clearTimeout(it.t); n.classList.add('hold'); }); n.addEventListener('pointerleave', () => { n.classList.remove('hold'); arm(it); });
    el.appendChild(n); S.items.push(it); while (S.items.length > 3) drop(S.items[0].id); arm(it); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    add('R412 · a notification shows above every page and sheet, and V6’s capitals read as a sentence', nice('PASS SENT · ADA OBI') === 'Pass sent · Ada Obi' && nice('Already fine') === 'Already fine' && tone('COULD NOT COPY') === 'bad' && tone('LINK COPIED') === 'ok' && tone('ANYTHING ELSE') === 'info', nice('PASS SENT · ADA OBI'));
    return R; }
  return { show, evals, nice, _S: S };
})();
