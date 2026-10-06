/* =====================================================================
   EarnDuel V7 · R274–R277 · New contest, room first (approved 3 Oct, "Go").
   Like starting a meeting: make the room, share its link, hand out boarding passes, watch people join, go live.
     1 · THE ROOM     · a name (required) and the drum (R279: FORMAT, VENUE beside Venues, FIELD, PRE-SHOW, ROUND,
                        BREAK, the same drum as the Go live sheet), the run of show it builds (pre-show, rounds and
                        breaks), when (now or a time), sponsorship, and the preview monitor. The field is fixed once
                        the room exists (R276); the rest of the drum stays open until the bell. One tap: "Create the room".
     2 · THE PASSES   · one boarding pass per invitee: a name (required), a contact (optional). While the name is
                        typed, the pass is drawn as it will be sent (R280: the show kit's boarding pass, wallet pass
                        and email, from the same artwork). Each pass has
                        its own token and moves forward only: sent → opened → accepted → joined → ready (R275).
                        The room shows "joined n of N"; invites close when the room is full (R276).
     3 · GO LIVE      · one line for the timing (now, or a time) and one line for sponsorship (optional),
                        the preview card, and the on-air switch (R277).
   Shelved: the open lobby and qualifiers. Removed from this flow: markets and house rules (house defaults).
   Data, kept per room in this browser (ed.rooms.v1) until the Live Rooms server exists:
     Room   { id, name, play, size, timing:{mode:'now'|'at', at}, sponsor, createdAt, host, links:{seat, watch}, passes:[Pass] }
     Pass   { id, token, name, contact, seat, person, status, history:[{status, at, sim}], createdAt }
     Seat   the room's seats are C-01 (the host) to C-0N; a pass takes a seat number when its holder joins (R218).
   Until passes travel, "joined" is rehearsed: the host can seat a pass on one of the rehearsal traders, marked SIMULATED.
   ===================================================================== */
