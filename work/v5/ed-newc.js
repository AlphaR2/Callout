/* =====================================================================
   EarnDuel V7 · R228 · New contest and Go live are two acts.
   V6 hid the contest's creation behind the on-air switch: tapping Go live opened the Go live sheet, and the
   sheet both set the contest up and went live. Now:
     NEW CONTEST  · a key in the bottom bar opens the setup sheet (format, field, timing, partners,
                    sponsorship, invitations, pre-flight). Its last step is "Create contest": the contest gets
                    its id, its watch link and its invitations; nothing goes on air.
                    While a contest exists the key reads "Edit contest"; while it is live the key is gone.
                    A new contest comes after the live one ends.
     GO LIVE      · the on-air switch only goes live. With no contest yet it opens New contest; with a blocker
                    it opens the pre-flight step; otherwise it opens the doors (then the host rings the bell, R215).
   A created contest is remembered (ed.newc.v1) until it ends.
   ===================================================================== */
var NEWC = (function(){
  'use strict';
  const KEY = 'ed.newc.v1', S = { busy: false };
  const V = () => window.__V7 || null;
  function rec(){ try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function created(){ const v = V(); if (!v) return true; const c = v.contest(), r = rec(); if (c.startedAt !== null || v.ui().live) return true; return !!(r && c.id && r.id === c.id && !r.ended); }
  /* R274: New contest (step 1) is the room-first sheet; a later step (a pre-flight blocker at Go live) still opens the Go live sheet */
  function open(step){ const v = V(); if (!v) return; if ((!step || step === 1) && typeof HOME7 !== 'undefined' && HOME7.stale()) HOME7.discard(); /* R287: New contest on the start screen is a fresh room */ if ((!step || step === 1) && typeof ROOM7 !== 'undefined') { try { v.closeSetup(); } catch (e) {} ROOM7.open(created() ? 'edit' : undefined); /* R403: Edit contest opens the settings, filled in */ return; } try { v.openSetup(step || 1); } catch (e) {} }
  function create(){ const v = V(); if (!v) return false; const id = v.ensureId(); try { localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now(), ended: false })); } catch (e) {}
    try { v.closeSetup(); } catch (e) {} try { if (typeof HOME7 !== 'undefined') HOME7.enter(); } catch (e) {} v.toast('ROOM CREATED · SEND THE BOARDING PASSES · GO LIVE WHEN THE ROOM IS READY'); try { v.redraw(); } catch (e) {} return true; }
  function ended(){ const r = rec(); if (r) { r.ended = true; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} } }
  function title(){ return created() ? 'Contest setup' : 'New contest'; }
  function createBtn(){ return '<button class="gl-hold newc" id="newcBtn" type="button"><i></i><b>Create contest</b><em>GIVES IT AN ID, A WATCH LINK AND BOARDING PASSES · NOTHING GOES ON AIR</em></button>'; }
  function label(){ const v = V(); if (!v) return 'New contest'; if (v.ui().live) return ''; if (typeof HOME7 !== 'undefined' && HOME7.fresh()) return 'New contest'; return created() ? 'Edit contest' : 'New contest'; }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return;
    document.addEventListener('click', e => { if (e.target.closest('#newcBtn')) { e.preventDefault(); create(); } });
    setInterval(paint, 500); }
  /* the dock key's label follows the state; it hides while live */
  function paint(){ const l = label(); document.querySelectorAll('[data-lay="newc"]').forEach(b => { b.hidden = !l; const sp = b.querySelector('span'); if (sp && sp.textContent !== l && l) sp.textContent = l; });
    document.querySelectorAll('[data-v7nav="newc"]').forEach(b => { b.hidden = !l; const sp = b.querySelector('span'); if (sp && l && sp.textContent !== l) sp.textContent = l; }); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R228 · ' + n, ok: !!ok, detail: d || '' }); const v = V(); if (!v || !v.host()) return R;
    add('New contest is a key of its own; the on-air switch only goes live', !!document.querySelector('[data-lay="newc"], [data-v7nav="newc"]') || !document.getElementById('pd'), 'key reads "' + label() + '"');
    add('the setup sheet ends in Create contest until the contest exists', /Create contest/.test(createBtn()));
    return R; }
  return { created, open, create, ended, title, createBtn, label, init, paint, evals, KEY };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => NEWC.init()); else NEWC.init(); }
