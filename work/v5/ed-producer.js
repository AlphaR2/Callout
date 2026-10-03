/* =====================================================================
   EarnDuel V5 · the Producer frame (Producer V4.2, Figma 118:16143; phone 83:8238).
   Same rule as every skin before it: nothing is rebuilt. The console's own parts (the hot zone,
   the tally, the contestant tiles, the air control, the clock, the contest's name, the band,
   the settings, the tools drawer) are MOVED into this frame by id, and every control here calls
   the function the V3 console called. New here: the on-air-now list, the layer dock, the sources
   bar's preview/take, the L3 cryptex and L4 moments pickers, the L5 alert queue, and the right
   rail's panels. Social, integrity, sponsors and clips have no service behind them yet: they
   read the rider pool and the ledgers, and say SIMULATED.
   ===================================================================== */
var PED = (function(){
  const esc = ovEsc, ic = k => ED.ic(k), V3 = () => window.__V3;
  const railHit = k => { const i = V3().RAIL.findIndex(c => c.k === k); if (i >= 0) V3().railStops[i].click(); };
  const railOn = k => { const c = V3().RAIL.find(x => x.k === k); try { return c && c.on ? !!c.on() : !!ENGINE.air[k]; } catch (e) { return false; } };
  const S = { pvw: null, tab: 'director', layout: 'pip', lock: false, pop: null, alerts: [], held: false, seen: {}, fired: 0, lastLead: null, clips: [] };
  const LAYERS = [
    { k: 'L1', lbl: 'L1 Bug', icon: 'layers', on: () => !!ENGINE.air.bug, go: () => takeAir('bug') },
    { k: 'L2', lbl: 'L2 Scorebug', icon: 'shape', on: () => !!ENGINE.air.sb || !!ENGINE.air.tk || !!ENGINE.air.pt, go: () => pop('l2') },
    { k: 'L3', lbl: 'L3 Lower thirds', icon: 'lowerThird', on: () => !!(ENGINE.air.l3 || ENGINE.air.rg || ENGINE.air.lb || ENGINE.air.sh), go: () => pop('l3') },
    { k: 'L4', lbl: 'L4 Moments', icon: 'trophy', on: () => !!ENGINE.air.mo, go: () => pop('l4') },
    { div: true },
    { k: 'cam', lbl: 'Camera', icon: 'video', on: () => railOn('cam'), go: () => railHit('cam') },
    { k: 'mic', lbl: 'Mic', icon: 'mic', on: () => railOn('mic'), go: () => railHit('mic') },
    { k: 'screen', lbl: 'Screen', icon: 'screen', on: () => railOn('screen'), go: () => railHit('screen') },
    { k: 'rec', lbl: 'Record', icon: 'record', on: () => railOn('rec'), rec: true, go: () => railHit('rec') },
    { k: 'set', lbl: 'Settings', icon: 'settings', on: () => $('pdSet').classList.contains('on'), go: () => pop('set') } ];
  const TABS = [['director', 'Director'], ['room', 'Room'], ['social', 'Social'], ['integrity', 'Integrity'], ['sponsors', 'Sponsors'], ['seats', 'Seats'], ['motion', 'Motion'], ['clips', 'Clips'], ['kit', 'Show kit']];
  const TOOLS = [['dir', 'Contests'], ['air', 'Beats'], ['replay', 'Replay'], ['standings', 'Standings'], ['facts', 'Readers'], ['multi', 'Multiview'], ['evals', 'Evals'], ['build', 'Build']];
  let root, el = {};
  const btn = d => '<button class="tbi' + (d.k === 'L3' ? ' wide' : '') + '" data-lay="' + d.k + '" aria-pressed="false">' + ic(d.icon) + '<span>' + d.lbl + '</span></button>';

  function build(){
    const sprite = document.createElement('div'); sprite.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>' + ED_MARK + '</defs></svg>'; document.body.appendChild(sprite.firstChild);
    root = document.createElement('div'); root.id = 'pd';
    root.innerHTML =
      '<div class="lcol">' +
        '<header id="pdHud"></header>' +
        '<div id="pdPill"><div class="l"><div class="t"><b id="pdPillNm">—</b><span class="badge" id="pdPillBadge">DRAFT</span></div><span id="pdPillSub">PROGRAM</span></div><span id="pdPillLed"></span><button class="airmini" id="pdAirMini" aria-label="Go live">' + ic('record') + '</button></div>' +
        '<div id="pdPgmH"><b>PROGRAM</b><span class="badge" id="pdPgmBadge">STANDBY</span><span id="pdPgmSpec">1920×1080 · 30 fps</span></div>' +
        '<div id="pdRow"><div id="pdMon" class="pmon"><span id="pdPgmTag">PGM · STAGE</span></div>' +
          '<section id="pdOnAir" aria-label="On air now"><div class="h"><b>On air now</b><i class="dot"></i></div><div id="pdOnAirRows"></div></section></div>' +
        '<div id="pdProg"><div class="bars" id="pdProgBars"></div><i class="ph" id="pdProgHead"></i></div>' +
        '<div id="pdTl" class="idle"><div class="hd"><span class="clk" id="pdTlClk">—</span><span class="mid" id="pdTlMid">THE DESK IS QUIET</span><span class="st" id="pdTlSt">—</span></div><div class="track" id="pdTrack"><div class="segs" id="pdTlSegs"></div><div class="ticks"></div><i class="head" id="pdTlHead"></i></div></div>' +
        '<section id="pdSrc" aria-label="Sources"><div class="lab"><b>SOURCES</b><i>BY SCORE</i></div><div id="pdTiles"></div>' +
          '<button id="pdTake" class="take" title="Click a source to preview it, then TAKE to cut it to air">TAKE</button></section>' +
        '<nav id="pdDock" aria-label="Layers and production">' + LAYERS.map(d => d.div ? '<span class="div"></span>' : btn(d)).join('') + '</nav>' +
      '</div>' +
      '<aside class="rcol">' +
        '<section id="pdSess"><div class="top"><div class="id"><div class="nmrow" id="pdNm"></div><span class="badge" id="pdBadge">DRAFT</span><span class="reg" id="pdReg">—</span><div class="fld" id="pdFld"></div></div><div class="clock" id="pdClock"></div></div><div class="air" id="pdAir"></div><button class="tbi" id="pdAutoMini" aria-pressed="false">' + ic('auto') + '<span>Auto</span></button></section>' +
        '<div id="pdTabs" role="tablist">' + TABS.map(t => '<button role="tab" data-tab="' + t[0] + '" aria-selected="false">' + t[1] + '</button>').join('') + '</div>' +
        '<section id="pdPanel"></section>' +
        '<section id="pdAlerts" aria-label="Alert queue"><div class="h"><b>Alert queue · L5</b><span class="pill" id="pdAlMode">AUTO</span></div><div id="pdAlRows"></div><div class="btns"><button id="pdSkip">SKIP</button><button id="pdHoldQ">HOLD QUEUE</button><button id="pdFire" class="volt">FIRE NEXT</button></div></section>' +
      '</aside>' +
      '<div id="pdDeck" aria-label="Graphics deck"><i class="lab">GRAPHICS DECK</i><div class="grid">' + OV_MO.slice(0, 4).map((m, i) => '<button class="gd" data-mo="' + m[0] + '"><span class="th ' + m[0] + '"></span><span class="ft"><i>F' + (i + 1) + '</i><b>' + m[1] + '</b><em></em></span></button>').join('') + '</div></div>' +
      '<div id="pdChips" aria-label="Lower thirds">' + OV_L3.slice(1, 8).map((m, i) => '<button data-l3="' + m[0] + '"><i>' + (i + 1) + '</i>' + m[1] + '</button>').join('') + '</div>' +
      '<nav id="pdTabbar" aria-label="Producer">' + [['program', 'Program', 'video'], ['deck', 'Deck', 'layers'], ['social', 'Social', 'board'], ['clips', 'Clips', 'user'], ['tools', 'Tools', 'settings']].map(t => '<button class="tbi" data-pt="' + t[0] + '" aria-pressed="false">' + ic(t[2]) + '<span>' + t[1] + '</span></button>').join('') + '</nav>' +
      /* popovers: L2, L3 cryptex, L4 moments, settings and tools */
      '<div class="pdpop" id="pdL2" role="dialog" aria-label="L2 · scorebug and strips"><div class="h"><b>L2 · SCOREBUG AND STRIPS</b><button class="x" data-popx>' + ic('close') + '</button></div><div class="opts">' + [['sb', 'Scorebug'], ['tk', 'Live tape'], ['pt', 'Partner markets']].map(o => '<button data-air="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>').join('') + '</div></div>' +
      '<div class="pdpop crx" id="pdL3" role="dialog" aria-label="L3 · lower thirds"><b class="t">L3 · LOWER THIRDS</b><div class="pv" id="pdL3Pv"></div><i class="pvc" id="pdL3Cap">PREVIEW</i><div class="drums"><span class="band"></span>' +
        '<div class="dr" data-dr="kind"><i>GRAPHIC</i></div><div class="dr" data-dr="size"><i>SIZE</i></div><div class="dr" data-dr="pos"><i>POSITION</i></div></div>' +
        '<div class="also">' + [['lb', 'Leaderboard'], ['sh', 'Shape'], ['rg', 'Market'], ['pip', 'Camera box']].map(o => '<button data-also="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>').join('') + '</div>' +
        '<i class="hint">SCROLL OR DRAG A DRUM · CLICK THE BAND OR PRESS TAKE</i><div class="bt"><button id="pdL3Out">TAKE OUT</button><button id="pdL3Take" class="take">TAKE</button></div></div>' +
      '<div class="pdpop" id="pdL4" role="dialog" aria-label="L4 · moments"><div class="h"><b>L4 · MOMENTS</b><button class="x" data-popx>' + ic('close') + '</button></div><div class="opts">' + OV_MO.map(m => '<button data-mo="' + m[0] + '" aria-pressed="false">' + m[1] + '</button>').join('') + '</div><div class="bt"><button id="pdL4Out">TAKE OUT</button></div><p>A moment hides the L3 graphics while it is up.</p></div>' +
      '<div class="pdpop" id="pdSet" role="dialog" aria-label="Settings and tools"><div class="h"><b>SETTINGS</b><button class="x" data-popx>' + ic('close') + '</button></div><div id="pdSetBody"></div><b class="sub">TOOLS</b><div class="tools">' + TOOLS.map(t => '<button data-tool="' + t[0] + '">' + t[1] + '</button>').join('') + '</div></div>';
    document.body.insertBefore(root, document.body.firstChild);
    document.body.classList.add('pd');
    ['Hud', 'Mon', 'PgmBadge', 'PgmSpec', 'PgmTag', 'OnAirRows', 'Tl', 'TlClk', 'TlMid', 'TlSt', 'TlSegs', 'TlHead', 'Track', 'Tiles', 'Dock', 'Nm', 'Badge', 'Reg', 'Fld', 'Clock', 'Air', 'Tabs', 'Panel', 'AlRows', 'AlMode', 'ProgBars', 'ProgHead', 'PillNm', 'PillBadge', 'PillSub', 'PillLed', 'AirMini'].forEach(k => el[k.charAt(0).toLowerCase() + k.slice(1)] = $('pd' + k));
    /* move, never copy */
    el.hud.appendChild($('v2band')); $('v2band').hidden = false;
    el.mon.insertBefore($('hotzone'), el.mon.firstChild); el.mon.appendChild($('hottally'));
    el.track.appendChild($('v2tl'));
    el.tiles.appendChild($('v3strips'));
    el.nm.appendChild($('hContest'));
    el.fld.append($('hIn'), $('hInCap'));
    el.clock.append($('hBig'), $('hCap'));
    el.air.appendChild($('v3air'));
    $('pdSetBody').appendChild(document.querySelector('#v3 .setpanel'));
    document.body.appendChild($('prodRail'));
    el.tlMid.textContent = ''; if ($('hemTx')) el.tlMid.appendChild($('hemTx'));
    wire(); fit(true); addEventListener('resize', () => fit(true));
    paint(); setInterval(paint, 250); setInterval(alertTick, 500);
  }

  /* ---------------- layout ---------------- */
  /* the frame is measured only when something that sizes it changed: the paint loop used to clear and re-measure the
     monitor four times a second, which shifted the session row (and the Go live control in it) under the producer's finger */
  let fitKey = '';
  const fitSig = lay => { const lc = root.querySelector('.lcol'), row = $('pdRow'), ss = $('pdSess'); return [innerWidth, innerHeight, lay, lc ? lc.clientHeight : 0, lc ? lc.scrollHeight : 0, row ? row.clientWidth : 0, ss ? ss.offsetHeight : 0].join('|'); };
  function fit(force){ const W = innerWidth, H = innerHeight, lay = W >= 1100 ? 'desktop' : H > W ? 'portrait' : 'landscape'; if (document.body.dataset.layout !== lay) document.body.dataset.layout = lay;
    if (force !== true && fitSig(lay) === fitKey) return; fit.n = (fit.n || 0) + 1;
    /* desktop: the programme monitor gives up height so the sources bar and the dock always sit on screen (the frame is measured, never guessed) */
    const mon = $('pdMon'), lc = root.querySelector('.lcol'); if (mon && lc) { mon.style.width = ''; mon.style.flex = '';
      if (lay === 'desktop') { const room = lc.clientHeight, need = lc.scrollHeight, hz0 = $('hotzone').getBoundingClientRect().height, over = need - room;
        if (over > 1) { const h = Math.max(200, hz0 - over), w = Math.floor(h * 16 / 9); mon.style.flex = '0 0 ' + w + 'px'; mon.style.width = w + 'px'; } }
      else if (lay === 'landscape') { const row = $('pdRow'), cw = row.clientWidth, other = $('pdProg').offsetHeight + $('pdSess').offsetHeight + 16 + 20, h = Math.max(120, H - other), w = Math.floor(Math.min(cw, h * 16 / 9)); mon.style.width = w + 'px'; } }
    const hz = $('hotzone'); if (hz) { const s = (hz.clientWidth / 1920).toFixed(5); if (hz.style.getPropertyValue('--ov-s') !== s) hz.style.setProperty('--ov-s', s); }
    fitKey = fitSig(lay); }
  function pop(k){ const map = { l2: 'pdL2', l3: 'pdL3', l4: 'pdL4', set: 'pdSet' }, id = map[k], was = $(id).classList.contains('on'); Object.values(map).forEach(x => $(x).classList.remove('on')); if (!was) { $(id).classList.add('on'); S.pop = k; if (k === 'l3') paintCryptex(); if (k === 'set') { const sp = document.querySelector('.setpanel'); sp.hidden = false; sp.querySelectorAll('input').forEach(inp => { const x = V3_SET.find(y => y.k === inp.dataset.k); inp.value = x.get(); inp.nextElementSibling.textContent = x.fmt(x.get()); }); } } else S.pop = null; paint(); }

  /* ---------------- wiring ---------------- */
  function wire(){
    el.dock.addEventListener('click', e => { const b = e.target.closest('[data-lay]'); if (!b) return; LAYERS.find(d => d.k === b.dataset.lay).go(); setTimeout(paint, 30); });
    root.querySelectorAll('[data-popx]').forEach(b => b.addEventListener('click', () => pop(S.pop)));
    $('pdL2').addEventListener('click', e => { const b = e.target.closest('[data-air]'); if (b) { takeAir(b.dataset.air); paint(); } });
    $('pdL4').addEventListener('click', e => { const b = e.target.closest('[data-mo]'); if (b) { OV.mo.kind = b.dataset.mo; OV.mo.at = performance.now(); takeAir('mo', true); render(true); paint(); } });
    $('pdL4Out').addEventListener('click', () => { takeAir('mo', false); render(true); paint(); });
    $('pdSet').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (!b) return; openTool(b.dataset.tool); });
    $('pdDeck').addEventListener('click', e => { const b = e.target.closest('[data-mo]'); if (!b) return; const same = ENGINE.air.mo && OV.mo.kind === b.dataset.mo; OV.mo.kind = b.dataset.mo; OV.mo.at = performance.now(); takeAir('mo', !same); render(true); paint(); });
    $('pdChips').addEventListener('click', e => { const b = e.target.closest('[data-l3]'); if (!b) return; const same = ENGINE.air.l3 && OV.l3.kind === b.dataset.l3; OV.l3.kind = b.dataset.l3; takeAir('l3', !same); render(true); paint(); });
    $('pdAutoMini').addEventListener('click', () => { AUTO.toggle(); setTimeout(paint, 30); });
    $('pdTabbar').addEventListener('click', e => { const b = e.target.closest('[data-pt]'); if (!b) return; const k = b.dataset.pt; document.body.dataset.ptab = k; if (k === 'social' || k === 'clips') { S.tab = k; paintPanel(true); } if (k === 'tools') pop('set'); paint(); });
    el.tabs.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; paintPanel(true); paint(); });
    el.onAirRows.addEventListener('click', e => { const b = e.target.closest('[data-out]'); if (!b) return; const k = b.dataset.out; if (k === 'pip') railHit('pip'); else takeAir(k, false); render(true); paint(); });
    /* sources: a click previews, TAKE cuts. The tile's own handler is the cut, so it runs on TAKE and nowhere else. */
    el.tiles.addEventListener('click', e => { const cap = e.target.closest('.ccap'); if (!cap || cap._take) return; const strip = cap.closest('.strip'); if (!strip || (strip._seat && strip._seat.caller)) return; e.stopPropagation(); S.pvw = strip; paint(); }, true);
    $('pdTake').addEventListener('click', () => take());
    $('pdSkip').addEventListener('click', () => { const q = S.alerts.findIndex(a => a.status === 'queued'); if (q >= 0) S.alerts.splice(q, 1); paint(); });
    $('pdHoldQ').addEventListener('click', () => { S.held = !S.held; paint(); });
    $('pdFire').addEventListener('click', () => fireNext(true));
    el.airMini.addEventListener('click', () => { const a = V3().AIR; if (UI.live) a.hold(); else if (!a.on()) {} paint(); });
    /* the timeline: the V2 ruler is laid over ours, so a drag scrubs exactly as before */
    /* the cryptex */
    $('pdL3').addEventListener('click', e => { const it = e.target.closest('[data-dv]'); if (it) { OV.l3[it.parentElement.dataset.dr] = it.dataset.dv; paintCryptex(); render(true); return; } const al = e.target.closest('[data-also]'); if (al) { if (al.dataset.also === 'pip') railHit('pip'); else takeAir(al.dataset.also); render(true); paintCryptex(); } if (e.target.closest('.band')) take3(); });
    $('pdL3').querySelectorAll('.dr').forEach(dr => dr.addEventListener('wheel', ev => { ev.preventDefault(); if (dr._w && performance.now() - dr._w < 160) return; dr._w = performance.now(); stepDrum(dr.dataset.dr, ev.deltaY > 0 ? 1 : -1); }, { passive: false }));
    $('pdL3Take').addEventListener('click', take3); $('pdL3Out').addEventListener('click', () => { takeAir('l3', false); takeAir('rg', false); render(true); paintCryptex(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.pop) pop(S.pop); if (/^F[1-4]$/.test(e.key) && !e.target.closest('input')) { e.preventDefault(); const m = OV_MO[+e.key.slice(1) - 1]; OV.mo.kind = m[0]; OV.mo.at = performance.now(); takeAir('mo', true); render(true); } });
  }
  function take(){ const s = S.pvw; if (!s) { toast('CLICK A SOURCE TO PREVIEW IT FIRST'); return; } const cap = s.querySelector('.ccap'); cap._take = true; cap.click(); cap._take = false; S.pvw = null; S.clips.unshift({ at: UI.t, w: performance.now(), t: 'Cut to ' + (s._seat ? ovFirst(s._seat) : 'the stage'), seat: s._seat ? s._seat.id : null }); paint(); }
  function take3(){ takeAir('l3', true); render(true); paintCryptex(); toast('L3 · ' + OV_L3.find(x => x[0] === OV.l3.kind)[1].toUpperCase() + ' ON AIR'); }
  const DR = { kind: OV_L3, size: [['S', 'S'], ['M', 'M'], ['L', 'L']], pos: [['bl', 'Bottom-left'], ['bc', 'Bottom-centre'], ['lt', 'Left third']] };
  function stepDrum(k, d){ const v = DR[k], i = v.findIndex(x => x[0] === OV.l3[k]); OV.l3[k] = v[Math.max(0, Math.min(v.length - 1, i + d))][0]; paintCryptex(); render(true); }
  function paintCryptex(){ const p = $('pdL3'); if (!p) return; p.querySelectorAll('.dr').forEach(dr => { const k = dr.dataset.dr, v = DR[k], i = v.findIndex(x => x[0] === OV.l3[k]); let h = '<i>' + ({ kind: 'GRAPHIC', size: 'SIZE', pos: 'POSITION' })[k] + '</i>'; for (let o = -2; o <= 2; o++) { const x = v[i + o]; h += '<span class="r r' + Math.abs(o) + '"' + (x ? ' data-dv="' + x[0] + '"' : '') + '>' + (x ? esc(x[1]) : '') + '</span>'; } dr.innerHTML = h; });
    const pv = $('pdL3Pv'); pv.innerHTML = '<div class="edov mini" data-l3pos="' + OV.l3.pos + '" data-l3size="' + OV.l3.size + '"><div class="ovz zl3 on">' + ovLower(OV.l3.kind) + '</div></div>';
    $('pdL3Cap').textContent = 'PREVIEW · ' + OV.l3.size + ' · ' + DR.pos.find(x => x[0] === OV.l3.pos)[1].toUpperCase() + (ENGINE.air.l3 ? ' · ON AIR' : '');
    p.querySelectorAll('[data-also]').forEach(b => b.setAttribute('aria-pressed', b.dataset.also === 'pip' ? ENGINE.air.pip !== false : !!ENGINE.air[b.dataset.also])); }
  function openTool(k){ pop('set'); if (typeof dTab !== 'undefined') { dTab = k; } pTab = 'dir'; document.body.classList.add('drawer'); renderProducer(); }

  /* ---------------- the L5 alert queue: events from the ledgers and the bracket ---------------- */
  /* B0 · the event table: priority (P0 first) and hold per alert; a 600 ms gap between alerts */
  const TONES = { lead: ['amber', 'trophy', 'NEW LEADER', 1], out: ['short', 'close', 'TAPPED OUT', 0], time: ['volt', 'pause', 'TIME', 0], fill: ['long', 'arrowUp', 'BIG FILL', 3], stop: ['short', 'arrowDown', 'STOPPED OUT', 2], combo: ['violet', 'chart', '3× COMBO', 4], torn: ['signal', 'eye', 'CARD TORN', 4] }, HOLDS = { combo: 3000, out: 5000, time: 8000 }, GAP = 600;
  function push(kind, key, head, val, valTone, extra){ if (S.seen[key]) return; S.seen[key] = 1; if (kind === 'torn') S.alerts = S.alerts.filter(a => !(a.kind === 'torn' && a.status === 'queued')); const t = TONES[kind]; S.alerts.push(Object.assign({ id: key, kind, tone: t[0], icon: t[1], kicker: t[2], pri: t[3], head, val, valTone, status: 'queued', at: UI.t }, extra || {})); S.alerts.sort((a, b) => (a.status === 'air' ? -1 : 0) - (b.status === 'air' ? -1 : 0) || a.pri - b.pri || a.at - b.at); if (S.alerts.length > 12) S.alerts = S.alerts.filter(a => a.status === 'air').concat(S.alerts.filter(a => a.status !== 'air').slice(0, 11)); }
  function scan(){ if (CONTEST.startedAt === null || (typeof AUTO !== 'undefined' && AUTO.engine)) return;   /* the auto-producer is the detector now (R70) */ const rs = rows || standingsLive(UI.t), lead = rs.find(r => !r.out);
    if (lead && S.lastLead && S.lastLead !== lead.seat.id && lead.book.trades) push('lead', 'lead|' + lead.seat.id + '|' + Math.floor(UI.t / 60000), ovFirst(lead.seat) + ' takes #1', ovMoney(lead.book.net), ovTone(lead.book.net));
    if (lead) S.lastLead = lead.seat.id;
    FIELD().forEach(seat => { if (seat.outAt && seat.outAt <= UI.t) push('out', 'out|' + seat.id, ovFirst(seat) + (seat.human ? ' are' : ' is') + ' eliminated', ovMoney(SP.seatBook(M, seat, UI.t).net), 'dn');
      let run = 0; seat.entries.forEach(e => { if (e.kind !== 'back' || e.t > UI.t || e.t === Infinity) return; const j = SP.ticketOutcomeAt(M, e.call, UI.t); if (j.outcome === 'OPEN' || j.at > UI.t || UI.t - j.at > 120000) { if (j.outcome === 'TOOK') run++; else if (j.outcome !== 'OPEN') run = 0; return; } const pnl = e.amt * e.lev * j.pts / e.call.stop;
        if (j.outcome === 'TOOK') { run++; if (pnl >= 500) push('fill', 'fill|' + seat.id + '|' + e.call.id, ovFirst(seat) + ' banks the take', ovMoney(pnl), 'up'); if (run === 3) push('combo', 'combo|' + seat.id + '|' + e.call.id, ovFirst(seat) + ' is on a run', ovMoney(pnl), 'up'); }
        else { run = 0; if (j.outcome === 'STOPPED') push('stop', 'stop|' + seat.id + '|' + e.call.id, ovFirst(seat) + '’s stop is hit', ovMoney(pnl), 'dn'); } }); });
    const cs = ovCs(); cs.cuts.forEach(c => push('time', 'time|' + c.round, 'Round ' + c.round + ' is over', String(CONTEST.roundMin).padStart(2, '0') + ':00', 'volt', { time: true }));
    SEAL.openCalls && SEAL.openCalls().forEach(c => push('torn', 'torn|' + c.id, (c.instrument || SP.SYMBOL) + ' · ' + c.side, fmtClockS(c.consent), 'sg')); }
  function fireNext(manual){ const cur = S.alerts.find(a => a.status === 'air'); if (cur) { cur.status = 'done'; S.alerts = S.alerts.filter(a => a !== cur); S.doneAt = performance.now(); } const nx = S.alerts.find(a => a.status === 'queued'); if (!nx) { OV.alert = null; takeAir('al', false); if (manual) toast('THE QUEUE IS EMPTY'); render(true); return; } nx.status = 'air'; nx.upAt = performance.now(); OV.alert = nx; takeAir('al', true); S.fired++; S.clips.unshift({ at: UI.t, w: performance.now(), t: nx.kicker + ' · ' + nx.head, alert: { kind: nx.kind, head: nx.head, val: nx.val } }); if (S.clips.length > 30) S.clips.length = 30; render(true); }
  function alertTick(){ if (typeof AUTO !== 'undefined' && AUTO.engine && AUTO.mode !== 'manual') return;   /* AUTO owns the L5 queue unless the producer is in MANUAL (R78) */
    try { scan(); } catch (e) {} const cur = S.alerts.find(a => a.status === 'air'); const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ed-motion-scale')) || 1; if (cur && performance.now() - cur.upAt > (HOLDS[cur.kind] || 4000) * ms) { const c0 = S.alerts.find(a => a.status === 'air'); if (c0) { c0.status = 'done'; S.alerts = S.alerts.filter(a => a !== c0); S.doneAt = performance.now(); } OV.alert = null; takeAir('al', false); render(true); return; } if (!cur && S.doneAt && performance.now() - S.doneAt < GAP * ms) return; if (!cur && !S.held && UI.auto !== false && S.alerts.some(a => a.status === 'queued')) fireNext(false); if (!cur && ENGINE.air.al && !S.alerts.some(a => a.status === 'air')) { OV.alert = null; takeAir('al', false); render(true); } }

  /* ---------------- the paint ---------------- */
  const onAirList = () => { const L = []; if (ENGINE.air.bug) L.push(['L1', 'Bug', 'bug']); if (ENGINE.air.sb) L.push(['L2', 'Scorebug', 'sb']); if (ENGINE.air.tk) L.push(['L2', 'Live tape', 'tk']); if (ENGINE.air.pt) L.push(['L2', 'Partner markets', 'pt']);
    if (ENGINE.air.l3) L.push(['L3', 'Lower third · ' + ((OV_L3.find(x => x[0] === OV.l3.kind) || [0, ({ dd: 'Drawdown', floor: 'On the floor', lb: 'Leaderboard' })[OV.l3.kind] || OV.l3.kind])[1]), 'l3']); if (ENGINE.air.rg) L.push(['L3', 'Market · regime', 'rg']); if (ENGINE.air.lb) L.push(['L3', 'Leaderboard', 'lb']); if (ENGINE.air.sh) L.push(['L3', 'Shape', 'sh']);
    if (ENGINE.air.pip !== false && PROGRAM.seat) L.push(['L3', 'Camera box', 'pip']); if (ENGINE.air.mo) L.push(['L4', OV_MO.find(x => x[0] === OV.mo.kind)[1], 'mo']); if (ENGINE.air.al && OV.alert) L.push(['L5', 'Alert · ' + OV.alert.kicker.toLowerCase(), 'al']); return L; };
  function paint(){ { const au = typeof AUTO !== 'undefined' && AUTO.mode === 'auto'; if (document.body.classList.contains('dir-auto') !== au) { document.body.classList.toggle('dir-auto', au); const lb = document.querySelector('#pdSrc .lab'); if (lb) lb.innerHTML = au ? '<b>MULTIVIEW</b><i>AUTO CUTS · TAP TO OVERRIDE</i>' : '<b>SOURCES</b><i>BY SCORE</i>'; } } /* R169 · in Auto the sources are a watch strip, not a switcher */
    const cs = ovCs(), live = !!UI.live, started = CONTEST.startedAt !== null, held = started && !UI.playing, rec = typeof REC !== 'undefined' && REC.on, rs = rows || standingsLive(UI.t);
    fit();
    /* program header */
    el.pgmBadge.className = 'badge ' + (live ? 'live' : rec ? 'live' : ''); el.pgmBadge.innerHTML = live ? '<i></i>ON AIR' : rec ? '<i></i>REC' : 'STANDBY';
    el.pgmSpec.textContent = '1920×1080 · 30 fps' + (rec && $('v2tc') ? ' · ' + $('v2tc').textContent : '');
    el.pgmTag.textContent = 'PGM · ' + (PROGRAM.seat ? (PROGRAM.seat.human ? 'YOU' : ovFirst(PROGRAM.seat).toUpperCase()) + ($('program') && ($('program').dataset.src === 'camera' || $('program').dataset.src === 'camslate') ? ' · CAMERA' : $('program') && $('program').dataset.src === 'screen' ? ' · SCREEN' : (ENGINE.air.pip !== false ? ' + CAM' : '')) : camStream ? 'CAM · STAGE' : 'STAGE');
    /* on air now */
    const oa = onAirList(), oh = oa.map(r => '<div class="r"><i>' + r[0] + '</i><span>' + esc(r[1]) + '</span><button data-out="' + r[2] + '" aria-label="Take ' + esc(r[1]) + ' off air">✕</button></div>').join('') || '<div class="r empty"><span>Nothing on air but the program</span></div>';
    if (el.onAirRows._h !== oh) { el.onAirRows._h = oh; el.onAirRows.innerHTML = oh; }
    /* dock */
    el.dock.querySelectorAll('[data-lay]').forEach(b => { const d = LAYERS.find(x => x.k === b.dataset.lay), on = !!d.on(); b.classList.toggle('on', on); b.classList.toggle('rec', !!d.rec); b.setAttribute('aria-pressed', ({ l2: 'L2', l3: 'L3', l4: 'L4', set: 'set' })[S.pop] === d.k); });
    $('pdL2').querySelectorAll('[data-air]').forEach(b => b.setAttribute('aria-pressed', !!ENGINE.air[b.dataset.air]));
    $('pdL4').querySelectorAll('[data-mo]').forEach(b => b.setAttribute('aria-pressed', !!ENGINE.air.mo && OV.mo.kind === b.dataset.mo));
    $('pdDeck').querySelectorAll('[data-mo]').forEach(b => { const on = !!ENGINE.air.mo && OV.mo.kind === b.dataset.mo; b.classList.toggle('armed', on); b.querySelector('em').textContent = on ? 'ON AIR' : 'READY'; });
    $('pdChips').querySelectorAll('[data-l3]').forEach(b => b.setAttribute('aria-pressed', !!ENGINE.air.l3 && OV.l3.kind === b.dataset.l3));
    { const on = typeof AUTO !== 'undefined' ? AUTO.mode !== 'manual' : false; $('pdAutoMini').classList.toggle('on', on); $('pdAutoMini').setAttribute('aria-pressed', on); }
    document.querySelectorAll('#pdTabbar [data-pt]').forEach(b => b.setAttribute('aria-pressed', (document.body.dataset.ptab || 'program') === b.dataset.pt));
    /* sources: PGM/PVW tallies and score rings on the V3 tiles */
    const strips = [...document.querySelectorAll('#v3strips .strip')]; if (S.pvw && !strips.includes(S.pvw)) S.pvw = null;
    strips.forEach(s => { const seat = s._seat, caller = seat && seat.caller, pgm = !caller && (seat ? PROGRAM.seat === seat : !PROGRAM.seat), r = seat && !caller ? rs.find(x => x.seat === seat) : null; s.classList.toggle('pgm', pgm); s.classList.toggle('pvw', S.pvw === s && !pgm);
      let tg = s.querySelector('.pdtag'); if (!tg) { tg = document.createElement('i'); tg.className = 'pdtag'; s.appendChild(tg); } tg.textContent = pgm ? 'PGM' : S.pvw === s ? 'PVW' : '';
      let rg = s.querySelector('.pdring'); if (r) { const h = ovRing(r.book.ed); if (!rg) { rg = document.createElement('span'); rg.className = 'pdring'; s.appendChild(rg); } if (rg._h !== h) { rg._h = h; rg.innerHTML = h; } } else if (rg) rg.remove(); });
    /* session header */
    const ph = contestPhase(CONTEST, UI.t), badge = live ? (held ? ['held', 'HELD'] : ['live', '<i></i>LIVE']) : cs.phase === 'done' ? ['done', 'DONE'] : ph === 'open' ? ['open', 'OPEN'] : ['', ph === 'draft' ? 'DRAFT' : ph.toUpperCase()];
    [el.badge, el.pillBadge].forEach(b => { b.className = 'badge ' + badge[0]; if (b._h !== badge[1]) { b._h = badge[1]; b.innerHTML = badge[1]; } });
    el.reg.textContent = (lastR ? SP.REGIMES[lastR.flow.regime].toUpperCase() + ' · STRENGTH ' + Math.round(lastR.shape.w * 100) + '%' : '') + (SESSION.role === ROLE.PRODUCER ? ' · ATTACHED' : '');
    el.pillNm.textContent = CONTEST.name; el.pillSub.textContent = 'PROGRAM · ' + ($('hCap') ? $('hCap').textContent.toUpperCase() : '');
    const hb = $('hBig'); if (hb && el.pillLed._v !== hb._v) { el.pillLed._v = hb._v; el.pillLed.innerHTML = hb.innerHTML; }
    el.airMini.classList.toggle('live', live); { const g = live ? (held ? 'play' : 'pause') : 'record'; if (el.airMini._g !== g) { el.airMini._g = g; el.airMini.innerHTML = ic(g); } } /* rebuilt only on change: a tap must land on the icon it started on */
    /* timeline + progress */
    paintTimeline(cs, started);
    /* the right rail */
    paintPanel(); paintAlerts();
  }
  function paintTimeline(cs, started){ const sc = contestSchedule(started ? CONTEST : Object.assign({}, CONTEST, { startedAt: M.t0 })), span = Math.max(1, sc.runtime), key = sc.from + '|' + sc.to + '|' + sc.segs.length;
    const kindOf = s => s.kind === 'round' && s.keep === 1 ? 'final' : s.kind, labOf = s => s.kind === 'round' ? s.name.toUpperCase() + ' · ' + s.seats + '→' + s.keep : s.kind === 'preshow' ? 'PRE' : s.kind === 'result' ? 'RESULT' : 'BREAK';
    if (el.tlSegs.dataset.k !== key) { el.tlSegs.dataset.k = key; el.tlSegs.innerHTML = sc.segs.map(s => '<span class="tseg ' + kindOf(s) + '" style="flex:' + (s.to - s.from) + ' 1 0">' + labOf(s) + '</span>').join(''); el.progBars.innerHTML = sc.segs.map(s => '<i class="' + kindOf(s) + '" style="flex:' + (s.to - s.from) + ' 1 0"></i>').join(''); }
    const pos = Math.max(0, Math.min(1, (UI.t - sc.from) / span)); el.tl.classList.toggle('idle', !started); el.tlHead.style.left = (pos * 100) + '%'; el.progHead.style.left = 'calc(' + (pos * 100) + '% - 1px)'; el.progHead.style.display = started ? '' : 'none';
    { const s2 = TIME.tlLabel(); if (el.tlClk.textContent !== s2) el.tlClk.textContent = s2; }
    el.tlSt.textContent = cs.phase === 'idle' ? Math.round(span / 60000) + ' MIN SHOW · NOT STARTED' : cs.phase === 'done' ? 'THE BRACKET IS DONE' : ((cs.roundName || cs.segName || '') + (cs.onBreak ? ' · NEXT IN ' + fmtLeft(cs.toNext) : ' · BREAK IN ' + fmtLeft(cs.left)) + (!UI.playing ? ' · HELD' : '')).toUpperCase(); }

  /* ---------------- right-rail panels ---------------- */
  function panelHTML(){ if (S.tab === 'director' && typeof AUTO !== 'undefined') return AUTO.panelHTML(); const rs = rows || standingsLive(UI.t), k = S.tab, sim = '<span class="pill sim">SIMULATED</span>';
    if (k === 'room' && typeof ED !== 'undefined' && ED.boardHTML) { const live = rs.filter(r => !r.out).length; return '<div class="h"><b>The room · by EarnDuel Score</b><span class="pill volt">' + (CONTEST.startedAt !== null ? live + ' LIVE' : rs.length + ' SEATED') + '</span></div>' + ED.boardHTML(rs) + '<p class="note">Tap a row for the seat: camera, proof, the card they hold, copy capacity. The same room the players see.</p>'; } /* R156 · the Arena’s accordion, in the Producer */
    if (k === 'kit' && typeof KIT !== 'undefined') { const ps = KIT.seats(), sh = KIT.show(); return '<div class="h"><b>Show kit</b><span class="pill volt">PRINT · SOCIAL · IDENTITY</span></div><p>Boarding passes, wallet passes, email invites, posts and stories for every seat; credentials, placards and the print spec for the day; the contest thumbnail; the lockups, the app icon and the sticker sheet. Generated from ' + esc(sh.name) + ', ' + ps.length + ' seats.</p>' + ps.slice(0, 4).map(p => '<div class="it"><div><b>' + esc(p.seat + ' · ' + p.name) + '</b><i>' + esc(p.serial + ' · ' + p.tier.toUpperCase()) + '</i></div></div>').join('') + '<div class="it"><button class="pill volt" data-kit-open>OPEN THE SHOW KIT</button></div>'; }
    if (k === 'social') { const watch = 1800 + rs.length * 90 + Math.round(Object.values(RIDERS.picks).reduce((a, p) => a + p.crowd, 0) / 3), copying = rs.reduce((a, r) => a + ovCopiers(r.seat), 0), top = rs.slice().sort((a, b) => ovCopiers(b.seat) - ovCopiers(a.seat))[0];
      return '<div class="h"><b>Social pulse</b>' + sim + '</div><div class="st4"><div><i>WATCHING</i><b>' + watch.toLocaleString() + '</b></div><div><i>COPYING</i><b>' + copying.toLocaleString() + '</b></div><div><i>SHARES/MIN</i><b>' + (12 + S.fired * 2) + '</b></div><div><i>NEW TODAY</i><b>' + (300 + rs.length * 40) + '</b></div></div>' +
        (top ? '<div class="it"><div><b>Copy wave · ' + esc(ovFirst(top.seat)) + '</b><i>' + ovCopiers(top.seat) + ' COPYING</i></div><button class="pill red" data-l3go="copy">READY TO AIR</button></div><div class="it"><div><b>Most copied tonight</b><i>' + esc(ovFirst(top.seat).toUpperCase()) + ' · ' + ovCopiers(top.seat) + '</i></div><button class="pill sg" data-l3go="proof">PROOF</button></div>' : '') +
        '<div class="it"><div><b>Share card trending</b><i>' + esc(rs[1] ? ovFirst(rs[1].seat).toUpperCase() + ' ' + ovMoney(rs[1].book.net) : '—') + '</i></div><button class="pill vi" data-l3go="trader">TRADER</button></div>'; }
    if (k === 'integrity') { const row = r => { const n = ovCopiers(r.seat), c = r.book.open.map(o => o.e.call)[0] || CALLS.filter(x => x.born <= UI.t).slice(-1)[0], cap = c ? RIDERS.capOf(c) : 1, used = Math.min(1, n * RIDERS.ticket / Math.max(1, cap)), lead = rs.find(x => !x.out), gap = lead ? lead.book.ed - r.book.ed : 0, flag = r.book.ddPct > 10 ? 1 : 0;
        return '<div class="ir"><b>' + esc(ovFirst(r.seat)) + '</b><span class="cap"><i class="' + (used > .85 ? 'am' : '') + '" style="width:' + Math.round(used * 100) + '%"></i></span><em class="' + (gap > 3 ? 'dn' : 'up') + '">' + gap.toFixed(1) + ' pt</em><u class="' + (flag ? 'dn' : '') + '">' + (flag || '—') + '</u></div>'; };
      const worst = rs.filter(r => !r.out).sort((a, b) => b.book.ddPct - a.book.ddPct)[0];
      return '<div class="h"><b>Integrity</b><span class="pill am">PRODUCER ONLY</span>' + sim + '</div><div class="ich"><span>TRADER</span><span>CAPACITY</span><span>GAP</span><span>FLAGS</span></div>' + rs.slice(0, 6).map(row).join('') +
        (worst && worst.book.ddPct > 10 ? '<div class="ialert"><span>' + esc(ovFirst(worst.seat)) + ': drawdown ' + worst.book.ddPct.toFixed(1) + '% of the 15% cap. Copy capacity auto-reduced to 50%.</span><button data-tool-standings>REVIEW</button></div>' : '') + '<p>Aggregates only. The producer never sees an individual copier’s position.</p>'; }
    if (k === 'sponsors') { const offers = GL ? GL.state.fund.offers : [], spons = GL ? GL.state.spons : 'off';
      return '<div class="h"><b>Sponsor inventory</b><span class="pill volt">REVENUE</span>' + sim + '</div>' + (spons === 'off' ? '<p>Sponsorship is off for this show. Turn it on in Go live, step 1.</p>' : offers.map(o => '<div class="it"><div><b>' + esc(o.place.charAt(0) + o.place.slice(1).toLowerCase()) + '</b><i>' + esc(o.v) + ' · ' + (spons === 'free' ? 'FREE' : '$' + o.price.toLocaleString()) + '</i></div><span class="pill ' + (o.stage >= 5 || (spons === 'free' && o.stage >= 4) ? 'red' : o.stage === 4 ? 'sg' : '') + '">' + (o.stage >= 5 || (spons === 'free' && o.stage >= 4) ? 'ON AIR' : o.stage === 4 ? 'NEXT' : 'UNSOLD') + '</span></div>').join('')); }
    if (k === 'seats') { return (typeof CANVAS !== 'undefined' && CANVAS.on() ? CANVAS.panelHTML() : '') + '<div class="h"><b>Seats</b><i class="sub">' + FIELD().length + ' in · ' + ROOMS.waiting().length + ' waiting · 1 caller</i></div><div class="seatg">' + FIELD().map(s => { const f = seatFeeds(s); return '<div class="sg"><span class="av md' + (s.human ? ' you' : '') + '">' + esc(ovIni(s)) + '</span><b>' + esc(ovFirst(s)) + '</b><i>CAM ' + feedLabel(f.camera) + '</i><i>MIC ' + feedLabel(f.mic) + '</i><i>SCREEN ' + feedLabel(f.screen) + '</i></div>'; }).join('') + '</div>'; }
    if (k === 'motion') { const st = document.documentElement.dataset.showStyle || 'standard', rm = document.documentElement.classList.contains('rm');
      return '<div class="h"><b>Motion</b><i class="sub">SHOW STYLE SETS THE MOTION SCALE FOR THE WHOLE SHOW</i></div><div class="seg3">' + [['snappy', 'Snappy', '×0.75'], ['standard', 'Standard', '×1.0'], ['cinematic', 'Cinematic', '×1.4']].map(x => '<button data-style="' + x[0] + '" aria-pressed="' + (st === x[0]) + '"><b>' + x[1] + '</b><i>' + x[2] + '</i></button>').join('') + '</div>' +
        '<div class="presets">' + [['Slide', '420 / 240', 'sg', 'L3 lower thirds, sidebars'], ['Rise', '360 / 200', 'vi', 'L2 strips, scorebug, tickers'], ['Punch', '240 / 200', 'am', 'L5 alerts, countdown digits'], ['Lock', '520 / 280', 'volt', 'L4 versus, title cards'], ['Tear', '180 + 420 + 420', 'dn', 'Card reveals'], ['Cut', 'fade 120 / 120', '', 'Reduced motion, emergencies']].map(p => '<div class="pre"><b>' + p[0] + '</b><em class="' + p[2] + '">' + p[1] + '</em><i>' + p[3] + '</i></div>').join('') + '</div>' +
        '<label class="tg"><span>Reduced motion (all presets → Cut)</span><button data-rm aria-pressed="' + rm + '"><i></i></button></label>'; }
    /* clips */
    return '<div class="h"><b>Clips</b><i class="sub">' + S.clips.length + ' MARKED · TAP ONE TO OPEN IT</i></div><p>Every moment the director marks, every alert and every cut is a clip: the poster in 16:9, 9:16, 1:1 and 4:5, a 14 s video you can save, and a replay you can send to air. ' + (REC && REC.on ? 'Recording now: stop the take to cut clips from the picture.' : REC && REC.blob ? 'Clips inside the last take are cut from its picture.' : 'Start Record to cut clips from the picture; until then a clip is its motion poster.') + '</p><div class="cliplist">' + (S.clips.slice(0, 12).map((c, i) => typeof CLIPS !== 'undefined' ? CLIPS.rowHTML(c, i) : '<div class="it"><div><b>' + esc(c.t) + '</b></div></div>').join('') || '<div class="it"><div><b>No clips yet</b><i>MOMENTS, ALERTS AND CUTS LAND HERE</i></div></div>') + '</div><p class="pub"><span class="pill sim">SIMULATED</span> Publishing to the platforms is the media service.</p>'; }
  function paintPanel(force){ el.tabs.querySelectorAll('[data-tab]').forEach(b => { b.setAttribute('aria-selected', b.dataset.tab === S.tab); if (force && b.dataset.tab === S.tab && b.scrollIntoView) try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }); const h = panelHTML(); if (el.panel._h === h && !force) return; el.panel._h = h; el.panel.innerHTML = h; el.panel.dataset.tab = S.tab;
    el.panel.querySelectorAll('[data-kit-open]').forEach(b => b.addEventListener('click', () => KIT.open()));
    el.panel.querySelectorAll('[data-clip]').forEach(b => b.addEventListener('click', () => { const c = S.clips[+b.dataset.clip]; if (c && typeof CLIPS !== 'undefined') CLIPS.open(c); }));
    el.panel.querySelectorAll('[data-l3go]').forEach(b => b.addEventListener('click', () => { OV.l3.kind = b.dataset.l3go; takeAir('l3', true); render(true); paint(); }));
    el.panel.querySelectorAll('[data-style]').forEach(b => b.addEventListener('click', () => { document.documentElement.dataset.showStyle = b.dataset.style; paintPanel(true); }));
    el.panel.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { document.documentElement.classList.toggle('rm'); paintPanel(true); }));
    el.panel.querySelectorAll('[data-tool-standings]').forEach(b => b.addEventListener('click', () => openTool('standings')));
    if (S.tab === 'room' && typeof ED !== 'undefined' && ED.accTap) el.panel.querySelectorAll('.srow2[data-seat], [data-acc][data-seat]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); if (b.dataset.acc) ED.accAct(b.dataset.acc, b.dataset.seat); else ED.accTap(b.dataset.seat); paintPanel(true); })); }
  function paintAlerts(){ const rows2 = S.alerts.slice(0, 5), h = rows2.map(a => '<div class="r ' + (a.status === 'air' ? 'air' : '') + '"><i class="pri ' + a.tone + '">P' + a.pri + '</i><span>' + esc(a.kicker.charAt(0) + a.kicker.slice(1).toLowerCase() + ' · ' + a.head) + '</span><em class="' + (a.status === 'air' ? 'air' : a === rows2.find(x => x.status === 'queued') ? 'next' : '') + '">' + (a.status === 'air' ? 'ON AIR' : a === rows2.find(x => x.status === 'queued') ? 'NEXT' : 'QUEUED') + '</em></div>').join('') || '<div class="r empty"><span>Nothing queued · events land here as they happen</span></div>';
    if (el.alRows._h !== h) { el.alRows._h = h; el.alRows.innerHTML = h; } el.alMode.textContent = S.held ? 'HELD' : 'AUTO'; el.alMode.className = 'pill ' + (S.held ? 'am' : 'up'); $('pdHoldQ').setAttribute('aria-pressed', S.held); $('pdHoldQ').textContent = S.held ? 'RELEASE' : 'HOLD QUEUE'; }

  /* ---------------- evals: the frame's own ---------------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    const ids = ['hotzone', 'hottally', 'v2band', 'v2tl', 'v3strips', 'hContest', 'hBig', 'v3air', 'prodRail'], bad = ids.filter(id => document.querySelectorAll('[id="' + id + '"]').length !== 1);
    add('V5 · the frame moves the console\'s parts, never copies them', !bad.length && root.contains($('hotzone')) && root.contains($('v3air')) && root.contains($('v3strips')), ids.length + ' console parts live once each inside the EarnDuel frame' + (bad.length ? ' · duplicated or missing: ' + bad.join(', ') : ''));
    paint(); const oa = onAirList(), want = CARDS.filter(c => ENGINE.air[c.key] && (c.key !== 'al' || OV.alert)).length + (ENGINE.air.pip !== false && PROGRAM.seat ? 1 : 0);
    add('V5 · On air now lists exactly what is on air', oa.length === want, oa.length + ' rows · ' + oa.map(r => r[0] + ' ' + r[1]).join(', '));
    const hz = $('hotzone'), vis = [...hz.querySelectorAll('.ovz.on')].map(z => z.dataset.layer);
    add('V5 · one L5 at a time, and an L4 moment hides L3', vis.filter(l => l === '5').length <= 1 && (!ENGINE.air.mo || !vis.includes('3')), 'on screen by layer: ' + (vis.join(' ') || 'none'));
    { const was = { l3: ENGINE.air.l3, rg: ENGINE.air.rg }; takeAir('l3', true); takeAir('rg', true); const one = !(ENGINE.air.l3 && ENGINE.air.rg); ENGINE.air.l3 = was.l3; ENGINE.air.rg = was.rg; add('V5 · a lower third replaces the one before it', one, 'taking Market while a lower third is up takes the lower zone: only one of them is on air'); }
    { const strips = [...document.querySelectorAll('#v3strips .strip')].filter(s => !(s._seat && s._seat.caller)), before = PROGRAM.seat, target = strips.find(s => (s._seat || null) !== before); if (target) { target.querySelector('.ccap').click(); const previewed = S.pvw === target && PROGRAM.seat === before; take(); const cut = target._seat ? PROGRAM.seat === target._seat : !PROGRAM.seat; setProgram(before, before ? 'screen' : 'stage');
        add('V5 · a click previews a source; TAKE cuts it to air', previewed && cut, 'clicked ' + (target._seat ? ovFirst(target._seat) : 'the stage') + ': PVW only · TAKE: on program · restored'); } }
    { const dk = document.body.dataset.layout === 'desktop' ? $('pdDock') : $('pdTabbar'), r = dk ? dk.getBoundingClientRect() : null; add('V5 · the bottom bar is on screen at every size — ' + ({ desktop: 'the dock', portrait: 'the tab bar', landscape: 'the side rail' })[document.body.dataset.layout], r && r.height > 40 && r.top >= 0 && r.bottom <= innerHeight + 1, r ? 'top ' + Math.round(r.top) + ' · bottom ' + Math.round(r.bottom) + ' of a ' + innerHeight + ' px window' : 'missing'); }
    const scale = parseFloat(getComputedStyle(hz).getPropertyValue('--ov-s')); add('V5 · the graphics are drawn at 1920×1080 and scaled to the frame', Math.abs(scale - hz.clientWidth / 1920) < .002, 'scale ' + (scale || 0).toFixed(4) + ' for a frame ' + hz.clientWidth + ' px wide');
    add('V5 · every layer and production switch has a key on the dock', ['L1', 'L2', 'L3', 'L4', 'cam', 'mic', 'screen', 'rec', 'set'].every(k => el.dock.querySelector('[data-lay="' + k + '"]')) && !['L5', 'auto'].some(k => el.dock.querySelector('[data-lay="' + k + '"]')) && !root.querySelector('#pdLock, [data-layout]') && TOOLS.every(t => $('pdSet').querySelector('[data-tool="' + t[0] + '"]')), 'L1–L4 and five production keys; L5 holds and AUTO live once, in the alert queue and the Director tab (no duplicate keys, no AUTO · LOCK or layout picker: the director and PIN PROGRAM do those jobs); the tools drawer (contests, beats, replay, standings, readers, multiview, evals, build) is reachable from Settings');
    add('V5 · panels with no service behind them say SIMULATED', ['social', 'integrity', 'sponsors', 'clips'].every(k => { S.tab = k; return /SIMULATED/.test(panelHTML()); }), 'Social, Integrity, Sponsors and Clips each carry the mark'); S.tab = 'social'; paintPanel(true);
    return R; }
  return { build, paint, evals, pop, fireNext, push, state: S, fit };
})();
