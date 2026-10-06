/* =====================================================================
   EarnDuel V7 · R421 (teammate line) · Paper over LiveKit: the founder's engine, the guests' own terminals.
   Paper was built with one engine in the host's console (PAPERHOST) and seats linked to it by PAPERNET, "today a
   BroadcastChannel (tabs of one browser); the same messages go over a WebSocket to a small server when phones join".
   This is that link for guests on their own computers, carried by the room's LiveKit room (data messages) instead of
   a new server. The engine, its rules (R208–R211), the terminal (PAPERUI) and the seat's code (PAPERSEAT) are the
   founder's; only the wire is new.
     host  · every 250 ms each seated guest gets the snapshot with only their own account (R270: never another
             player's book; the market, the standings and the room's fills tape are public, as in the original
             terminal). Orders, closes and brackets from a guest always act on that guest's own account, whatever
             the message says. A guest's hello gets the full snapshot (the chart's history), sent in chunks.
     guest · the founder's terminal in the guest console (ed-passhold.js), its orders sent to the host.
     reload· the host's engine (accounts, positions, the round, the cuts, the last prices) is kept in this browser
             while the show runs, and put back when a reload resumes the show (R420); a guest's reload says hello
             and gets everything again.
   ===================================================================== */
var PAPERLK7 = (function(){
  'use strict';
  const CHUNK = 12000, SNAP_MS = 250, KEY = 'ed.v7.paper', SAVE_MS = 2000;
  const V = () => window.__V7 || null;
  const send = (room, msg, to) => (typeof LK7 !== 'undefined' && room ? LK7.send(room, msg, to) : Promise.resolve(false));
  /* one message, in pieces when it is larger than a data packet should be */
  function post(room, m, to){ const str = JSON.stringify(m); if (str.length <= CHUNK) return send(room, { t: 'paper', m }, to);
    const id = Math.random().toString(36).slice(2, 10), n = Math.ceil(str.length / CHUNK); let p = Promise.resolve();
    for (let i = 0; i < n; i++) { const d = str.slice(i * CHUNK, (i + 1) * CHUNK); p = p.then(() => send(room, { t: 'paperc', id, i, n, d }, to)); } return p; }
  function join(buf, msg){ if (msg.t === 'paper') return msg.m; if (msg.t !== 'paperc' || !msg.id) return null; const b = buf[msg.id] || (buf[msg.id] = { n: msg.n, parts: [], at: Date.now() }); b.parts[msg.i] = msg.d;
    Object.keys(buf).forEach(k => { if (Date.now() - buf[k].at > 15000) delete buf[k]; });
    if (b.parts.filter(x => x != null).length < b.n) return null; delete buf[msg.id]; try { return JSON.parse(b.parts.join('')); } catch (e) { return null; } }

  /* ---------------- the host ---------------- */
  const HS = { at: 0, full: {}, saveAt: 0, restored: false, sent: 0, seats: 0 };
  const H = () => { try { return typeof PAPERV7 !== 'undefined' && PAPERV7.isPaper() ? PAPERV7.host() : null; } catch (e) { return null; } };
  const room7 = () => { try { return ROOM7.cur(); } catch (e) { return null; } };
  /* identity seat:C-02 → the engine account of the guest let in at that seat (the field seat they stand in) */
  function acctOf(identity){ if (!/^seat:/.test(identity || '')) return null; const r = room7(), code = identity.slice(5); if (!r) return null;
    const p = (r.passes || []).find(x => x.net && x.seat === code && x.status !== 'revoked' && !x.left && x.person); return p ? p.person : null; }
  function own(snap, id){ const o = Object.assign({}, snap, { me: id, accounts: {} }); if (snap.accounts[id]) o.accounts[id] = snap.accounts[id]; return o; }
  function fromGuest(msg, pt){ const h = H(), lk = HOSTLK7.room(); if (!h || !lk || !pt) return; const m = join(HS.buf || (HS.buf = {}), msg); if (!m || !m.k) return; const who = pt.identity, id = acctOf(who); if (!id) return;
    const ack = o => post(lk, Object.assign({ k: 'ack', id: m.id, seat: id }, o), [who]);
    if (m.k === 'hello' || m.k === 'join') { HS.full[who] = true; return; }
    if (m.k === 'order' && m.req) { h.order(Object.assign({}, m.req, { seat: id })).then(r => ack({ ok: !!r.ok, why: r.why || '', avg: r.order && r.order.avg }), () => ack({ ok: false, why: 'THE ORDER DID NOT GO THROUGH' })); return; }
    if (m.k === 'close') { h.close(id).then(() => ack({ ok: true }), () => ack({ ok: false })); return; }
    if (m.k === 'brackets') { try { h.E.setBrackets(id, m.sym, m.stop, m.tp); } catch (e) {} return; }
    if (m.k === 'addMarket' && m.sym) { const ok = h.addSymbol(m.sym); ack({ ok: !!ok, why: ok ? '' : 'NOT IN THE CATALOGUE' }); HS.full[who] = true; } }
  /* R423 · a guest who left the room mid-show cannot manage a position: theirs are closed at the market and the account is locked (the
     stage shows them out, their score stands as it was when they left) */
  function leavers(h){ const r = room7(); if (!r) return; (r.passes || []).forEach(p => { if (!p.net || !p.left || !p.person) return; const a = h.E.accounts[p.person]; if (!a || a.locked || a.leaving) return; a.leaving = true;
      const lock = () => { a.locked = true; a.lockWhy = 'LEFT THE ROOM'; }; try { h.close(p.person).then(lock, lock); } catch (e) { lock(); } }); }
  function hostTick(){ const h = H(); if (!h) return; restore(h); if (HS.restored) { keep(h); leavers(h); } /* never save over the kept engine before it has been put back */
    const lk = typeof HOSTLK7 !== 'undefined' ? HOSTLK7.room() : null; if (!lk || Date.now() - HS.at < SNAP_MS) return; HS.at = Date.now();
    let base = null, deep = null, n = 0;
    lk.remoteParticipants.forEach(pt => { const id = acctOf(pt.identity); if (!id || !h.E.accounts[id]) return; n++;
      if (HS.full[pt.identity]) { HS.full[pt.identity] = false; deep = deep || h.snapshot(true); post(lk, own(deep, id), [pt.identity]); return; }
      base = base || h.snapshot(false); post(lk, own(base, id), [pt.identity]); HS.sent++; });
    HS.seats = n; if ((h.epoch || 0) !== (HS.epoch || 0)) { HS.epoch = h.epoch || 0; lk.remoteParticipants.forEach(pt => { HS.full[pt.identity] = true; }); } /* a new price source: everyone gets the clean history */ }
  /* the engine kept across a reload: saved while the show runs, put back once R420 has resumed the show */
  function keep(h){ const v = V(); if (!v || Date.now() - HS.saveAt < SAVE_MS) return; const c = v.contest(); if (c.startedAt === null || c.endedAt !== null || !v.ui().live) return; HS.saveAt = Date.now();
    try { const RS = PAPERV7.RS, mids = {}, candles = {}; h.symbols.forEach(s => { const M = h.E.markets[s]; if (!M) return; const md = PAPERCORE.midOf ? PAPERCORE.midOf(M.book) : null; if (md) mids[s] = md; candles[s] = (M.candles || []).slice(-240); });
      localStorage.setItem(KEY, JSON.stringify({ id: c.id, at: Date.now(), accounts: h.E.accounts, bout: h.E.bout, symbols: h.symbols, mids, candles, rs: { round: RS.round, cuts: RS.cuts, cut: [...RS.cut], done: RS.done, resAt: RS.resAt } })); } catch (e) {} }
  function restore(h){ if (HS.restored) return; const v = V(); if (!v) return; const c = v.contest(); if (typeof RESUME7 === 'undefined' || RESUME7.pending()) return;
    if (!RESUME7.did || c.startedAt === null) { if (!RESUME7.pending()) HS.restored = true; return; } HS.restored = true;
    let o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} if (!o || o.id !== c.id) return;
    try { h.E.accounts = o.accounts || {}; h.E.bout = o.bout || h.E.bout; h.E.bots = []; /* a live room's seats are guests'; rehearsal bots come back from the field on their own */
      (o.symbols || []).forEach(s => { if (!h.symbols.includes(s)) h.addSymbol(s); });
      Object.keys(o.mids || {}).forEach(s => { if (PAPERFEED.MARKETS[s]) PAPERFEED.MARKETS[s].anchor = o.mids[s]; });
      Object.keys(o.candles || {}).forEach(s => { const M = h.E.markets[s]; if (M && o.candles[s].length) M.candles = o.candles[s].concat((M.candles || []).filter(x => x.t > o.candles[s][o.candles[s].length - 1].t)); });
      const RS = PAPERV7.RS, r = o.rs || {}; RS.round = r.round || 0; RS.cuts = r.cuts || []; RS.cut = new Set(r.cut || []); RS.done = r.done || {}; RS.resAt = r.resAt || 0;
      Object.keys(HS.full).forEach(k => HS.full[k] = true); v.toast('PAPER CAME BACK · EVERY ACCOUNT AND POSITION KEPT', 'info'); } catch (e) { console.warn('paper restore', e); } }

  /* the prices go on from where they were: before the feed's first tick, a show this browser is about to resume sets each
     market's starting price to its last kept mid (positions are not stopped out by a jump back to the default anchors) */
  (function seedPrices(){ try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'), sh = JSON.parse(localStorage.getItem('ed.v7.show') || 'null');
    if (!o || !sh || o.id !== sh.id || Date.now() - o.at > 3 * 3600000 || typeof PAPERFEED === 'undefined') return;
    Object.keys(o.mids || {}).forEach(s => { if (PAPERFEED.MARKETS[s]) PAPERFEED.MARKETS[s].anchor = o.mids[s]; }); } catch (e) {} })();

  /* ---------------- the guest ---------------- */
  const GS = { seat: null, term: null, el: null, buf: {}, out: null, me: null, helloAt: 0, lastAt: 0 };
  function guestIn(msg){ const m = join(GS.buf, msg); if (!m || !GS.deliver) return; GS.lastAt = Date.now(); GS.deliver(m); }
  function guestEnsure(sendFn){ GS.out = sendFn; if (GS.seat) return GS;
    GS.seat = PAPERSEAT.connect({ link: onMsg => { GS.deliver = onMsg; return { kind: 'livekit', send: m => GS.out && GS.out({ t: 'paper', m }), close(){} }; },
      onSnap: m => { if (m.me && m.me !== GS.me) { GS.me = m.me; if (GS.term) GS.term.setMe(m.me); } if (GS.term) GS.term.set(m); } });
    const el = document.createElement('div'); el.className = 'ppv7-tb ph7-pterm'; el.setAttribute('data-mode', 'sim'); GS.el = el;
    GS.term = PAPERUI.mount(el, { face: 'player', me: null, act: m => GS.seat.send(m), full: () => GS.seat.full, catalog: () => GS.seat.catalog, addMarket: sym => GS.seat.send({ k: 'addMarket', sym }) });
    return GS; }
  /* the guest console asks: put the terminal in this slot (it is moved, never rebuilt, so the chart survives repaints) */
  function guestPlace(slot, sendFn){ guestEnsure(sendFn); if (slot && GS.el.parentElement !== slot) slot.appendChild(GS.el);
    if (Date.now() - GS.lastAt > 3000 && Date.now() - GS.helloAt > 2000) { GS.helloAt = Date.now(); GS.seat.hello(); } }
  function guestDrop(){ if (GS.el && GS.el.parentElement) GS.el.remove(); }
  const guestAlive = () => Date.now() - GS.lastAt < 5000;

  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof PASSHOLD !== 'undefined' && PASSHOLD)) return; setInterval(() => { try { hostTick(); } catch (e) { console.warn('paperlk', e); } }, 100); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), h = H();
    if (h) { const r = room7(), real = r ? (r.passes || []).filter(p => p.net && p.person && p.status !== 'revoked' && !p.left).map(p => p.person) : [];
      add('R421 · in a live Paper room every guest’s seat is their own account: no bot trades it', real.every(id => !h.E.accounts[id] || (h.E.accounts[id].kind === 'human' && !h.E.bots.some(b => b.id === id))), real.length + ' guest seat(s)'); }
    return R; }
  return { init, evals, fromGuest, guestIn, guestPlace, guestDrop, guestAlive, own, acctOf, _HS: HS, _GS: GS };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PAPERLK7.init()); else PAPERLK7.init(); }
