/* ---------- EarnDuel V5 · Go live, bound to the Arena's contest ---------- */
var GL = GoLive({ title: 'Go live', defaultSpons: 'off',
  host: () => $('liveBody'), contest: () => CONTEST, locked: () => CONTEST.startedAt !== null, live: () => !!UI.live && CONTEST.endedAt === null,
  schedule: () => contestSchedule(Object.assign({}, CONTEST, { startedAt: CONTEST.startedAt === null ? 0 : CONTEST.startedAt })),
  seats: () => { const ids = [...LIVEST.invited], out = [{ k: 0, id: YOU.id, name: 'You', av: 'YU', taken: true, host: true }]; for (let k = 1; k < CONTEST.size; k++) { const s = ids[k - 1] ? ALL.find(x => x.id === ids[k - 1]) : null; out.push(s ? { k, id: s.id, name: s.name, av: s.av, taken: true } : { k, taken: false }); } return out; },
  toggleSeat: k => { if (k === 0 || CONTEST.startedAt !== null) return; const ids = [...LIVEST.invited]; if (ids[k - 1]) LIVEST.invited.delete(ids[k - 1]); },
  passNext: () => { const next = SEATS.find(x => !LIVEST.invited.has(x.id)); if (!next) { toast('NO ONE LEFT TO SEAT'); return false; } if (LIVEST.invited.size >= CONTEST.size - 1) { toast('THE TABLE IS FULL'); return false; } LIVEST.invited.add(next.id); toast('PASS CLAIMED · ' + next.name.split(' ')[0].toUpperCase() + ' IS SEATED'); return true; },
  skinPlan: () => CANVAS.skinPlan(), venues: () => CANVAS.lineup().filter(v => v.selectable).map(v => ({ id: v.id, name: v.name, kindLabel: v.kindLabel })),
  venueStatus: () => { const m = CANVAS.venue(), r = CANVAS.ready; return { name: m.name, ready: !!r, version: r ? r.version : '', vcp: CANVAS.VCP, linked: CANVAS.linked(), n: FIELD().length }; },
  venueLink: () => CANVAS.linkAll(), readiness: s => typeof ONBOARD !== 'undefined' ? ONBOARD.seat(s) : null,
  get: k => k === 'turn' ? (CONTEST.play || 'reveal') : k === 'venue' ? (CONTEST.venue || 'jupiter') : k === 'skin' ? CANVAS.skin() : k === 'size' ? CONTEST.size : k === 'pre' ? (CONTEST.preshowMin || 0) : k === 'round' ? CONTEST.roundMin : CONTEST.breakMin,
  set: (k, v) => { if (k === 'skin') { const r = CANVAS.setSkin(v); if (!r.ok) { toast(r.why); return false; } return true; } if (k === 'venue') { if (!CANVAS.setVenue(v)) { toast('THE VENUE IS FIXED ONCE THE CONTEST STARTS'); return false; } return true; } if (k === 'turn') { if (!FLOOR.setPlay(CONTEST, v)) { toast('THE FORMAT IS FIXED ONCE THE CONTEST STARTS'); return false; } if (v !== 'reveal') FEED.splice(0); render(true); return true; }
    if (k === 'size') { CONTEST.size = v; CONTEST.bracket = bracketOf(v); LIVEST.SEATS = v; while (LIVEST.invited.size > v - 1) LIVEST.invited.delete([...LIVEST.invited].pop()); }
    else if (k === 'pre') CONTEST.preshowMin = v; else if (k === 'round') CONTEST.roundMin = v; else CONTEST.breakMin = v; return true; },
  setName: n => { CONTEST.name = n; }, setColor: i => { CONTEST.thumb = { bg: ['#4FD6C8', '#8E7CF8', '#F0AE3C', '#3DDC84', '#F0445A'][i], mark: (CONTEST.thumb && CONTEST.thumb.mark) || autoMark(CONTEST.name) }; },
  goLive: () => setLive(true), end: () => edEndShow(), links: () => CONTEST.id ? contestLinks(CONTEST) : null, cam: () => !!camStream,
  instruments: () => Object.values(SP.INSTRUMENTS), toast: m => toast(m), led: tx => ED.sevenSeg(tx), ic: k => ED.ic(k), mark: px => ED.mark(px), vmark: v => ED.vmark(v),
  clock: () => clockOf(UI.t) + ' ET', ledNow: () => { const cs = contestState(UI.t, FIELD(), (x, tt) => SP.seatBook(M, x, tt)); return fmtLeft(cs.onBreak ? cs.toNext : cs.left); },
  after: () => { try { ED.paint(); } catch (e) {} } });
renderLive = function(){ GL.render(); };

/* R141 · a seat link opens the seat check first, in every format */
try { if (typeof SESSION !== 'undefined' && typeof ROLE !== 'undefined' && SESSION.role === ROLE.SEAT && typeof ONBOARD !== 'undefined' && !ONBOARD.ready()) setTimeout(() => ONBOARD.open(), 900); } catch (e) {}
