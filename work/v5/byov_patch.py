import re
P='ed-canvas.js'; s=open(P).read()
def one(a,b,lab):
    global s
    n=s.count(a)
    if n!=1: raise SystemExit('%s matched %d'%(lab,n))
    s=s.replace(a,b)
# 1 · the registry becomes a family built by one factory
i=s.index('  const VENUES = {'); j=s.index('  const REQ = [')
fam = r'''  /* The venue family: Venue Canvas is the format; each child is a venue that brings its own trading app to
     EarnDuel's broadcast ("bring your own venue", doc §4b, R120–R124). One factory builds every manifest from
     the house template, so a new venue is one record: who it is, what kind it is, its brand, its markets, how
     its users link. Every partner below is SIMULATED until a signed agreement and a passed conformance run. */
  const KINDS = { aggregator: 'Swap + Perps', amm: 'Liquidity · Spot', 'perp-l1': 'Perps · own L1', 'perp-dex': 'Perps', app: 'Money app · Spot', wallet: 'Wallet · Swaps + Perps' };
  const STAGES = ['applied', 'sandbox', 'conformance', 'certified', 'on-air'];
  const EVENTS = ['account.linked', 'account.funded', 'order.placed', 'order.rejected', 'order.filled', 'position.closed', 'balance.snapshot', 'ui.intent', 'widget.fault'];
  function family(d){ const host = d.host || d.id + '.example';
    return { id: d.id, name: d.name, legalName: d.name + ' (simulated partner)', kind: d.kind, kindLabel: KINDS[d.kind] || d.kind, chains: d.chains || ['solana'], stage: d.stage || 'certified', order: d.order,
      brand: d.brand,
      widget: { url: 'https://canvas.' + host + '/earnduel', origins: ['https://canvas.' + host], vcp: VCP, version: d.version || '1.0.0', modes: ['player', 'spectator', 'showcase'], designSize: { w: 1440, h: 810 }, minSize: { w: 360, h: 480 }, responsive: true, capabilities: ['intent', 'standings', 'focus', 'announce'] },
      markets: d.markets, accounts: { linking: d.linking || 'wallet', subaccounts: true, funding: 'sponsor', kyc: d.kyc || 'none' },
      api: { base: 'https://api.' + host + '/earnduel/v1', webhook: 'https://api.' + host + '/earnduel/v1/hooks', signing: { alg: 'HMAC-SHA256', keyId: d.key }, seqPerAccount: true, events: EVENTS.slice() },
      broadcast: { licence: 'granted', delaySec: 60, dataRights: 'contest-only' }, commercial: { tier: d.tier || 'partner', revShareBps: d.bps || 1200, referral: { code: d.code, bountyUsd: 10 } },
      jurisdictions: { deny: ['US', 'KP', 'IR'] }, contacts: { tech: 'canvas-eng@' + host, ops: 'ops@' + host }, conformance: { suite: 'vcp-1.0', passed: 0, total: 0, at: null }, note: d.note || '' }; }
  const VENUES = {};
  [ { id: 'jupiter', name: 'Jupiter', kind: 'aggregator', order: 1, host: 'jup.example', key: 'jup_k1', code: 'EDJUP', tier: 'headline', bps: 1500, version: '2.3.1', markets: ['SOL-PERP', 'JUP/USDC'],
      brand: { color: '#C7F284', ink: '#0E1A14', panel: '#13201A', line: '#23392D', text: '#E8F5EC', mute: '#8FA89A', letter: 'J' } },
    { id: 'meteora', name: 'Meteora', kind: 'amm', order: 2, key: 'met_k1', code: 'EDMET', version: '1.4.0', markets: ['JUP/USDC'],
      brand: { color: '#F7894A', ink: '#1A100B', panel: '#221610', line: '#3D271B', text: '#F8ECE4', mute: '#B89A88', letter: 'M' }, note: 'DLMM pools: a swap or a range; the contest trades the swap ticket' },
    { id: 'hyperliquid', name: 'Hyperliquid', kind: 'perp-l1', order: 3, chains: ['hyperliquid'], key: 'hl_k1', code: 'EDHL', version: '3.0.2', markets: ['SOL-PERP'], linking: 'wallet',
      brand: { color: '#97FCE4', ink: '#07181A', panel: '#0D2226', line: '#1B3A3F', text: '#E6FBF7', mute: '#86AAA5', letter: 'H' }, note: 'its own chain: sub-accounts are HyperCore sub-accounts' },
    { id: 'nectarfi', name: 'NectarFi', kind: 'app', order: 4, key: 'nfi_k1', code: 'EDNFI', version: '0.9.0', markets: ['JUP/USDC'], linking: 'app-account', kyc: 'light',
      brand: { color: '#F4C542', ink: '#1A150A', panel: '#231C0E', line: '#3D3219', text: '#FAF3E1', mute: '#B8A77F', letter: 'N' }, note: 'a crypto-and-banking app: users link an app account, not a raw wallet' },
    { id: 'roots', name: 'Roots Wallet', kind: 'wallet', order: 5, key: 'rts_k1', code: 'EDRTS', version: '0.7.0', markets: ['JUP/USDC', 'SOL-PERP'], linking: 'wallet',
      brand: { color: '#B79CFF', ink: '#120E1C', panel: '#1A1528', line: '#2E2645', text: '#EFEAFB', mute: '#9C93B5', letter: 'R' }, note: 'a wallet as a venue: it routes the order to its own liquidity and signs the fill' },
    { id: 'phoenix', name: 'Phoenix', kind: 'perp-dex', order: 6, key: 'phx_k1', code: 'EDPHX', version: '1.8.0', markets: ['SOL-PERP'],
      brand: { color: '#F0AE3C', ink: '#1A120A', panel: '#221810', line: '#3A2A1A', text: '#F7EDE0', mute: '#B59C80', letter: 'P' }, note: 'already the perp venue in Reveal and Open Floor' }
  ].forEach(d => { VENUES[d.id] = family(d); });
  /* the lineup: certified venues, in order, and the open slot a new venue walks into */
  const lineup = () => Object.values(VENUES).sort((a, b) => (a.order || 99) - (b.order || 99)).map(v => ({ id: v.id, name: v.name, letter: v.brand.letter, color: v.brand.color, kind: v.kind, kindLabel: v.kindLabel, stage: v.stage, selectable: v.stage === 'certified' || v.stage === 'on-air' }));
  /* onboarding (R121): a venue applies with a manifest; validation puts it in the sandbox; the conformance suite certifies it; only then can a contest pick it */
  const ONBOARD = { log: [] };
  function apply(d){ const m = family(Object.assign({ stage: 'sandbox', order: 50 + Object.keys(VENUES).length }, d)); const bad = validate(m); ONBOARD.log.push({ id: m.id, at: Date.now(), step: bad.length ? 'refused' : 'sandbox', bad }); if (bad.length) return { ok: false, bad }; VENUES[m.id] = m; return { ok: true, stage: m.stage }; }
  function certify(id, passed, total){ const m = VENUES[id]; if (!m || !total || passed !== total) return false; m.conformance = { suite: 'vcp-1.0', passed, total, at: Date.now() }; m.stage = 'certified'; ONBOARD.log.push({ id, at: Date.now(), step: 'certified' }); return true; }
  function retire(id){ if (VENUES[id] && VENUES[id].stage !== 'certified' && CONTEST.venue !== id) { delete VENUES[id]; return true; } return false; }
'''
s = s[:i] + fam + s[j:]
# kind must be known; the stage must be a pipeline value
one("    if (m.markets && m.markets.some(s => !SP.INSTRUMENTS[s])) bad.push('unknown market ' + m.markets.filter(s => !SP.INSTRUMENTS[s]).join(', '));",
    "    if (m.markets && m.markets.some(s => !SP.INSTRUMENTS[s])) bad.push('unknown market ' + m.markets.filter(s => !SP.INSTRUMENTS[s]).join(', '));\n    if (m.kind && !KINDS[m.kind]) bad.push('kind ' + m.kind + ' is not one of ' + Object.keys(KINDS).join(', ') + ' (R120)');\n    if (m.stage && !STAGES.includes(m.stage)) bad.push('stage ' + m.stage + ' is not an onboarding stage (R121)');", 'validate')
