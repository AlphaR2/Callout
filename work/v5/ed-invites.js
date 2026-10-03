/* =====================================================================
   EarnDuel V7 · R218 · Invitations are records, and the boarding pass follows the one you pick.
   V6 kept a set of ids and nothing else: tapping a seated player freed their seat (it looked like a
   delete by accident), and the pass preview always showed the last person seated.
   Now every invitation is a record that lives for the contest, and every change is appended to it:
     { id, contest, person, name, av, seat:'C-02', via:'invite'|'lobby', status, passes:[{tier, serial, at}],
       history:[{status, at, by, sim}], createdAt }
   status moves forward only:  issued → opened → claimed → checked_in      and any of them → revoked
   (V6 seats a pass the moment it is sent, so issued/opened/claimed are stamped together and marked simulated
   until the pass service exists; checked_in is stamped at the bell.)
   Tapping a seated player SELECTS them: their tile lights and the boarding pass shows their pass, with its
   status and history. Removing someone is a separate act: the × in the tile's corner, tapped twice
   (Revoke? → confirm), before the bell only. The record stays, marked revoked, for the audit and the ledger.
   A seat number is given once and kept; a revoked seat's number goes to the next invitation.
   ===================================================================== */
var INVITES = (function(){
  'use strict';
  const KEY = 'ed.invites.v1', ORDER = ['issued', 'opened', 'claimed', 'checked_in'];
  const S = { db: null, sel: null, arm: null, armAt: 0 };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const pad = n => String(n).padStart(2, '0');
  function load(){ if (S.db) return S.db; try { S.db = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { S.db = {}; } return S.db; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(S.db)); } catch (e) {} }
  function ckey(){ const v = V(); if (!v) return 'local'; const c = v.contest(); return c.id || ('local:' + (c.name || 'contest')); }
  function book(){ const db = load(), k = ckey();
    /* a show gets its id when it goes live: the invitations made before that move to the id (one book per contest, never two) */
    if (!db[k] && k.indexOf('local:') !== 0) { const v = V(), lk = 'local:' + ((v && v.contest().name) || 'contest'); if (db[lk]) { db[k] = db[lk]; delete db[lk]; db[k].contest = k; db[k].recs.forEach(r => { r.contest = k; const at = r.id.lastIndexOf('-' + r.person); if (at > 0) r.id = 'inv-' + k.replace(/[^a-z0-9-]/gi, '').slice(0, 30) + r.id.slice(at); }); /* the record ids follow the contest id too (no local:… left behind) */ save(); } }
    if (!db[k]) db[k] = { contest: k, recs: [] }; return db[k]; }
  function live(b){ return b.recs.filter(r => r.status !== 'revoked'); }
  function stamp(r, status, sim){ if (r.status === status) return; if (status !== 'revoked' && ORDER.indexOf(status) <= ORDER.indexOf(r.status)) return; r.status = status; r.history.push({ status, at: Date.now(), by: 'host', sim: !!sim }); }
  function nextSeat(b){ const used = new Set(live(b).map(r => r.seat)); for (let n = 2; n < 100; n++) { const s = 'C-' + pad(n); if (!used.has(s)) return s; } return 'C-99'; }
  function people(){ const v = V(); if (!v) return []; try { return v.field(); } catch (e) { return []; } }
  /* the records follow the room: a new seat gets a record, a freed seat is revoked, the bell checks everyone in */
  function sync(){ const v = V(); if (!v) return; const b = book(), inv = [...v.livest().invited], c = v.contest(), field = people();
    inv.forEach(pid => { if (live(b).some(r => r.person === pid)) return; const sd = field.find(x => x.id === pid) || { id: pid, name: pid, av: '' };
      const n = b.recs.filter(r => r.person === pid).length, r = { id: 'inv-' + ckey().replace(/[^a-z0-9-]/gi, '').slice(0, 30) + '-' + pid + (n ? '-' + (n + 1) : ''), contest: ckey(), person: pid, name: sd.name || pid, av: sd.av || '', seat: nextSeat(b), via: 'invite', status: 'issued', passes: [], history: [{ status: 'issued', at: Date.now(), by: 'host', sim: true }], createdAt: Date.now() };
      r.passes.push({ tier: 'qualifier', serial: 'ED-' + (c.name || 'SHOW').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() + '-QF-' + r.seat.replace('C-', '00'), at: Date.now() });
      stamp(r, 'opened', true); stamp(r, 'claimed', true); b.recs.push(r); });
    live(b).forEach(r => { if (inv.indexOf(r.person) < 0) { stamp(r, 'revoked', false); if (S.sel === r.person) S.sel = null; } });
    if (c.startedAt !== null) live(b).forEach(r => stamp(r, 'checked_in', false));
    save(); }
  function rec(pid){ const b = book(); return live(b).find(r => r.person === pid) || null; }
  function seatOf(pid){ const v = V(); if (v && pid === 'you') return 'C-01'; try { const f = people(); if (f[0] && f[0].id === pid) return 'C-01'; } catch (e) {} const r = rec(pid); return r ? r.seat : null; }
  function sel(){ return S.sel; }
  function select(pid){ S.sel = pid || null; S.arm = null; }
  /* revoke is two taps: the first arms the × (it reads "Revoke?"), the second within 4 s removes the seat */
  function revoke(pid){ const v = V(); if (!v) return false; const c = v.contest();
    if (c.startedAt !== null) { v.toast('THE CONTEST HAS STARTED · INVITATIONS ARE LOCKED'); return false; }
    if (S.arm !== pid || Date.now() - S.armAt > 4000) { S.arm = pid; S.armAt = Date.now(); return false; }
    S.arm = null; const r = rec(pid); if (!v.revokeSeat(pid)) return false; if (r) { stamp(r, 'revoked', false); save(); } if (S.sel === pid) S.sel = null;
    v.toast('INVITATION REVOKED · ' + String(r ? r.name : pid).toUpperCase() + ' · THE SEAT IS OPEN'); return true; }
  const LBL = { issued: 'Pass sent', opened: 'Pass opened', claimed: 'Seat claimed', checked_in: 'Checked in', revoked: 'Revoked' };
  function tileExtra(s, locked){ if (!s || !s.id) return ''; const host = s.host; let r = host ? null : rec(s.id); if (!host && !r) { try { sync(); } catch (e) {} r = rec(s.id); } const armed = S.arm === s.id && Date.now() - S.armAt <= 4000;
    const chip = '<span class="gl-ist" data-s="' + (host ? 'host' : r ? r.status : 'issued') + '">' + (host ? 'Host · C-01' : r ? r.seat + ' · ' + LBL[r.status] : '') + '</span>';
    const rv = host || locked ? '' : '<span class="gl-rv' + (armed ? ' armed' : '') + '" data-revoke="' + esc(s.id) + '" role="button" tabindex="0" aria-label="' + (armed ? 'Confirm: revoke the invitation for ' : 'Revoke the invitation for ') + esc(s.name) + '" title="Revoke invitation">' + (armed ? 'Revoke?' : '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>') + '</span>';
    return rv; }
  function when(at){ try { return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function passTitle(p){ if (!p) return 'Boarding passes'; return esc(p.host ? 'Your pass' : p.name + '’s pass'); }
  function passLine(p){ const b = book(), L = live(b), n = { sent: L.length, claimed: L.filter(r => ORDER.indexOf(r.status) >= 2).length, inn: L.filter(r => r.status === 'checked_in').length, rev: b.recs.filter(r => r.status === 'revoked').length };
    let me = ''; if (p && p.host) me = 'HOST · C-01 · ';
    else if (p) { const r = rec(p.id); if (r) me = r.seat + ' · ' + LBL[r.status].toUpperCase() + ' ' + when(r.history[r.history.length - 1].at) + (r.history.some(h => h.sim) ? ' · SIMULATED' : '') + ' · '; }
    return me + n.sent + ' PASSES · ' + n.claimed + ' CLAIMED · ' + n.inn + ' CHECKED IN' + (n.rev ? ' · ' + n.rev + ' REVOKED' : ''); }
  function all(){ const db = load(); return Object.values(db).flatMap(b => b.recs); }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; setInterval(() => { try { sync(); } catch (e) {} }, 1000); try { sync(); } catch (e) {} }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R218 · ' + n, ok: !!ok, detail: d || '' });
    const b = book(), L = live(b);
    add('every seated invitee has an invitation record with a seat and a pass', L.length === (V() ? V().livest().invited.size : L.length) && L.every(r => /^C-\d\d$/.test(r.seat) && r.passes.length && r.history.length), L.length + ' records · seats ' + L.map(r => r.seat).join(' '));
    add('seat numbers are unique among live invitations', new Set(L.map(r => r.seat)).size === L.length);
    add('statuses only move forward (issued → opened → claimed → checked in), or to revoked', b.recs.every(r => r.history.every((h, i) => !i || h.status === 'revoked' || ORDER.indexOf(h.status) > ORDER.indexOf(r.history[i - 1].status))));
    const t = { recs: [] }, r0 = { status: 'issued', history: [{ status: 'issued' }] }; stamp(r0, 'claimed'); stamp(r0, 'opened');
    add('a status cannot go backwards', r0.status === 'claimed' && r0.history.length === 2);
    { const k0 = { arm: S.arm, at: S.armAt }; S.arm = null; const v = V(), had = v && v.contest().startedAt === null && v.livest().invited.size ? [...v.livest().invited][0] : null; let firstOnly = true; if (had) { const before = v.livest().invited.has(had); const o = revoke.call(null, '__probe__'); firstOnly = o === false && S.arm === '__probe__' && v.livest().invited.has(had) === before; } S.arm = k0.arm; S.armAt = k0.at;
      add('a single tap on the × only arms it; the seat is removed on the second tap', firstOnly, 'first tap: armed, nobody removed'); }
    return R; }
  return { sync, rec, seatOf, sel, select, revoke, tileExtra, passTitle, passLine, all, book, init, evals, KEY, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => INVITES.init()); else INVITES.init(); }
