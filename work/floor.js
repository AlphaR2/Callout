/* ================= Open Floor — the second format (R59–R63) =================
   Reveal is the default. In Open Floor nothing is dealt: each seat trades its own ideas from the
   Trade key, shares one window to the stage, and is scored only on fills the venue confirms.
   Every surface shows other seats 60 seconds late, and riders do not ride. */
const FLOOR = { delaySec: 60, n: 0,
  on(){ return CONTEST.play === 'floor'; },
  canSet(contest){ return contest.startedAt === null || contest.startedAt === undefined; },
  setPlay(contest, v){ if (v !== 'reveal' && v !== 'floor') return false; if (!this.canSet(contest)) return false; contest.play = v; if (contest === CONTEST) { SP.RULES.verifiedOnly = v === 'floor'; if (v === 'floor') SEAL.releaseAll(); else if (SCREEN.stream) SCREEN.stop(); } return true; },
  /* R61 · the delay is 60 s of wall clock; the rehearsal tape runs at 20× its speed setting */
  delayTape(){ return this.on() ? this.delaySec * 1000 * 20 * (UI.speed || 1) : 0; },
  viewT(){ return UI.t - this.delayTape(); },
  roomRows(){ return this.on() ? standingsLive(Math.max(M.t0, this.viewT())) : (rows || standingsLive(UI.t)); },
  primary(){ const inst = M.instrument || SP.SYMBOL; return { instrument: inst, def: SP.instrumentOf({ instrument: inst }) }; },
  /* the Trade key */
  ticket(){ if (!this.on()) { toast('IN A REVEAL CONTEST YOU TRADE THE CALLS · OPEN FLOOR TRADES FREELY'); return; } if (!rights().trade) { toast('A PRODUCER CANNOT TRADE · READ-ONLY'); return; }
    const p = this.primary(), px = SEAL.printAt({ instrument: p.instrument }, UI.t), bk = SP.seatBook(M, ME, UI.t), tick = p.def.tick || 0.25, dec = p.def.dec != null ? p.def.dec : 2;
    $('tradeBody').innerHTML = '<p class="note"><b>Open Floor · your own trade.</b> ' + p.instrument + ' at the last print, ' + (+px).toFixed(dec) + '. The stop is 12 ticks away, the target twice that; you set the risk on the next screen and hold to confirm. It counts only when the venue confirms the fill (R60).</p>'
      + '<div class="cta ftcta"><button class="ctab no" data-side="SHORT">↓ SHORT</button><button class="ctab yes long" data-side="LONG">↑ LONG</button></div>'
      + '<div class="kvs"><div class="kv"><div class="l">OPEN</div><div class="v">' + bk.open.length + ' / ' + RULES.maxOpen + '</div></div><div class="kv"><div class="l">BALANCE</div><div class="v">' + usd(bk.balance) + '</div></div><div class="kv"><div class="l">STOP</div><div class="v">' + (12 * tick).toFixed(dec) + '</div></div></div>';
    $('tradeBody').querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => this.trade(b.dataset.side)));
    open('shTrade'); },
  trade(side){ const p = this.primary(), tick = p.def.tick || 0.25, px = SEAL.printAt({ instrument: p.instrument }, UI.t);
    const c = { id: 'own:' + ME.id + '#' + (++this.n) + '@' + UI.t, instrument: p.instrument, agent: 'own', side, born: UI.t, px, stop: +(12 * tick).toFixed(8), mult: 2, hold: 30 * 60000, consent: 0, venue: p.def.venue, perp: false, lev: 1, size: 500, code: 'OWN', why: 'your own trade', refs: {}, conv: 0, own: true, dec: p.def.dec };
    close('shTrade'); openPay(c); },
  /* consent for your own trade: the venue fills it now and marks it verified (R36, R60) */
  fill(c){ const bk = SP.seatBook(M, ME, UI.t); if (bk.out) { toast('YOU ARE OUT · BALANCE FLOOR'); return; } if (bk.open.length >= RULES.maxOpen) { toast('GATE LAW · THREE LIVE TRADES'); return; }
    const amt = PAY.amt; if (amt > capOf(bk)) { toast('OVER THE CAP'); return; }
    addEntry({ kind: 'back', t: UI.t, call: c, amt, lev: 1, asked: 500, lever: +(amt / 500).toFixed(2), perp: false, quoted: c.px, filled: c.px });
    const e = ME.entries.filter(x => x.call === c).pop(), f = e && e.fills && e.fills[0];
    close('shPay'); clearInterval(PAY.tick); $('pHold').style.setProperty('--p', 0);
    notify('up', (c.side === 'LONG' ? 'BOUGHT · ' : 'SOLD · ') + c.instrument + ' · RISK ' + usd(amt), 'FILLED ' + (f ? f.px : c.px) + (f && f.verified ? ' · VENUE-CONFIRMED · ON THE BOARD' : ' · NOT CONFIRMED · NOT SCORED')); },
  tableHTML(){ return '<p class="note"><b>Open Floor.</b> No calls are dealt in this format: every seat trades its own ideas and shares its screen. The agents still read the tape for the commentary. The board scores only venue-confirmed fills, and everything you see of the other seats is ' + this.delaySec + ' seconds late. Live copying is off; viewers can follow a player by record for the next Reveal contest.</p>'; },
  /* ---- evals ---- */
  evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    // R59
    const fixed = !this.canSet({ startedAt: 5 }) && this.canSet({ startedAt: null }), dealt = this.on() ? Object.keys(DECK).length + SEAL.openCalls().length : 0;
    add('R59 · the format is fixed at the start, and Open Floor deals no calls', fixed && !dealt, 'format now: ' + (this.on() ? 'Open Floor' : 'Reveal') + ' · a started contest refuses a change' + (this.on() ? ' · ' + dealt + ' cards or windows on the deck' : ''));
    // R60
    const was = SP.RULES.verifiedOnly; SP.RULES.verifiedOnly = true;
    const src = ALL.find(s => s.entries.some(e => e.kind === 'back' && e.t <= UI.t && e.fills)); let dry = 'no trade yet to copy';
    let okDry = true; if (src) { const be = src.entries.find(e => e.kind === 'back' && e.t <= UI.t && e.fills), copy = { id: src.id + '~v', name: src.name, entries: src.entries.filter(e => e.t <= UI.t).map(e => Object.assign({}, e)), curve: [], outAt: null };
      const n0 = SP.seatBook(M, copy, UI.t).trades; copy.entries.push(Object.assign({}, be, { fills: null, t: be.t })); copy.entries.push(Object.assign({}, be, { fills: [Object.assign({}, be.fills[0], { verified: false })], t: be.t })); copy.entries.sort((a, b) => a.t - b.t);
      const n1 = SP.seatBook(M, copy, UI.t).trades; okDry = n1 === n0; dry = 'dry run on a copy of ' + src.name.split(' ')[0] + ': a trade with no fill and a fill the venue did not confirm added ' + (n1 - n0) + ' scored trades'; }
    SP.RULES.verifiedOnly = was;
    const unver = this.on() ? ALL.reduce((a, s) => a + s.entries.filter(e => e.kind === 'back' && e.t <= UI.t && !(e.fills && e.fills.length && e.fills.every(f => f.verified))).length, 0) : 0;
    add('R60 · in Open Floor only venue-confirmed fills are scored', okDry && (!this.on() || SP.RULES.verifiedOnly) && !unver, dry + (this.on() ? ' · scoring rule on · ' + unver + ' unconfirmed trade(s) on the books' : ' · the rule switches on with the format'));
    // R61
    let late = []; if (this.on()) { const vt = this.viewT(); FEED.forEach(f => { if (!f.me && f.e.t > vt) late.push(f.who); }); const rs = this.roomRows(), want = standingsLive(Math.max(M.t0, vt)); if (JSON.stringify(rs.map(r => [r.seat.id, Math.round(r.score)])) !== JSON.stringify(want.map(r => [r.seat.id, Math.round(r.score)]))) late.push('the room'); }
    add('R61 · every surface shows other seats ' + this.delaySec + ' seconds late', !late.length && this.delayTape() === (this.on() ? this.delaySec * 1000 * 20 * (UI.speed || 1) : 0), this.on() ? (late.length ? 'too fresh: ' + [...new Set(late)].join(', ') : 'the crawl, the room and the board read the book as it was ' + this.delaySec + ' s ago; your own book is live') : 'in Reveal there is nothing to delay — decisions are sealed until the flip');
    // R62
    const rid = this.on() ? Object.keys(RIDERS.picks).length + Object.values(SEAL.results).filter(r => CONTEST.startedAt !== null && r.lockT >= CONTEST.startedAt && r.riders).length : 0, guard = /FLOOR\.on\(\)/.test(RIDERS.deal.toString());
    add('R62 · riders never deal or settle in Open Floor', guard && !rid, 'the rider deal refuses in Open Floor' + (this.on() ? ' · ' + rid + ' rider picks or settlements this contest' : ''));
    // R63
    const cons = SCREEN.constraints(), v = cons.video || {}, winOnly = v.displaySurface === 'window' && cons.monitorTypeSurfaces === 'exclude' && cons.selfBrowserSurface === 'exclude' && cons.audio === false, live = SCREEN.stream ? SCREEN.surface() !== 'monitor' : true, refuses = this.on() || !SCREEN.allowed();
    add('R63 · a shared screen is one window, in Open Floor only', winOnly && live && refuses && (!SCREEN.stream || this.on()), 'asks for a window, excludes whole screens and this tab, no audio · ' + (SCREEN.stream ? 'sharing a ' + SCREEN.surface() : 'not sharing') + (this.on() ? '' : ' · the Screen key refuses in Reveal'));
    return R; } };