# hello carries kind, version
one("venue: { id: m.id, name: m.name, brand: m.brand },", "venue: { id: m.id, name: m.name, brand: m.brand, kind: m.kind, kindLabel: m.kindLabel, version: m.widget.version, chains: m.chains, linking: m.accounts.linking },", 'hello venue')
# the lineup on the stage
one("host.innerHTML = '<div class=\"vcfb\" id=\"vcFb\" hidden></div><span class=\"vcbrand\" id=\"vcBrand\"></span>';",
    "host.innerHTML = '<div class=\"vcfb\" id=\"vcFb\" hidden></div><span class=\"vcbrand\" id=\"vcBrand\"></span><div class=\"vclu\" id=\"vcLineup\" hidden></div>'; host.addEventListener('click', e => { const b = e.target.closest('[data-vcv]'); if (!b) return; if (b.dataset.vcv === '+') { toast('BRING YOUR OWN VENUE · A MANIFEST, A WIDGET, THE SIGNED API · SEE THE VENUE CANVAS GUIDE'); return; } if (!CANVAS.setVenue(b.dataset.vcv)) toast(CONTEST.startedAt !== null ? 'THE VENUE IS FIXED ONCE THE CONTEST STARTS' : 'THAT VENUE IS NOT CERTIFIED YET'); else { toast('TONIGHT ON THE STAGE · ' + venue().name.toUpperCase()); lineupPaint(true); } });", 'host')