var ROOM7 = (function(){
  'use strict';
  const KEY = 'ed.rooms.v1', ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'];
  const LBL = { sent: 'Sent', opened: 'Opened', accepted: 'Accepted', joined: 'Joined', ready: 'Ready', revoked: 'Revoked' };
  const S = { el: null, view: 'create', draft: null, db: null, arm: null, armAt: 0, err: '', last: '', pv: 'pass', thumbs: {}, sentAt: 0, tab: '', many: false, bulk: '', q: '', f: 'all', sb: null, sbWhy: '', cards: {}, pvOpen: false };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const pad = n => String(n).padStart(2, '0');
  function load(){ if (S.db) return S.db; try { S.db = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { S.db = {}; } return S.db; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(S.db)); } catch (e) {} }
  function token(){ const a = new Uint8Array(9); try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 9; i++) a[i] = Math.random() * 256 | 0; } return Array.from(a, b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); }
  function traders(v){ try { return v.traders ? v.traders() : []; } catch (e) { return []; } } /* until the people directory exists, the passes can go to the rehearsal traders */
  function base(){ return location.href.split('#')[0]; }
  function cur(){ const v = V(); if (!v) return null; const c = v.contest(); return c.id ? load()[c.id] || null : null; }
  function live(r){ return r.passes.filter(p => p.status !== 'revoked'); }
  const hostSeat = r => r && r.role === 'host' ? 0 : 1; /* R407: the host takes seat C-01 only when they play */
  function full(r){ return hostSeat(r) + live(r).length >= r.size; }
  function joined(r){ return hostSeat(r) + live(r).filter(p => ORDER.indexOf(p.status) >= 3).length; }
  function stamp(p, status, sim){ if (p.status === status) return false; if (status !== 'revoked' && ORDER.indexOf(status) <= ORDER.indexOf(p.status)) return false; if (p.status === 'revoked') return false; p.status = status; p.history.push({ status, at: Date.now(), sim: !!sim }); return true; }
  /* R300: online, a pass's link carries the room service's room id and token, and exists only once the service has it */
  function roomLink(r){ return r.net ? base() + '#contest=' + r.net.id + '&role=seat' : r.links.seat; } /* R300: online, the room service's id */
  function passLink(r, p){ if (typeof ROOMNET7 !== 'undefined' && ROOMNET7.on()) return p.net && r.net ? (ROOMNET7.inviteBase() || base()) + '#contest=' + r.net.id + '&role=seat&pass=' + p.token : ''; return base() + '#contest=' + r.id + '&role=seat&pass=' + p.token; }
  function draft(){ if (!S.draft) { let k = null; try { k = typeof ROUTE7 !== 'undefined' ? ROUTE7.get('newc.draft') : null; } catch (e) {} S.draft = Object.assign({ name: '', mode: 'now', at: '', sponsor: '', role: 'play' }, k || {}); } return S.draft; } /* R405: a half-typed New contest survives a refresh */
  const keepDraft = () => { try { if (S.view === 'create' && typeof ROUTE7 !== 'undefined') ROUTE7.keep('newc.draft', S.draft); } catch (e) {} };
  const GLx = () => { try { return window.__V3.GL(); } catch (e) { return null; } };
  const kit = () => { try { return V().kit(); } catch (e) { return null; } };

  /* ---- 1 · the room ---- */
  function createRoom(){ const v = V(), d = draft(); if (!v) return false; const name = d.name.trim();
    if (!name) { S.err = 'The room needs a name.'; paint(true); return false; }
    if (d.mode === 'at' && !/^\d\d:\d\d$/.test(d.at)) { S.err = 'Pick a time, or choose Now.'; paint(true); return false; }
    const c0 = v.contest(); v.setCfg({ name }); if (c0.play === 'reveal') { try { v.setPlay('floor'); } catch (e) {} }
    /* R415 · a Venues contest names a venue that is ready; the host runs it and does not trade on it (the players hold the venue accounts).
       R421: Paper is always EarnDuel's own Paper engine (the guests' terminals connect to the host over LiveKit), never a venue. */
    if (v.contest().play === 'canvas') { let vid = d.vsel || (partners()[0] || {}).id; const vn = (typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : []).find(x => x.id === vid); if (!vn || vn.status !== 'ready') { S.err = vn && vn.note ? vn.name + ' is not ready yet: ' + vn.note : 'Choose a venue that is ready.'; paint(true); return false; } try { v.setCfg({ venue: vid }); } catch (e) {} d.role = 'host'; }
    if (v.contest().play === 'canvas') { let vid = null; try { vid = (v.venueNow() || {}).id; } catch (e) {} const vn = (typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : []).find(x => x.id === vid); if (!vn || vn.status !== 'ready') { S.err = vn && vn.note ? vn.name + ' is not ready yet: ' + vn.note : 'Choose a venue that is ready.'; paint(true); return false; } d.role = 'host'; }
    try { NEWC.create(); } catch (e) { v.ensureId(); }
    /* the Go live sheet's first question (what are you streaming?) is answered by the room; its start follows the timing */
    try { const GS = window.__V3.GL().state; GS.asked = true; GS.start = d.mode === 'at' ? 'scheduled' : 'instant'; } catch (e) {}
    const c = v.contest(), r = { id: c.id, name, play: c.play || 'floor', size: c.size, timing: { mode: d.mode, at: d.mode === 'at' ? atMs(d.at) : null }, sponsor: d.sponsor.trim() || null, role: d.role === 'host' ? 'host' : 'play', venue: c.play === 'canvas' ? (() => { try { return (v.venueNow() || {}).id || null; } catch (e) { return null; } })() : null, createdAt: c.createdAt || Date.now(), host: c.host || 'you', links: { seat: base() + '#contest=' + c.id + '&role=seat', watch: '' }, passes: [] };
    try { r.links.watch = WATCH7.link(); } catch (e) {}
    load()[r.id] = r; save(); S.err = ''; S.view = 'passes'; S.draft = null; paint(true); return r; }
  function atMs(hhmm){ const [h, m] = hhmm.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() < Date.now() - 60000) d.setDate(d.getDate() + 1); return d.getTime(); }

  /* ---- 2 · the passes ---- */
  function invite(name, contact, person){ const r = cur(), v = V(); if (!r || !v) return null; name = String(name || '').trim();
    if (v.contest().startedAt !== null) { S.err = 'The contest has started: passes are locked.'; return null; }
    if (!name) { S.err = 'A pass needs a name.'; return null; }
    if (full(r)) { S.err = 'The room is full: invites are closed.'; return null; }
    const p = { id: 'pass-' + r.id + '-' + (r.passes.length + 1), token: token(), name, contact: String(contact || '').trim() || null, seat: null, person: person || null, status: 'sent', history: [{ status: 'sent', at: Date.now(), sim: false }], createdAt: Date.now() };
    r.passes.push(p); save(); S.err = ''; return p; }
  function revoke(id){ const r = cur(), v = V(); if (!r || !v) return false; const p = r.passes.find(x => x.id === id); if (!p || p.status === 'revoked') return false;
    if (v.contest().startedAt !== null) { v.toast('THE CONTEST HAS STARTED · PASSES ARE LOCKED'); return false; }
    if (S.arm !== id || Date.now() - S.armAt > 4000) { S.arm = id; S.armAt = Date.now(); paint(true); return false; }
    S.arm = null; if (p.person && p.stand) { try { v.renameSeat(p.person, null); } catch (e) {} } if (p.person && v.livest().invited.has(p.person)) v.revokeSeat(p.person); stamp(p, 'revoked'); p.seat = null; save(); v.toast('PASS REVOKED · ' + p.name.toUpperCase() + ' · THE SEAT IS OPEN'); paint(true); return true; }
  /* rehearsal: the pass is opened, accepted and its holder joins on a free rehearsal seat (marked simulated) */
  function simJoin(id){ const r = cur(), v = V(); if (!r || !v) return false; const p = r.passes.find(x => x.id === id); if (!p || p.status === 'revoked') return false;
    let pid = p.person && !v.livest().invited.has(p.person) && v.seat(p.person) ? p.person : null;
    if (!pid && !(p.person && v.livest().invited.has(p.person))) { const taken = new Set(r.passes.filter(x => x.person && x.status !== 'revoked').map(x => x.person)); for (const d of traders(v)) { if (!d.id || taken.has(d.id) || v.livest().invited.has(d.id)) continue; if (v.seat(d.id)) { pid = d.id; break; } } }
    const own = pid ? (traders(v).find(d => d.id === pid) || {}).name : null, stood = !!pid && own !== p.name; /* R293: a stand-in seat for someone else */
    if (pid) p.person = pid; if (!p.person || !v.livest().invited.has(p.person)) { p.person = pid || null; v.toast('NO REHEARSAL SEAT IS FREE'); paint(true); return false; }
    if (stood) p.stand = true; if (p.stand) { try { v.renameSeat(p.person, p.name); } catch (e) {} }
    stamp(p, 'opened', true); stamp(p, 'accepted', true); stamp(p, 'joined', true); sync(); save(); paint(true); return true; }
  /* R408 · a guest the host let in takes a seat in the show's field. The field's seats are V6's (the rehearsal traders'
     slots), so a real guest stands in one: it carries their name, and their camera and mic come over LiveKit
     (HOSTLK7). Marked real (p.net): never simulated, never "ready" by the doors opening. */
  function seatReal(p){ const v = V(); if (!v || p.person || v.contest().startedAt !== null) return false; const r = cur(); if (!r) return false;
    const taken = new Set(r.passes.filter(x => x.person && x.status !== 'revoked').map(x => x.person));
    for (const d of traders(v)) { if (!d.id || taken.has(d.id) || v.livest().invited.has(d.id)) continue; if (v.seat(d.id)) { p.person = d.id; p.stand = true; try { v.renameSeat(d.id, p.name); } catch (e) {} return true; } }
    if (!p.noSeatToldAt || Date.now() - p.noSeatToldAt > 30000) { p.noSeatToldAt = Date.now(); v.toast('NO SEAT IS FREE IN THE FIELD FOR ' + p.name.toUpperCase()); } return false; }
  /* the passes follow the room: a seated person is joined, a seat checked in at the doors is ready, a freed seat goes back */
  function sync(){ const r = cur(), v = V(); if (!r || !v) return; /* R293: a stand-in keeps the pass holder's name (after a reload too) */ r.passes.forEach(p => { if (p.stand && p.person && p.status !== 'revoked') { try { v.renameSeat(p.person, p.name); } catch (e) {} } }); const inv = v.livest().invited, doors = (() => { try { return DOORS7.isOpen() || v.contest().startedAt !== null; } catch (e) { return false; } })(); let ch = false;
    live(r).forEach(p => { if (p.net && p.left && p.person && v.contest().startedAt === null) { try { v.revokeSeat(p.person); v.renameSeat(p.person, null); } catch (e) {} p.person = null; p.stand = false; ch = true; } /* R413: a guest who leaves before the bell frees their place in the field */
      if (p.net && p.admit && p.admit.state === 'admitted' && !p.person && !p.left) ch = seatReal(p) || ch; /* R408 */
      if (p.person && inv.has(p.person)) { ch = stamp(p, 'opened', true) || ch; ch = stamp(p, 'accepted', true) || ch; ch = stamp(p, 'joined', true) || ch; if (doors && !p.net) ch = stamp(p, 'ready', false) || ch; /* R408: a real guest is ready when their device says so, never because the doors opened */ if (!p.net) { try { const s = INVITES.seatOf(p.person); if (s && s !== p.seat) { p.seat = s; ch = true; } } catch (e) {} } } });
    if (ch) save(); }

  /* ---- 3 · go live ---- */
  function setTiming(mode, at){ const r = cur(); if (!r) return; r.timing = { mode, at: mode === 'at' && at ? atMs(at) : null }; save(); }
  function setSponsor(s){ const r = cur(); if (!r) return; r.sponsor = String(s || '').trim() || null; save(); }
  /* R404 · the host's Go live is an intent that survives the seat check: finishing the check goes on air (see the patch in build_producer7.py) */
  function goLive(){ const v = V(); if (!v) return; close(); S.wantLive = Date.now(); try { if (v.goLive() !== false && v.ui().live) S.wantLive = 0; } catch (e) { console.error('go live', e); } }
  function wantsLive(set){ if (set === false) { S.wantLive = 0; return false; } return !!S.wantLive && Date.now() - S.wantLive < 30 * 60000; }
  function timingLine(r){ if (!r.timing || r.timing.mode === 'now') return 'Now · the doors open when you go live'; const d = new Date(r.timing.at), m = Math.round((r.timing.at - Date.now()) / 60000); return 'At ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + (m > 0 ? ' · in ' + (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min') : ' · now'); }

  /* ---- the sheet ---- */
  function open(view){ const v = V(); if (!v) return; if (v.ui().live) return; ensure(); S.el.hidden = false; S.view = null; nav(cur() ? (view === 'edit' || view === 'golive' ? view : 'passes') : 'create', true); }
  /* R405: the router shows a step for an address (no new address), and hides the page when the address leaves it */
  function show(view){ const v = V(); if (!v || v.ui().live) return; ensure(); S.el.hidden = false; if (S.view !== view) { S.view = null; nav(cur() ? view : 'create', false); } }
  function hide(){ if (S.el) S.el.hidden = true; }
  function has(id){ return !!(id && load()[id]); }
  function close(){ if (!S.el || S.el.hidden) return; S.el.hidden = true; try { if (typeof ROUTE7 !== 'undefined') { const r = cur(); ROUTE7.set(r ? { page: 'console', id: r.id } : { page: 'start' }); } } catch (e) {} }
  function isOpen(){ return !!(S.el && !S.el.hidden); }
  function ensure(){ if (S.el) return; S.el = document.createElement('div'); S.el.id = 'r7Sheet'; S.el.hidden = true; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-modal', 'true'); S.el.setAttribute('aria-label', 'New contest'); document.body.appendChild(S.el);
    S.el.addEventListener('click', onClick); S.el.addEventListener('input', onInput); S.el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.matches('#r7PName, #r7PContact')) { e.preventDefault(); addFromForm(); } if (e.key === 'Enter' && e.target.matches('#r7Name')) { e.preventDefault(); if (S.view === 'edit') saveEdit(); else { const made = createRoom(); if (made) { try { ROUTE7.keep('newc.draft', null); ROUTE7.set({ page: 'passes', id: made.id }, 'replace'); } catch (x) {} } } } }); }
  function seg(k, opts, val){ return '<div class="rm-seg" role="radiogroup">' + opts.map(o => '<button type="button" role="radio" aria-checked="' + (String(o[0]) === String(val)) + '" data-r7set="' + k + '" data-v="' + o[0] + '">' + esc(o[1]) + '</button>').join('') + '</div>'; }
  function playName(p){ return p === 'paper' ? 'PAPER' : p === 'canvas' ? 'VENUES' : 'OPEN FLOOR'; }
  function mount(){ const G = GLx(), v = V(), r = cur(), box = S.el && S.el.querySelector('#rmDrum');
    if (box && G && G.mountDrums && !box.firstChild) G.mountDrums(box, { lock: r ? ['size'] : [], lockWhy: { size: 'THE FIELD IS FIXED ONCE THE ROOM EXISTS · START A NEW CONTEST FOR ANOTHER SIZE' }, changed: k => { const r2 = cur(); if (r2 && k === 'turn') { r2.play = v.contest().play; save(); } if (k === 'turn') { /* R420: the cards follow the format drum (it left Open Floor selected under Paper) */ const was = draft().where; draft().where = null; const w = whereOf(); if ((was === 'venue') !== (w === 'venue')) { paint(true); return; } S.el.querySelectorAll('[data-r7where]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.r7where === w))); } prev(); const h = S.el.querySelector('.rm-h .rm-k'); if (h && r2) h.textContent = hdr(r2); } });
    prev(); passPrev(); }
  function prev(){ const G = GLx(), el = S.el && S.el.querySelector('#rmPrev'); if (!el || !G || !G.previewHTML) return; let ph = G.previewHTML(); try { const c = V().contest(); if (S.view === 'create' && !draft().name.trim() && c.name) ph = ph.split('EARNDUEL · ' + esc(String(c.name).toUpperCase())).join('EARNDUEL · YOUR CONTEST'); } catch (e) {} /* R402: no name typed, no made-up name on the preview */
    el.innerHTML = '<span class="rm-k">PREVIEW · THE OPENING TITLE ON AIR</span>' + ph; }
  /* R280: the pass as it will be sent, redrawn as the name is typed */
  function passPrev(){ const el = S.el && S.el.querySelector('#rmPass'), K = kit(), r = cur(); if (!el || !K || !r) return; const n = S.el.querySelector('#r7PName'), name = n ? n.value : '';
    const seed = 2 + live(r).length; let svg = ''; try { svg = K.renderInvite(S.pv, { name, seed, seat: 'C-' + pad(seed) }); } catch (e) { svg = ''; }
    el.innerHTML = '<div class="rm-pvtabs" role="tablist" aria-label="What they receive">' + [['pass', 'Boarding pass'], ['wallet', 'Wallet pass'], ['email', 'Email']].map(t => '<button role="tab" aria-selected="' + (S.pv === t[0]) + '" data-r7pv="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><div class="rm-pvart ' + S.pv + (name.trim() ? '' : ' ghost') + '">' + svg + '</div><p class="rm-note">' + (name.trim() ? 'This is what ' + esc(name.trim().split(/\s+/)[0]) + ' receives: seat ' + 'C-' + pad(seed) + ' on joining, a link that is theirs alone.' : 'Type a name: the pass is drawn as it will be sent.') + '</p>'; }
  function thumb(r, p, i){ const link = passLink(r, p), sn = p.seat ? parseInt(String(p.seat).slice(2), 10) || 2 + i : 2 + i, key = [p.name, p.seat, link].join('|'); if (S.thumbs[p.id] && S.thumbs[p.id].key === key) return S.thumbs[p.id].svg; const K = kit(); let svg = ''; try { svg = K ? K.renderInvite('pass', { name: p.name, seed: sn, seat: p.seat || 'C-' + pad(sn), token: p.token, link }) : ''; } catch (e) {} S.thumbs[p.id] = { key, svg }; return svg; } /* R412: the card follows the pass's name, seat and link */
  /* R403 (teammate line) · the sheet is four views behind one stepper (1 the room · 2 passes · 3 go live), each with its
     action pinned at its foot. The show is set in one place (step 1; Edit settings reopens it filled in), step 3 shows it
     read-only, and the browser's Back walks back through the steps, then closes the sheet. */
  const fieldLine = n => n === 1 ? 'Solo · just you' : n + ' traders';
  function hdr(r){ const c = V().contest(); return esc(r.name).toUpperCase() + ' · ' + playName(c.play) + ' · ' + (c.size === 1 ? 'SOLO' : c.size + ' TRADERS'); }
  function stepsNav(r){ const at = S.view === 'create' || S.view === 'edit' ? 1 : S.view === 'passes' ? 2 : 3, on = !!r;
    const st = (n, k, lab) => '<button type="button" class="rm-step' + (at === n ? ' cur' : at > n ? ' done' : '') + '" data-r7go="' + k + '"' + (at === n ? ' aria-current="step"' : '') + (on || n === 1 ? '' : ' disabled') + '><i>' + n + '</i><span>' + lab + '</span></button>';
    return '<nav class="rm-stepper" aria-label="Contest steps">' + st(1, r ? 'edit' : 'create', 'The room') + '<b aria-hidden="true"></b>' + st(2, 'passes', 'Passes') + '<b aria-hidden="true"></b>' + st(3, 'golive', 'Go live') + '</nav>'; }
  function head(r, kicker){ return '<header class="rm-h"><div class="rm-hl"><span class="rm-k">' + kicker + '</span>' + stepsNav(r) + '</div><button class="rm-x rm-back" data-r7="close" aria-label="Close">' + (r ? '← Console' : '← Start screen') + '</button></header>'; } /* R405: a page, so the way out says where it goes */
  function side(r, d){ const sp = r && S.view !== 'edit' ? r.sponsor : d && d.sponsor; return '<div class="rm-side"><div id="rmPrev" class="rm-mon"></div>' + (r ? '<span class="rm-pmeta">' + esc(timingLine(r)).toUpperCase() + '</span>' : '') + '<span class="rm-psp">' + (sp ? 'PRESENTED BY ' + esc(sp).toUpperCase() : '') + '</span></div>'; }
  /* R415 · "Where it trades": the first real choice. Paper, Open Floor, or a venue; a venue shows what it is, who funds it and whether it is ready. */
  const WHERE = [['paper', 'Paper', 'Everyone trades paper money. Nothing to link.'], ['floor', 'Open Floor', 'Players trade on their own exchange accounts. Only verified fills count.'], ['venue', 'A venue', 'A partner’s trading app inside the show. The venue holds the account and the funds.']];
  const vcur = () => { try { return (V().venueNow() || {}).id || null; } catch (e) { return null; } };
  /* the card that is on: the draft's own choice, else what the console's format says */
  function whereOf(){ const c = V().contest(), d = draft(); if (d.where) return d.where; const play = c.play === 'reveal' ? 'floor' : c.play; return play === 'canvas' ? 'venue' : play; }
  const devVenues = () => { try { return localStorage.getItem('ed.dev.venues') === '1'; } catch (e) { return false; } };
  /* R421: the paper test venue (the stand-in partner for NectarFi work) is listed only on a developer's browser (localStorage ed.dev.venues = 1) */
  const partners = () => (typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : []).filter(x => !(x.dev || x.paper) || devVenues());
  function whereHtml(r){ const v = V(), c = v.contest(), play = c.play === 'reveal' ? 'floor' : c.play, list = typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : [], cur = list.find(x => x.id === vcur()), lk = typeof ROOMNET7 !== 'undefined' && ROOMNET7.on();
    if (r) return '<div class="rm-f"><span>Where it trades</span><div class="rm-locked"><b>' + esc(play === 'canvas' ? (cur ? cur.name : 'A venue') : play === 'paper' ? 'Paper' : 'Open Floor') + '</b> · ' + (play === 'canvas' ? 'fixed once the room exists: players’ accounts are made there' : 'the format can change until the bell') + '</div></div>';
    const on = whereOf(), d = draft(), vsel = d.vsel || (partners()[0] || {}).id;
    return '<div class="rm-f"><span>Where it trades <i>the first choice: it decides what players set up</i></span><div class="rm-where" role="radiogroup" aria-label="Where it trades">' + WHERE.map(w => '<button type="button" class="rm-wc" role="radio" aria-checked="' + (on === w[0]) + '" data-r7where="' + w[0] + '"><b>' + w[1] + '</b><span>' + (w[0] === 'paper' ? (lk ? 'Everyone trades paper money on EarnDuel’s Paper terminal, from their own computer. Nothing to link, nothing at stake.' : 'EarnDuel’s Paper terminal on this computer: you trade, and rehearsal seats are traded by bots.') : w[2]) + '</span></button>').join('') + '</div>' +
      (on === 'venue' ? '<div class="rm-venues" role="radiogroup" aria-label="Venue">' + partners().map(x => { const ok = x.status === 'ready'; return '<button type="button" class="rm-vc' + (ok ? '' : ' wait') + '" role="radio" aria-checked="' + (x.id === vsel) + '"' + (ok ? '' : ' aria-disabled="true"') + ' data-r7venue="' + esc(x.id) + '"><span class="rm-vm" style="--vc:' + esc((x.brand && x.brand.color) || '#A2A6B0') + '">' + esc((x.brand && x.brand.letter) || x.name.charAt(0)) + '</span><span class="rm-vt"><b>' + esc(x.name) + '</b><span>' + esc(x.blurb || '') + '</span><em>' + esc(x.fundsLine || '') + '</em></span><span class="rm-vs" data-s="' + (ok ? 'ready' : 'wait') + '">' + (ok ? 'Ready' : 'Awaiting partner') + '</span>' + (ok ? '' : '<span class="rm-vn">' + esc(x.note || 'Not connected yet') + '</span>') + '</button>'; }).join('') + '<p class="rm-note">You host a venue contest and do not trade yourself: the players hold the venue accounts. Each player makes theirs in their own setup.</p></div>' : '') +
      (typeof ROOMNET7 !== 'undefined' && !ROOMNET7.on() && on !== 'floor' ? '<p class="rm-note">This page is open from a file, so it cannot reach a venue: Paper runs on this computer with the engine’s traders. Open the app from its address for players on their own devices.</p>' : '') + '</div>'; }
  /* step 1: one form for a new room and for editing it (the field is fixed once the room exists, R276) */
  function htmlCreate(mode){ const d = draft(), r = (mode || S.view) === 'edit' ? cur() : null;
    return head(r, r ? 'CONTEST SETTINGS · ' + esc(r.name).toUpperCase() : 'NEW CONTEST') +
      '<div class="rm-body"><div class="rm-form">' +
      '<label class="rm-f"><span>Name</span><input id="r7Name" maxlength="48" placeholder="Name your contest, e.g. Thursday Open" value="' + esc(d.name) + '" required></label>' +
      whereHtml(r) +
      '<div class="rm-f"><span>The show <i>' + (r ? 'drag, scroll or tap a value; changes apply as you make them' : 'spin a drum, tap a value or use the arrow keys') + '</i></span><div id="rmDrum" class="rm-drum"></div><em>' + (r ? 'The field is fixed now that the room exists. Format, venue and times stay open until the bell.' : 'The field is fixed once the room exists; the format and the times stay open until the bell.') + '</em></div>' +
      (V().contest().play === 'canvas' && !r ? '<div class="rm-f"><span>You in this contest</span><div class="rm-locked"><b>Host only</b> · players hold the venue accounts, so you run the show</div></div>' : '<div class="rm-f"><span>You in this contest</span>' + (r ? '<div class="rm-locked"><b>' + (r.role === 'host' ? 'Host only' : 'Play') + '</b> · fixed once the room exists, like the field</div>' : seg('role', [['play', 'Play · I take a seat'], ['host', 'Host only · I run the show']], d.role || 'play') + '<em>' + ((d.role || 'play') === 'host' ? 'You have no seat and do not trade: every seat in the field is an invitee.' : 'You are seat C-01 and count as one of the field; the others are invitees.') + '</em>') + '</div>') +
      '<div class="rm-f"><span>When</span><div class="rm-line">' + seg('mode', [['now', 'Now'], ['at', 'At a time']], d.mode) + (d.mode === 'at' ? '<input id="r7At" type="time" value="' + esc(d.at) + '" aria-label="Start time">' : '') + '</div></div>' +
      '<label class="rm-f"><span>Sponsorship <i>optional</i></span><input id="r7Sp" maxlength="40" placeholder="Presented by …" value="' + esc(d.sponsor) + '"></label>' +
      (S.err ? '<p class="rm-err" role="alert">' + esc(S.err) + '</p>' : '') +
      '<p class="rm-note">Invite-only. The open lobby and qualifiers are shelved; markets and house rules use the house defaults.</p>' +
      (r ? '<div class="rm-actbar"><button class="rm-go" data-r7="save"' + (d.name.trim() ? '' : ' aria-disabled="true"') + '>Save and continue</button><button class="rm-ghost" data-r7go="passes">Cancel</button><span class="rm-hint">Type a name to save</span><button class="rm-link' + (S.armNew ? ' armed' : '') + '" data-r7="fresh">' + (S.armNew ? 'Close ' + esc(r.name) + ' and its passes?' : 'Start a different contest') + '</button></div>'
         : '<div class="rm-actbar"><button class="rm-go" data-r7="create"' + (d.name.trim() ? '' : ' aria-disabled="true"') + '>Create the room</button><span class="rm-hint">Type a name to create the room</span></div>') + /* R402: the action stays in reach on a short window and says why it waits */
      '</div>' + side(r, d) + '</div>'; }
  /* step 2: the passes, in tabs (R408). Invite (one, or many pasted at once) · Guests (the list: search, filter, copy every link)
     · Door (who has said they are ready: their camera, Accept, Send back with a reason, Accept all). A room of 16 stays usable:
     the list is compact rows, and the pass artwork is drawn only in the Invite tab, not once per row. */
  const initials = n => String(n).trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
  const online = () => typeof ROOMNET7 !== 'undefined' && ROOMNET7.on && ROOMNET7.on();
  const doorOf = p => p.left ? 'left' : p.status === 'ready' && p.net ? ((p.admit && p.admit.state) || 'waiting') : null;
  const waiting = r => live(r).filter(p => doorOf(p) === 'waiting');
  function chipOf(p){ if (p.status === 'revoked') return ['rv', 'Revoked']; const d = doorOf(p); if (d === 'admitted') return ['in', 'In']; if (d === 'waiting') return ['door', 'At the door']; if (d === 'sentback') return ['back', 'Sent back']; if (d === 'left') return ['rv', 'Left']; return [p.status, LBL[p.status]]; }
  const isMailAddr = c => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(String(c || ''));
  /* many at once: one per line or separated by commas/semicolons: "Ada Obi, ada@x.com", "Ada Obi <ada@x.com>", "ada@x.com" or just "Ada Obi" */
  function parseMany(txt){ const out = [];
    String(txt || '').split(/\n|;/).forEach(line => { line = line.trim(); if (!line) return;
      const em = line.match(/^(.*?)[\s,<\t]*([^\s,<>;]+@[^\s,<>;]+\.[^\s,<>;]{2,})>?\s*$/);
      let name = '', contact = '';
      if (em) { contact = em[2]; name = em[1].replace(/[,<>"]/g, ' ').replace(/\s+/g, ' ').trim(); if (!name) name = contact.split('@')[0].replace(/[._+\-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim(); }
      else { const parts = line.split(/\s*,\s*/); name = parts[0].replace(/[<>"]/g, ' ').replace(/\s+/g, ' ').trim(); contact = (parts[1] || '').trim(); }
      name = name.slice(0, 40); if (name) out.push({ name, contact: contact.slice(0, 80) }); });
    return out; }
  const seatsLeft = r => Math.max(0, r.size - hostSeat(r) - live(r).length);
  function slotsHtml(r){ const L = live(r), items = [];
    if (r.role !== 'host') items.push('<li class="rm-sl host" title="You · host"><b>C-01</b><i data-s="in"></i></li>');
    L.forEach(p => { const c = chipOf(p); items.push('<li class="rm-sl" title="' + esc(p.name + ' · ' + c[1]) + '"><b>' + esc(p.seat || '—') + '</b><i data-s="' + c[0] + '"></i></li>'); });
    for (let i = hostSeat(r) + L.length; i < r.size; i++) items.push('<li class="rm-sl empty" title="Open seat"><b>—</b><i></i></li>');
    return '<ul class="rm-slots2" aria-label="Seats">' + items.join('') + '</ul>'; }
  function tabInvite(r, started){ const isFull = full(r), left = seatsLeft(r);
    if (started || isFull) return '<p class="rm-note">' + (started ? 'The contest has started: passes are locked.' : 'The room is full. Revoke a pass to open a seat.') + '</p>';
    const dir = traders(V()).filter(d => d.id && !r.passes.some(p => p.person === d.id && p.status !== 'revoked') && !V().livest().invited.has(d.id)).slice(0, 6);
    const many = S.many ? (() => { const list = parseMany(S.bulk), over = Math.max(0, list.length - left), send = list.slice(0, left);
      return '<label class="rm-f"><span>Paste names and emails <i>one per line · “Name, email” or just an email</i></span><textarea id="r7Bulk" rows="6" placeholder="Ada Obi, ada@example.com\nBen Ruiz <ben@example.com>\nchen@example.com" aria-label="Guests, one per line">' + esc(S.bulk) + '</textarea></label>' +
        '<div class="rm-bulkprev" role="status" aria-live="polite">' + (list.length ? '<b>' + send.length + ' pass' + (send.length === 1 ? '' : 'es') + ' ready to send</b>' + (over ? '<span class="warn">' + over + ' more than the ' + left + ' seat' + (left === 1 ? '' : 's') + ' left: the extra ' + (over === 1 ? 'line is' : 'lines are') + ' left out</span>' : '') + '<ul>' + send.slice(0, 5).map(x => '<li>' + esc(x.name) + (x.contact ? ' <i>' + esc(x.contact) + '</i>' : '') + '</li>').join('') + (send.length > 5 ? '<li class="more">and ' + (send.length - 5) + ' more</li>' : '') + '</ul>' : '<span>' + left + ' seat' + (left === 1 ? '' : 's') + ' left. Paste a list and every guest gets their own pass' + (online() ? ' and, with an email, their own email' : '') + '.</span>') + '</div>' +
        '<div class="rm-row"><button class="rm-go sm" data-r7="bulk"' + (send.length ? '' : ' aria-disabled="true"') + '>' + (send.length ? 'Send ' + send.length + ' pass' + (send.length === 1 ? '' : 'es') : 'Send passes') + '</button></div>'; })()
      : '<div class="rm-inv"><input id="r7PName" maxlength="40" placeholder="Name" aria-label="Invitee name (required)" autocomplete="off"><input id="r7PContact" maxlength="80" placeholder="Email or phone (optional)" aria-label="Contact (optional)" autocomplete="off"><button class="rm-go sm" data-r7="add">Send pass</button></div>';
    return '<div class="rm-modes" role="radiogroup" aria-label="How many"><button role="radio" aria-checked="' + !S.many + '" data-r7="one">One guest</button><button role="radio" aria-checked="' + !!S.many + '" data-r7="many">Many at once</button></div>' + many +
      (S.many ? '' : '<button type="button" class="rm-pvt" data-r7="pvtoggle" aria-expanded="' + !!S.pvOpen + '" aria-controls="rmPass"><span>Preview what they receive</span><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg></button>' + (S.pvOpen ? '<div id="rmPass" class="rm-passprev' + (Date.now() - S.sentAt < 900 ? ' sent' : '') + '"></div>' : '')) + /* R416: the pass preview is a dropdown, closed until you ask */
      (dir.length && !online() ? '<div class="rm-dir"><span>Rehearsal traders</span>' + dir.map(d => '<button data-r7="pick" data-id="' + esc(d.id) + '" data-n="' + esc(d.name || d.id) + '">' + esc(d.name || d.id) + '</button>').join('') + '</div>' : ''); }
  const FILTERS = [['all', 'All'], ['out', 'Not joined'], ['in', 'Joined'], ['door', 'At the door'], ['rv', 'Revoked']];
  function matchF(p, f){ const c = chipOf(p)[0]; return f === 'all' ? p.status !== 'revoked' || true : f === 'rv' ? p.status === 'revoked' : p.status === 'revoked' ? false : f === 'out' ? ORDER.indexOf(p.status) < 3 : f === 'in' ? ORDER.indexOf(p.status) >= 3 : f === 'door' ? c === 'door' : true; }
  function tabGuests(r, started){ const all = r.passes.slice().reverse(), q = S.q.trim().toLowerCase();
    const cnt = f => all.filter(p => matchF(p, f)).length;
    const rows = all.filter(p => matchF(p, S.f) && (!q || (p.name + ' ' + (p.contact || '') + ' ' + (p.seat || '')).toLowerCase().indexOf(q) >= 0)).map(p => { const armed = S.arm === p.id && Date.now() - S.armAt <= 4000, rv = p.status === 'revoked', sim = p.history.some(h => h.sim), c = chipOf(p);
      return '<li class="rm-g' + (rv ? ' rv' : '') + '"><span class="rm-av" aria-hidden="true">' + esc(initials(p.name)) + '</span><div class="rm-gt"><b>' + esc(p.name) + '</b><span>' + (p.seat ? '<code>' + esc(p.seat) + '</code>' : '') + (p.contact ? esc(p.contact) : '<em>no contact</em>') + '</span>' + mailLine(p) + venueLine(r, p) + '</div>' +
        '<span class="rm-chip" data-s="' + c[0] + '">' + esc(c[1]) + '</span>' +
        '<div class="rm-ga">' + (rv ? '' : (sim ? '<span class="rm-sim">PAPER MONEY</span>' : '') + '<button data-r7="copy" data-u="' + esc(passLink(r, p)) + '" title="Copy ' + esc(p.name) + '’s pass link">Copy link</button>' + (ORDER.indexOf(p.status) < 3 && !started && !online() ? '<button data-r7="sim" data-id="' + esc(p.id) + '" title="Rehearsal: seat this pass on a free rehearsal trader">Rehearse join</button>' : '') + (started ? '' : '<button class="rm-rv' + (armed ? ' armed' : '') + '" data-r7="revoke" data-id="' + esc(p.id) + '" aria-label="Revoke ' + esc(p.name) + '’s pass">' + (armed ? 'Revoke?' : '×') + '</button>')) + (rv ? '' : '<button class="rm-chev" data-r7="card" data-id="' + esc(p.id) + '" aria-expanded="' + !!S.cards[p.id] + '" aria-controls="rm-card-' + esc(p.id) + '" aria-label="' + (S.cards[p.id] ? 'Hide' : 'Show') + ' ' + esc(p.name) + '’s boarding pass"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg></button>') + '</div>' + (S.cards[p.id] && !rv ? '<div class="rm-gcard" id="rm-card-' + esc(p.id) + '" role="img" aria-label="' + esc(p.name) + '’s boarding pass">' + (thumb(r, p, r.passes.indexOf(p)) || '<span>The pass is drawn once the room has it</span>') + '</div>' : '') + '</li>'; }).join('');
    if (!all.length) return '<div class="rm-empty"><b>No passes yet</b><span>Invite guests in the Invite tab. Each gets their own pass and link.</span></div>';
    return '<div class="rm-tools"><input id="r7Q" type="search" placeholder="Search name, email or seat" aria-label="Search guests" value="' + esc(S.q) + '" autocomplete="off"><button class="rm-ghost sm" data-r7="copyall" title="Copy every pass link, one per line">Copy all links</button></div>' +
      '<div class="rm-filters" role="group" aria-label="Filter guests">' + FILTERS.map(f => '<button type="button" data-r7f="' + f[0] + '" aria-pressed="' + (S.f === f[0]) + '">' + f[1] + ' <i>' + cnt(f[0]) + '</i></button>').join('') + '</div>' +
      (rows ? '<ul class="rm-gl2">' + rows + '</ul>' : '<div class="rm-empty"><b>No one matches</b><span>Clear the search or pick another filter.</span></div>'); }
  const QUICK = ['Turn your camera on', 'Unmute your mic', 'Check your connection'];
  function tabDoor(r, started){ if (!online()) return '<div class="rm-empty"><b>The door opens on the room service</b><span>When this console runs on the room service, guests who open their pass appear here the moment they say they are ready: their camera, Accept, Send back. Offline, passes are rehearsed from the Guests tab.</span></div>';
    const W = waiting(r), IN = live(r).filter(p => doorOf(p) === 'admitted'), BK = live(r).filter(p => doorOf(p) === 'sentback'), SEATED = live(r).filter(p => p.net && ORDER.indexOf(p.status) >= 3 && p.status !== 'ready');
    const lkInfo = p => (typeof HOSTLK7 !== 'undefined' && p.seat ? HOSTLK7.info(p.seat) : { here: false, cam: false, mic: false });
    const dev = p => { const i = lkInfo(p), d = p.devices || {}; return '<span class="rm-dv" data-ok="' + (i.here ? i.cam : !!d.camera) + '">Camera ' + ((i.here ? i.cam : d.camera) ? 'on' : 'off') + '</span><span class="rm-dv" data-ok="' + (i.here ? i.mic : !!d.mic) + '">Mic ' + ((i.here ? i.mic : d.mic) ? 'on' : 'off') + '</span>'; };
    const card = p => { const open = S.sb === p.id && !started; return '<li class="rm-dc"><div class="rm-vid"><video data-lkv="' + esc(p.seat) + '" autoplay muted playsinline></video><span>' + (ROOMNET7.realtime ? 'Waiting for their camera…' : 'Live video is off on this server') + '</span></div><div class="rm-dt"><b>' + esc(p.name) + '</b><code>' + esc(p.seat || '') + '</code>' + dev(p) + '</div>' +
      '<div class="rm-da">' + (open ? '<div class="rm-sbw"><div class="rm-q">' + QUICK.map(q => '<button type="button" data-r7="sbq" data-id="' + esc(p.id) + '" data-w="' + esc(q) + '">' + esc(q) + '</button>').join('') + '</div><div class="rm-row"><input id="r7Why" maxlength="140" placeholder="Or say why in a few words" aria-label="Why you send ' + esc(p.name) + ' back" value="' + esc(S.sbWhy) + '"><button class="rm-go sm" data-r7="sbsend" data-id="' + esc(p.id) + '">Send back</button><button class="rm-ghost sm" data-r7="sbclose">Cancel</button></div></div>'
        : started ? '<span class="rm-why">The show has started: nobody new can be let in.</span>' : '<button class="rm-go sm" data-r7="admit" data-id="' + esc(p.id) + '">Accept</button><button class="rm-ghost sm" data-r7="sbopen" data-id="' + esc(p.id) + '">Send back</button>') + '</div></li>'; };
    const mini = (p, extra) => '<li class="rm-dm"><span class="rm-av" aria-hidden="true">' + esc(initials(p.name)) + '</span><b>' + esc(p.name) + '</b><code>' + esc(p.seat || '') + '</code>' + extra + '</li>';
    const LEFT = live(r).filter(p => p.net && p.left), here = p => { const i = lkInfo(p); return !ROOMNET7.realtime ? '' : i.here ? '<span class="rm-dv" data-ok="true">Connected</span>' : '<span class="rm-dv" data-ok="false">' + (i.joined ? 'Not connected' : 'Connecting…') + '</span>'; };
    return '<div class="rm-doorh"><div><b>' + W.length + ' at the door</b><span>' + IN.length + ' in · ' + (live(r).length - W.length - IN.length - LEFT.length) + ' not ready yet' + (LEFT.length ? ' · ' + LEFT.length + ' left' : '') + '</span></div>' + (W.length > 1 && !started ? '<button class="rm-go sm" data-r7="admitall">Accept all ' + W.length + '</button>' : '') + '</div>' +
      (W.length ? '<ul class="rm-dcs">' + W.map(card).join('') + '</ul>' : '<div class="rm-empty"><b>Nobody is waiting</b><span>Guests appear here when they say “I’m ready”. Accept lets them in; the bell starts with who you let in.</span></div>') +
      (BK.length ? '<span class="rm-k">SENT BACK</span><ul class="rm-dms">' + BK.map(p => mini(p, '<span class="rm-why">“' + esc(p.admit.why || '') + '”</span>')).join('') + '</ul>' : '') +
      (IN.length ? '<span class="rm-k">IN</span><ul class="rm-dms">' + IN.map(p => mini(p, here(p) + '<span class="rm-dv" data-ok="' + lkInfo(p).cam + '">Camera ' + (lkInfo(p).cam ? 'on' : 'off') + '</span><button class="rm-ghost sm" data-r7="mute" data-s="' + esc(p.seat) + '">' + (lkInfo(p).muted ? 'Unmute' : 'Mute') + '</button>' + (started ? '' : '<button class="rm-ghost sm" data-r7="sbopen" data-id="' + esc(p.id) + '">Send back</button>'))).join('') + '</ul>' : '') +
      (LEFT.length ? '<span class="rm-k">LEFT THE ROOM</span><ul class="rm-dms">' + LEFT.map(p => mini(p, '<span class="rm-why">left at ' + esc(new Date(p.left).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + (started ? ' · their seat closed at the bell' : ' · their place is free') + '</span>')).join('') + '</ul>' : '') +
      (SEATED.length ? '<span class="rm-k">SEATED · NOT READY</span><ul class="rm-dms">' + SEATED.map(p => mini(p, '<span class="rm-why">' + (r.play === 'canvas' ? (p.venue ? 'venue account ready, setting up camera' : 'making their venue account') : 'taking their seat') + '</span>')).join('') + '</ul>' : ''); }
  function htmlPasses(r){ const v = V(), started = v.contest().startedAt !== null, n = joined(r), L = live(r), isFull = full(r), solo = r.size === 1 && r.role !== 'host', wn = waiting(r).length;
    const tab = solo ? 'guests' : S.tab || (L.length ? 'guests' : 'invite');
    const body = tab === 'invite' ? tabInvite(r, started) : tab === 'door' ? tabDoor(r, started) : tabGuests(r, started);
    const tabs = [['invite', 'Invite', ''], ['guests', 'Guests', L.length], ['door', 'Door', wn]];
    return head(r, hdr(r)) +
      '<div class="rm-body' + (tab === 'invite' || solo ? '' : ' one') + '"><div class="rm-form">' +
      '<section class="rm-sec"><span class="rm-k">2 OF 3 · THE PASSES</span>' +
      (solo ? '<div class="rm-count"><b>Solo · just you</b><span>A solo session needs no passes. Go live when you are ready.</span></div>'
            : '<div class="rm-count"><b>Joined ' + n + ' of ' + r.size + '</b><span>' + L.length + ' pass' + (L.length === 1 ? '' : 'es') + ' out · ' + (isFull ? 'the room is full: invites are closed' : seatsLeft(r) + ' seat' + (seatsLeft(r) === 1 ? '' : 's') + ' to fill') + '</span></div>' + slotsHtml(r) +
              '<div class="rm-link"><span>Room link</span><code>' + esc(roomLink(r)) + '</code><button data-r7="copy" data-u="' + esc(roomLink(r)) + '">Copy</button></div>' +
              '<div class="rm-tabs" role="tablist" aria-label="Passes">' + tabs.map(t => '<button role="tab" id="rm-t-' + t[0] + '" aria-selected="' + (tab === t[0]) + '" aria-controls="rm-p-' + t[0] + '" data-r7tab="' + t[0] + '">' + t[1] + (t[2] !== '' && t[2] !== 0 ? ' <i' + (t[0] === 'door' ? ' class="hot"' : '') + '>' + t[2] + '</i>' : '') + '</button>').join('') + '</div>' +
              '<div class="rm-panel" role="tabpanel" id="rm-p-' + tab + '" aria-labelledby="rm-t-' + tab + '">' + body + '</div>') +
      (S.err ? '<p class="rm-err" role="alert">' + esc(S.err) + '</p>' : '') + '</section>' +
      '<div class="rm-actbar"><button class="rm-ghost" data-r7go="edit">← Settings</button><button class="rm-go" data-r7go="golive">Next: Go live →</button></div>' +
      '</div>' + (tab === 'invite' || solo ? side(r) : '') + '</div>'; }
  /* step 3: the show as it is set (read-only; Edit settings goes back to step 1), what still blocks, and Go live */
  function htmlGoLive(r){ const v = V(), c = v.contest(), G = GLx(); let venueName = ''; try { if (c.play === 'canvas' && v.venueNow) venueName = (v.venueNow() || {}).name || ''; } catch (e) {}
    const nR = (() => { try { return window.__V3 && G ? (G.timelineHTML().match(/class="tseg (?:round|final)/g) || []).length : 0; } catch (e) { return 0; } })();
    let tl = ''; try { tl = G ? G.timelineHTML() : ''; } catch (e) {}
    const row = (k, val) => '<div class="rm-sum-r"><span>' + k + '</span><b>' + val + '</b></div>';
    let w = ''; try { const g = window.__V3.GL().gate(); if (!g.ok) w = String(g.why || ''); } catch (e) {}
    return head(r, hdr(r)) +
      '<div class="rm-body"><div class="rm-form">' +
      '<section class="rm-sec"><span class="rm-k">3 OF 3 · GO LIVE</span>' +
      '<div class="rm-sum"><div class="rm-sum-h"><b>The show</b><span class="rm-sumb"><button class="rm-ghost sm" data-r7="rules">Rules</button><button class="rm-ghost sm" data-r7go="edit">Edit settings</button></span></div>' +
      row('Format', c.play === 'paper' ? 'Paper · ' + (ROOMNET7.on() ? 'every player trades on their own Paper terminal' : 'the Paper terminal on this computer') : ({ floor: 'Open Floor', paper: 'Paper', canvas: 'Venues' })[c.play] + (venueName ? ' · ' + esc(venueName) : '')) +
      row('Field', esc(fieldLine(c.size)) + (r.role === 'host' ? ' · all invitees' : ' · you and ' + (c.size - 1) + ' invitee' + (c.size === 2 ? '' : 's'))) +
      row('You', r.role === 'host' ? 'Host only · no seat, you run the show' : 'Playing · seat C-01') +
      row('Pre-show', c.preshowMin ? c.preshowMin + ' min' : 'None') +
      row('Rounds', (nR || 1) + ' × ' + c.roundMin + ' min' + (nR > 1 ? (c.breakMin ? ' · ' + c.breakMin + '-min breaks' : ' · no breaks') : '')) +
      row('Timing', esc(timingLine(r))) +
      row('Sponsorship', r.sponsor ? esc(r.sponsor) : 'None') +
      (tl ? '<div class="rm-sum-tl">' + tl + '</div>' : '') + '</div>' +
      (() => { const n = joined(r); if (r.size < 2 || n >= r.size) return ''; const rounds = n < 2 ? 0 : Math.floor(Math.log2(n));
        /* sweep S2 (6 Oct, the user's call): open seats do not block Go live (R290), so the show runs for who is in; the host is told before, not after */
        return '<div class="rm-warn" role="status"><b>' + n + ' of ' + r.size + ' seated.</b> If you go live now, the show runs for the ' + n + ' who ' + (n === 1 ? 'is' : 'are') + ' in' + (n < 2 ? ': a solo session.' : ': ' + rounds + ' round' + (rounds === 1 ? '' : 's') + ' instead of the ' + Math.floor(Math.log2(r.size)) + ' planned.') + ' Wait on the Passes step for everyone to join, or go live with who is here.</div>'; })() +
      (w ? '<p class="rm-err" role="status">Before going live: ' + esc(w.charAt(0) + w.slice(1).toLowerCase()) + (/SEAT CHECK/.test(w) ? '. Go live opens it.' : '') + '</p>' : '') +
      '<p class="rm-note">Going live opens the doors; you ring the bell when the room is ready. Anyone not joined by the bell stays out.</p></section>' +
      '<div class="rm-actbar"><button class="rm-ghost" data-r7go="passes">← Passes</button><button class="rm-go" data-r7="live">Go live · open the doors</button></div>' +
      '</div>' + side(r) + '</div>'; }
  /* R406 · what happened to the pass email, said on the pass */
  const isMail = c => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(String(c || ''));
  /* R415 · where a guest is with the venue, said on their row */
  function venueLine(r, p){ if (r.play !== 'canvas' || p.status === 'revoked') return ''; const vn = p.venue, name = (typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : []).find(x => x.id === r.venue); const nm = name ? name.name : 'the venue';
    const t = !vn ? ['off', 'No ' + nm + ' account yet'] : vn.held ? ['bad', nm + ' · score on hold: fills and snapshots disagree'] : r.venue && typeof ROOMNET7 !== 'undefined' && ROOMNET7.board() && ROOMNET7.board().trading && ROOMNET7.board().trading.state === 'open' || vn.fills ? ['ok', nm + ' · equity $' + Math.round(vn.equity).toLocaleString('en-US') + ' · ' + (vn.ret >= 0 ? '+' : '−') + Math.abs(vn.ret).toFixed(2) + '% · ' + vn.fills + ' fill' + (vn.fills === 1 ? '' : 's')] : ['ok', nm + ' · funded $' + Math.round(vn.start).toLocaleString('en-US')];
    return '<span class="rm-mail" data-m="' + t[0] + '">' + esc(t[1]) + '</span>'; }
  function mailLine(p){ if (!p.contact || !isMail(p.contact) || p.status === 'revoked') return '';
    const m = p.mail, online = typeof ROOMNET7 !== 'undefined' && ROOMNET7.on && ROOMNET7.on();
    const t = !m ? (online ? ['wait', 'Emailing ' + p.contact + '…'] : ['off', 'Not emailed · the email goes out when the console runs on the room service; copy the pass link meanwhile'])
      : m.status === 'sent' ? ['ok', 'Emailed to ' + p.contact]
      : m.status === 'outbox' ? ['dev', 'In the dev outbox (/__outbox) · nothing was sent']
      : m.status === 'not_configured' ? ['off', 'Email is not set up on this server · copy the pass link']
      : ['bad', 'Email failed · ' + (m.why || 'unknown reason') + ' · copy the pass link'];
    return '<span class="rm-mail" data-m="' + t[0] + '">' + esc(t[1]) + '</span>'; }
  const htmlRoom = r => S.view === 'golive' ? htmlGoLive(r) : htmlPasses(r);
  /* the steps join the browser's history: Back goes to the step before, then closes the sheet */
  function nav(view, push){ const r = cur(); if (!r && view !== 'create') view = 'create';
    if (view === 'create') { try { const v = V(), n = v.contest().size, F = [1, 2, 4, 8, 16]; if (F.indexOf(n) < 0) { const near = F.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a, 4); v.setCfg({ size: near }); } } catch (e) {} } /* sweep: a field left by the last show (a room that went live short, e.g. 3) snaps to a field the drum has */
    if (view === 'edit' && S.view !== 'edit') { const t = r.timing || {}; const at = t.at ? new Date(t.at) : null; S.draft = { name: r.name, mode: t.mode || 'now', at: at ? pad(at.getHours()) + ':' + pad(at.getMinutes()) : '', sponsor: r.sponsor || '' }; }
    S.view = view; S.err = ''; paint(true);
    if (push !== false) { try { if (typeof ROUTE7 !== 'undefined') ROUTE7.set(routeOf(view), push === 'replace' ? 'replace' : 'push'); } catch (e) {} } /* R405: the step has an address */
    setTimeout(() => { const f = S.el && S.el.querySelector(view === 'create' || view === 'edit' ? '#r7Name' : view === 'passes' ? '#r7PName' : '[data-r7="live"]'); if (f) f.focus(); }, 30); }
  function routeOf(view){ const r = cur(); return view === 'create' || !r ? { page: 'new' } : { page: view === 'edit' ? 'settings' : view, id: r.id }; }
  function saveEdit(){ const r = cur(), v = V(), d = draft(); if (!r || !v) return; const name = d.name.trim();
    if (!name) { S.err = 'The room needs a name.'; paint(true); return; }
    if (d.mode === 'at' && !/^\d\d:\d\d$/.test(d.at)) { S.err = 'Pick a time, or choose Now.'; paint(true); return; }
    r.name = name; v.setCfg({ name }); setTiming(d.mode, d.at); setSponsor(d.sponsor); save(); S.thumbs = {}; v.toast('CONTEST SAVED · ' + name.toUpperCase()); nav('passes', 'replace'); /* Back does not reopen the form just saved */ }
  function paint(force){ if (!S.el || S.el.hidden) return; const v = V(); if (!v) return; const r = cur(); if (S.view !== 'create' && !r) S.view = 'create'; if (S.view === 'create' && r) S.view = 'passes'; if (r) sync();
    const h = S.view === 'passes' || S.view === 'golive' ? htmlRoom(r) : htmlCreate(); if (!force && h === S.last) return;
    const a = document.activeElement, id = a && a.id, ss = a && a.selectionStart; const keepName = S.el.querySelector('#r7PName') ? S.el.querySelector('#r7PName').value : '', keepContact = S.el.querySelector('#r7PContact') ? S.el.querySelector('#r7PContact').value : ''; S.el.innerHTML = '<div class="rm-card">' + h + '</div>'; S.last = h; const pn = S.el.querySelector('#r7PName'); if (pn && keepName) pn.value = keepName; const pc = S.el.querySelector('#r7PContact'); if (pc && keepContact) pc.value = keepContact; /* R420: what the host typed survives any repaint (opening the preview wiped the name) */ mount(); try { if (typeof HOSTLK7 !== 'undefined') HOSTLK7.attach(S.el); } catch (e) {}
    if (id) { const f = document.getElementById(id); if (f) { f.focus(); try { if (ss != null) f.setSelectionRange(ss, ss); } catch (e) {} } } }
  function addFromForm(){ const n = S.el.querySelector('#r7PName'), c = S.el.querySelector('#r7PContact'), nv = n ? n.value : '', cv = c ? c.value : ''; if (n) n.value = ''; if (c) c.value = ''; const p = invite(nv, cv); if (!p) { const n1 = S.el.querySelector('#r7PName'), c1 = S.el.querySelector('#r7PContact'); if (n1) n1.value = nv; if (c1) c1.value = cv; } if (p) { const v = V(); S.tab = 'invite'; /* R410: stay where the next guest is typed */ v.toast('PASS SENT · ' + p.name.toUpperCase()); S.sentAt = Date.now(); if (n) n.value = ''; if (c) c.value = ''; } paint(true); const n2 = S.el.querySelector('#r7PName'); if (n2) n2.focus(); }
  /* R408 · many at once, every link at once, and the host's door (Accept, Send back, Accept all) */
  function bulkSend(){ const r = cur(), v = V(); if (!r || !v) return; const list = parseMany(S.bulk).slice(0, seatsLeft(r)); if (!list.length) return; let ok = 0; S.err = '';
    for (const x of list) { if (invite(x.name, x.contact)) ok++; else break; }
    if (ok) { v.toast(ok + ' PASS' + (ok === 1 ? '' : 'ES') + ' SENT'); S.sentAt = Date.now(); S.bulk = ''; S.tab = 'guests'; } paint(true); }
  function copyAll(){ const r = cur(), v = V(); if (!r) return; const rows = live(r).map(p => ({ p, u: passLink(r, p) })).filter(x => x.u); if (!rows.length) { copy(''); return; }
    const txt = rows.map(x => x.p.name + ': ' + x.u).join('\n'); copyText(txt).then(ok => v.toast(ok ? rows.length + ' LINKS COPIED' : 'COULD NOT COPY')); }
  async function door(id, act, why){ const r = cur(), v = V(); if (!r || !v) return; const p = r.passes.find(x => x.id === id); if (!p) return; if (typeof ROOMNET7 === 'undefined' || !ROOMNET7.door) return;
    const x = await ROOMNET7.door(p, act, why); S.err = x.ok ? '' : x.why || 'The room service did not take that.'; if (x.ok) { S.sb = null; S.sbWhy = ''; v.toast(act === 'admit' ? p.name.toUpperCase() + ' IS IN' : p.name.toUpperCase() + ' · SENT BACK'); try { HOSTLK7.nudge(); } catch (e) {} sync(); }
    paint(true); }
  async function doorAll(){ const v = V(); if (typeof ROOMNET7 === 'undefined') return; const x = await ROOMNET7.admitAll(); S.err = x.ok ? '' : x.why || ''; if (x.ok) { v.toast(x.n + ' LET IN'); try { HOSTLK7.nudge(); } catch (e) {} sync(); } paint(true); }
  /* R412 · copying says so: a toast above the page and the button itself ("Copied"), and a fallback where the clipboard API is refused */
  function copyText(t){ return new Promise(res => { const fb = () => { try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); res(!!ok); } catch (e) { res(false); } };
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => res(true), fb); else fb(); } catch (e) { fb(); } }); }
  function copy(u, btn){ const v = V(); if (!u) { const st = typeof ROOMNET7 !== 'undefined' ? ROOMNET7.state : ''; v.toast(st === 'down' ? 'THE ROOM SERVICE IS NOT REACHABLE · NO PASS LINK UNTIL IT IS (RETRYING)' : st === 'nosignin' ? 'THIS CONSOLE CANNOT CREATE ROOMS ON THE SERVICE YET · NO PASS LINK' : 'SENDING THE PASS TO THE ROOM SERVICE · ONE MOMENT'); return; }
    copyText(u).then(ok => { if (ok) { v.toast('LINK COPIED'); if (btn && btn.isConnected) { const t0 = btn.textContent; btn.textContent = 'Copied ✓'; btn.classList.add('copied'); setTimeout(() => { if (btn.isConnected) { btn.textContent = t0; btn.classList.remove('copied'); } }, 1600); } } else v.toast('COULD NOT COPY · SELECT THE LINK AND COPY IT YOURSELF'); }); }
  function onClick(e){ const g = e.target.closest('[data-r7go]'); if (g) { if (!g.disabled) nav(g.dataset.r7go); return; }
    const tb = e.target.closest('[data-r7tab]'); if (tb) { S.tab = tb.dataset.r7tab; S.sb = null; paint(true); const t2 = S.el.querySelector('#rm-t-' + S.tab); if (t2) t2.focus(); if (S.tab === 'invite') setTimeout(() => { const f = S.el && S.el.querySelector('#r7PName, #r7Bulk'); if (f) f.focus(); }, 30); return; }
    const ft = e.target.closest('[data-r7f]'); if (ft) { S.f = ft.dataset.r7f; paint(true); return; }
    const b = e.target.closest('[data-r7], [data-r7set], [data-r7pv], [data-r7where], [data-r7venue]'); if (!b) { if (e.target === S.el) close(); return; }
    if (b.dataset.r7pv) { S.pv = b.dataset.r7pv; passPrev(); return; }
    if (b.dataset.r7where) { const v = V(), w = b.dataset.r7where, d = draft(); try { if (v.contest().startedAt === null) { d.where = w;
        if (w === 'paper') v.setPlay('paper');
        else if (w === 'floor') v.setPlay('floor');
        else { v.setPlay('canvas'); const ps = partners(), ok = ps.find(x => x.status === 'ready'); d.vsel = (ok || ps[0] || {}).id; if (ok) v.setCfg({ venue: ok.id }); d.role = 'host'; } } } catch (e) {} keepDraft(); paint(true); return; }
    if (b.dataset.r7venue) { const v = V(), x = partners().find(q => q.id === b.dataset.r7venue); if (x && x.status !== 'ready') { v.toast(x.name.toUpperCase() + ' IS NOT READY · ' + String(x.note || 'WAITING FOR THE PARTNER').toUpperCase(), 'info'); return; } draft().vsel = b.dataset.r7venue; try { v.setCfg({ venue: b.dataset.r7venue }); } catch (e) {} keepDraft(); paint(true); return; }
    if (b.dataset.r7set) { const d = draft(), k = b.dataset.r7set, val = b.dataset.v; d[k] = k === 'size' ? +val : val; if (k === 'mode' && val === 'at' && !d.at) { const t = new Date(Date.now() + 30 * 60000); d.at = pad(t.getHours()) + ':' + pad(Math.floor(t.getMinutes() / 5) * 5); } keepDraft(); paint(true); return; } /* restored (R421): the Play / Host only, Now / At a time toggles had lost their handler */
    const a = b.dataset.r7;
    if (a === 'rules') { try { RULES7.open(RULES7.fromConsole()); } catch (x) {} return; } /* R425 */
    if (a === 'close') close(); else if (a === 'create') { const made = createRoom(); if (made) { try { ROUTE7.keep('newc.draft', null); ROUTE7.set({ page: 'passes', id: made.id }, 'replace'); } catch (x) {} } } else if (a === 'save') saveEdit(); else if (a === 'fresh') { if (!S.armNew) { S.armNew = true; paint(true); setTimeout(() => { if (S.armNew) { S.armNew = false; if (isOpen()) paint(true); } }, 4000); } else { S.armNew = false; try { HOME7.discard(); } catch (x) {} S.draft = null; nav('create', 'replace'); try { V().toast('THE ROOM IS CLOSED · A NEW CONTEST'); } catch (x) {} } } else if (a === 'add') addFromForm();
    else if (a === 'pick') { const p = invite(b.dataset.n, '', b.dataset.id); S.tab = 'invite'; if (p) V().toast('PASS SENT · ' + p.name.toUpperCase()); paint(true); }
    else if (a === 'one' || a === 'many') { S.many = a === 'many'; paint(true); setTimeout(() => { const f = S.el && S.el.querySelector('#r7PName, #r7Bulk'); if (f) f.focus(); }, 30); }
    else if (a === 'bulk') bulkSend(); else if (a === 'copyall') copyAll();
    else if (a === 'admit') door(b.dataset.id, 'admit'); else if (a === 'admitall') doorAll();
    else if (a === 'sbopen') { S.sb = b.dataset.id; S.sbWhy = ''; paint(true); setTimeout(() => { const f = S.el && S.el.querySelector('#r7Why'); if (f) f.focus(); }, 30); } else if (a === 'sbclose') { S.sb = null; paint(true); }
    else if (a === 'sbq') door(b.dataset.id, 'sendback', b.dataset.w); else if (a === 'sbsend') { const w = (S.el.querySelector('#r7Why') || {}).value || ''; if (!w.trim()) { S.err = 'Say why, so they know what to fix.'; paint(true); return; } door(b.dataset.id, 'sendback', w); }
    else if (a === 'mute') { try { const m = HOSTLK7.mute(b.dataset.s); V().toast((m ? 'MUTED · ' : 'UNMUTED · ') + b.dataset.s); } catch (x) {} paint(true); }
    else if (a === 'pvtoggle') { S.pvOpen = !S.pvOpen; paint(true); const t2 = S.el.querySelector('[data-r7="pvtoggle"]'); if (t2) t2.focus(); }
    else if (a === 'card') { S.cards[b.dataset.id] = !S.cards[b.dataset.id]; paint(true); const c2 = S.el.querySelector('[data-r7="card"][data-id="' + b.dataset.id + '"]'); if (c2) c2.focus(); }
    else if (a === 'copy') copy(b.dataset.u, b); else if (a === 'sim') simJoin(b.dataset.id); else if (a === 'revoke') revoke(b.dataset.id);
    else if (a === 'tnow') { setTiming('now'); paint(true); } else if (a === 'live') goLive(); }
  function onInput(e){ const t = e.target, d = draft(); setTimeout(keepDraft, 0);
    if (t.id === 'r7PName') { passPrev(); return; }
    if (t.id === 'r7Bulk') { S.bulk = t.value; const a = S.el.querySelector('#r7Bulk'), ss = a.selectionStart; paint(true); const a2 = S.el.querySelector('#r7Bulk'); if (a2) { a2.focus(); try { a2.setSelectionRange(ss, ss); } catch (x) {} } return; }
    if (t.id === 'r7Q') { S.q = t.value; const ss = t.selectionStart; paint(true); const q2 = S.el.querySelector('#r7Q'); if (q2) { q2.focus(); try { q2.setSelectionRange(ss, ss); } catch (x) {} } return; }
    if (t.id === 'r7Why') { S.sbWhy = t.value; return; }
    if (t.id === 'r7Name') { d.name = t.value; S.err = ''; if (t.value.trim() && S.view === 'create') { try { V().setCfg({ name: t.value.trim() }); } catch (e) {} } prev(); const g = S.el.querySelector('[data-r7="create"], [data-r7="save"]'); if (g) g.setAttribute('aria-disabled', String(!t.value.trim())); }
    else if (t.id === 'r7Sp') { d.sponsor = t.value; const sp = S.el.querySelector('.rm-side .rm-psp'); if (sp) sp.textContent = t.value.trim() ? 'PRESENTED BY ' + t.value.trim().toUpperCase() : ''; } else if (t.id === 'r7At') d.at = t.value;
    else if (t.id === 'r7Sp2') setSponsor(t.value); }
  /* after a reload the console's contest keeps its id but not the room's name, size or play: put them back */
  function restore(){ const v = V(), r = cur(); if (!v || !r) return; const c = v.contest(); if (c.startedAt !== null || v.ui().live) return;
    if (c.name !== r.name || c.size !== r.size) v.setCfg({ name: r.name, size: r.size }); if ((c.play || 'reveal') !== r.play) { try { v.setPlay(r.play); } catch (e) {} }
    try { const GS = window.__V3.GL().state; if (!GS.asked) { GS.asked = true; GS.start = r.timing && r.timing.mode === 'at' ? 'scheduled' : 'instant'; } } catch (e) {} }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; setTimeout(() => { try { restore(); } catch (e) {} }, 600); setInterval(() => { try { sync(); if (isOpen() && !document.activeElement.matches('#r7Sheet input, #r7Sheet textarea')) paint(false); } catch (e) {} }, 1000); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), v = V(); if (!v || !v.host()) return R; const r = cur();
    add('R279 · New contest carries the drum: format, field, pre-show, round and break, with the run of show it builds (breaks drawn)', (() => { const G = GLx(); if (!G || !G.mountDrums) return false; const d0 = document.createElement('div'); G.mountDrums(d0, { lock: ['size'] }); const ks = [...d0.querySelectorAll('.gl-drum-col')].map(c => c.dataset.drum); return ['turn', 'size', 'pre', 'round', 'break'].every(k => ks.includes(k)) && !!d0.querySelector('.gl-tl .tseg') && /id="rmDrum"/.test(htmlCreate('create')); })(), 'the Go live drum, mounted in step 1 and in Go live (field locked once the room exists)');
    add('R245 · Reveal is off the format drum', (() => { const G = GLx(); if (!G || !G.mountDrums) return false; const d0 = document.createElement('div'); G.mountDrums(d0, {}); return !/Reveal/.test((d0.querySelector('[data-drum="turn"]') || {}).textContent || ''); })(), 'formats on the drum: Open Floor, Paper, Venues');
    add('R280 · while a name is typed, the pass is drawn as it will be sent (boarding pass, wallet pass, email)', (() => { const K = kit(); if (!K || !K.renderInvite) return false; return ['pass', 'wallet', 'email'].every(k => /Ada Test/.test(K.renderInvite(k, { name: 'Ada Test', seed: 3 }))); })(), 'the show kit draws an invitee’s pass from the same artwork');
    add('R274 · New contest is room first: name and the drum, then passes, then Go live (the open lobby and qualifiers shelved)', /Create the room/.test((S.draft = S.draft || null, htmlCreate('create'))) && !/lobby|qualif|market|house rule/i.test(htmlCreate('create').replace(/The open lobby and qualifiers are shelved; markets and house rules use the house defaults\./, '')), r ? 'room ' + r.name + ' · ' + r.size + ' traders' : 'no room yet: New contest opens step 1');
    { const t = { size: 2, passes: [] }; const p0 = { status: 'sent', history: [{ status: 'sent' }] }; stamp(p0, 'joined', true); const back = stamp(p0, 'opened', true);
      add('R275 · a boarding pass moves forward only: sent → opened → accepted → joined → ready (or revoked)', !back && p0.status === 'joined' && (!r || r.passes.every(p => p.history.every((h, i) => !i || h.status === 'revoked' || ORDER.indexOf(h.status) > ORDER.indexOf(p.history[i - 1].status)))), r ? r.passes.length + ' passes in this room' : 'checked on a test pass');
      add('R275 · every pass has its own token and its own link', !r || (new Set(r.passes.map(p => p.token)).size === r.passes.length && r.passes.every(p => p.token.length >= 9)), r ? 'tokens unique' : 'no room'); }
    add('R276 · the room size is fixed once the room exists, and invites close when it is full', !r || (r.size === v.contest().size && hostSeat(r) + live(r).length <= r.size), r ? 'joined ' + joined(r) + ' of ' + r.size + ' · ' + (full(r) ? 'full: invites closed' : 'open seats') : 'no room');
    add('R276 · joined n of N counts the people actually seated', !r || joined(r) === hostSeat(r) + live(r).filter(p => p.person && v.livest().invited.has(p.person)).length, r ? 'joined ' + joined(r) + ' · seated ' + (hostSeat(r) + v.livest().invited.size) : 'no room');
    add('R277 · Go live is one line for the timing and one for sponsorship, with the preview (R403: step 3 shows the show read-only)', !r || (/Timing/.test(htmlGoLive(r)) && /Sponsorship/.test(htmlGoLive(r)) && /id="rmPrev"/.test(htmlGoLive(r)) && !/id="rmDrum"/.test(htmlGoLive(r))), r ? timingLine(r) + ' · ' + (r.sponsor ? 'presented by ' + r.sponsor : 'no sponsor') : 'no room');
    return R; }
  return { setDraft: k => { Object.assign(draft(), k || {}); keepDraft(); if (S.view === 'create') paint(true); }, restore, open, close, show, hide, has, list: () => Object.values(load()).filter(r => r && r.id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), isOpen, nav, view: () => S.view, wantsLive, createRoom, invite, revoke, simJoin, sync, setTiming, setSponsor, cur, joined, full, evals, init, save, paint, passLink, _S: S, KEY };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ROOM7.init()); else ROOM7.init(); }