/* the Screen key: one window to the stage (R63). The track is published through the feed seam when the SFU arrives. */
const SCREEN = { stream: null, asked: 0, why: '', since: null, consentAt: null,
  allowed(){ return FLOOR.on(); },
  constraints(){ return { video: { displaySurface: 'window', frameRate: 15 }, audio: false, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', preferCurrentTab: false }; },
  surface(){ const t = this.stream && this.stream.getVideoTracks()[0]; return t && t.getSettings ? (t.getSettings().displaySurface || 'window') : 'none'; },
  async toggle(){ if (this.stream) { this.stop(); return false; }
    if (!this.allowed()) { toast('SCREENS ARE AN OPEN FLOOR FEED'); notify('dn', 'NO SCREEN IN A REVEAL CONTEST', 'YOUR SCREEN WOULD SHOW A SEALED DECISION · CHOOSE OPEN FLOOR BEFORE GOING LIVE'); return false; }
    const md = navigator.mediaDevices; if (!md || !md.getDisplayMedia) { this.why = 'unsupported'; notify('dn', 'NO SCREEN SHARING HERE', 'THIS BROWSER OR PAGE CANNOT SHARE A WINDOW · OPEN THE SAVED FILE IN CHROME, EDGE OR FIREFOX'); return false; }
    this.asked++; let s; try { s = await md.getDisplayMedia(this.constraints()); } catch (e) { this.why = e && e.name || 'error'; notify('dn', this.why === 'NotAllowedError' ? 'SCREEN NOT SHARED' : 'SCREEN DID NOT START', this.why === 'NotAllowedError' ? 'YOU CANCELLED, OR THIS PAGE MAY NOT SHARE SCREENS' : this.why.toUpperCase()); return false; }
    this.stream = s; if (this.surface() === 'monitor') { this.stop(); notify('dn', 'SHARE ONE WINDOW', 'THE WHOLE SCREEN SHOWS TOO MUCH · PICK YOUR TRADING WINDOW'); return false; }
    this.consentAt = Date.now(); this.since = UI.t; this.why = '';
    s.getVideoTracks()[0].addEventListener('ended', () => { if (this.stream === s) { this.stop(); notify('wr', 'SCREEN STOPPED', 'THE SHARED WINDOW CLOSED OR SHARING WAS STOPPED'); } });
    const v = $('stageVid'); v.srcObject = s; try { await v.play(); } catch (e) {} $('stage').classList.add('scr');
    notify('up', 'YOUR SCREEN IS ON THE STAGE', 'ON AIR WITH A ' + FLOOR.delaySec + ' S DELAY · STOP IT FROM THE SCREEN KEY'); try { render(true); } catch (e) {} return true; },
  stop(){ const s = this.stream; this.stream = null; if (s) s.getTracks().forEach(t => t.stop()); const v = $('stageVid'); v.srcObject = camStream || null; if (camStream) v.play().catch(() => {}); $('stage').classList.remove('scr'); try { render(true); } catch (e) {} } };
if (!CONTEST.play) CONTEST.play = 'reveal'; SP.RULES.verifiedOnly = CONTEST.play === 'floor';