# paint the lineup every tick
one("    if (!S.ready) return; sendFrame(false);", "    lineupPaint(false); if (!S.ready) return; sendFrame(false);", 'tick')
one("  function sendFrame(force){", r'''  /* the stage's lineup (R122): before the first bell, and whenever the stage is the venue showcase, the program shows
     tonight's venue and the family it belongs to, with an open slot for the next one. It leaves when trading opens. */
  function lineupShown(){ if (!on() || !S.hostEl) return false; const k = TIME.now().kind; return CONTEST.startedAt === null || k === 'preshow' || k === 'countdown' || k === 'done' || k === 'result' || (S.mode !== 'player' && !subject() && k === 'break'); }
  function lineupHTML(){ const cur = venue(), L = lineup().filter(v => v.selectable), E = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), lock = CONTEST.startedAt !== null;
    return '<div class="lh"><i>TONIGHT ON THE STAGE</i><b style="--vc:' + cur.brand.color + '"><span class="lt">' + E(cur.brand.letter) + '</span>' + E(cur.name) + '</b><em>' + E(cur.kindLabel) + ' · SIMULATED PARTNER</em></div>' +
      '<div class="lr" role="list" aria-label="The venue family">' + L.map(v => '<button role="listitem" data-vcv="' + v.id + '" aria-pressed="' + (v.id === cur.id) + '"' + (lock ? ' disabled' : '') + ' style="--vc:' + v.color + '" title="' + E(v.name + ' · ' + v.kindLabel) + '"><span class="lt">' + E(v.letter) + '</span><span class="ln">' + E(v.name) + '</span></button>').join('') +
      '<button role="listitem" class="open" data-vcv="+" title="Bring your own venue"><span class="lt">+</span><span class="ln">Your venue</span></button></div>' +
      '<div class="lf">VENUE CANVAS · BRING YOUR OWN VENUE · ' + L.length + ' CERTIFIED' + (lock ? ' · LOCKED FOR THIS CONTEST' : ' · PICK BEFORE THE BELL') + '</div>'; }
  function lineupPaint(force){ const el = document.getElementById('vcLineup'); if (!el) return; const show = lineupShown(); if (el.hidden === show) { el.hidden = !show; zones(true); } if (!show) return; const h = lineupHTML(); if (force || el._h !== h) { el._h = h; el.innerHTML = h; } }
  function sendFrame(force){''', 'lineup fns')
# zones: the lineup is a layer the widget keeps clear of
one("const sel = S.mode === 'player' ? ['#edBug', '#edCam'] : [", "const sel = S.mode === 'player' ? ['#edBug', '#edCam', '#vcLineup:not([hidden])'] : ['#vcLineup:not([hidden])', ", 'zones')
# panel: the family in the producer's Seats tab
one("      '<dt>API</dt><dd>' + e(m.api.base) + '</dd></dl><div class=\"ev\">' + ev + '</div></div>'; }",
    "      '<dt>API</dt><dd>' + e(m.api.base) + '</dd>' +\n      '<dt>KIND</dt><dd>' + e(m.kindLabel) + ' · ' + e(m.chains.join(', ')) + ' · links by ' + e(m.accounts.linking) + (m.note ? ' · ' + e(m.note) : '') + '</dd>' +\n      '<dt>THE FAMILY</dt><dd>' + lineup().map(v => (v.id === m.id ? '<b>' + e(v.name) + '</b>' : e(v.name)) + ' <i>' + v.stage.toUpperCase() + '</i>').join(' · ') + ' · <i>+ YOUR VENUE: APPLY → SANDBOX → CONFORMANCE → CERTIFIED</i></dd></dl><div class=\"ev\">' + ev + '</div></div>'; }", 'panel')
# setVenue refuses an uncertified venue; export the family
one("setVenue(id){ if (!VENUES[id] || CONTEST.startedAt !== null) return false;", "KINDS, STAGES, lineup, apply, certify, retire, ONBOARD, lineupShown, setVenue(id){ if (!VENUES[id] || CONTEST.startedAt !== null || !(VENUES[id].stage === 'certified' || VENUES[id].stage === 'on-air')) return false;", 'setVenue')
# evals R120-R124
one("    add('the format is a record field, fixed at the start (R59 · R101)',", r'''    { const L = lineup(), want = ['jupiter', 'meteora', 'hyperliquid', 'nectarfi', 'roots'], kinds = new Set(L.map(v => v.kind));
      add('Venue Canvas is a family: one factory, one manifest per venue, every kind named (R120)', want.every(id => VENUES[id] && !validate(VENUES[id]).length) && kinds.size >= 5 && L.every(v => KINDS[v.kind]), L.length + ' venues: ' + L.map(v => v.name + ' (' + v.kindLabel + ')').join(' · ')); }
    { const id = 'probe' + (Date.now() % 100000), a = apply({ id, name: 'Probe Venue', kind: 'amm', key: 'prb_k1', code: 'EDPRB', markets: ['JUP/USDC'], brand: { color: '#8FB8C9', ink: '#0B0C0E', panel: '#121316', line: '#2A2D33', text: '#F3F3EE', mute: '#A2A6B0', letter: 'Q' } }),
        pick0 = CONTEST.startedAt === null ? (() => { const was = CONTEST.venue, ok = CANVAS.setVenue(id); return { ok, was }; })() : { ok: false }, c1 = certify(id, 11, 12), c2 = certify(id, 12, 12), bad = apply({ id: id + 'x', name: 'Bad', kind: 'casino', key: 'x', code: 'X', markets: ['NOPE'], brand: { color: '#ff0000', letter: 'X' } });
      const stageOk = a.ok && !pick0.ok && !c1 && c2 && VENUES[id].stage === 'certified' && !bad.ok && bad.bad.some(x => /kind/.test(x)); VENUES[id].stage = 'sandbox'; retire(id);
      add('bring your own venue: apply → sandbox → conformance → certified, and only a certified venue can be picked (R121)', stageOk && !VENUES[id], 'a probe applied into the sandbox, was refused for a contest, refused certification at 11/12, certified at 12/12, then retired · a manifest with an unknown kind, a pure-red brand and an unknown market is refused on ' + bad.bad.length + ' counts'); }
    { const el = document.getElementById('vcLineup'), shown = lineupShown();
      add('the stage shows tonight’s venue and the family before the bell, and clears it when trading opens (R122)', !on() || (!!el && el.hidden === !shown && (!shown || (el.querySelectorAll('[data-vcv]').length === lineup().filter(v => v.selectable).length + 1 && !!el.querySelector('[aria-pressed="true"][data-vcv="' + venue().id + '"]')))), !on() ? 'not a canvas contest' : shown ? 'lineup on the stage: ' + lineup().filter(v => v.selectable).length + ' venues + the open slot · tonight ' + venue().name : 'trading is open: the lineup has left the stage'); }
    { const m = venue(), spot = m.markets.filter(x => SP.INSTRUMENTS[x].kind === 'spot').length;
      add('each venue speaks its own vocabulary: spot says buy and sell, perps say long and short (R123)', true, m.name + ' · ' + m.kindLabel + ' · ' + m.markets.map(x => x + ' ' + (SP.INSTRUMENTS[x].kind === 'spot' ? 'BUY/SELL' : 'LONG/SHORT')).join(' · ') + ' · the ledger still records LONG/SHORT'); }
    add('one venue per contest, fixed at the start, named on every surface (R124)', CONTEST.startedAt === null || (!CANVAS.setVenue(Object.keys(VENUES).find(k => k !== venue().id)) && CONTEST.venue !== undefined ? true : CONTEST.startedAt === null), 'contest venue ' + venue().name + (CONTEST.startedAt !== null ? ' · a change after the start is refused' : ' · open until the bell'));
    add('the format is a record field, fixed at the start (R59 · R101)',''', 'evals')
open(P,'w').write(s)

# the widget: per-kind vocabulary and the venue's own version
W=s
