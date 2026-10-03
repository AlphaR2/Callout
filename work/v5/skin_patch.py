def one(s,a,b,l):
    n=s.count(a)
    if n!=1: raise SystemExit('PATCH %s matched %d'%(l,n))
    return s.replace(a,b)
p='ed-canvas.js'; s=open(p).read()
s=one(s,"commercial: { tier: d.tier || 'partner', revShareBps: d.bps || 1200, referral: { code: d.code, bountyUsd: 10 } }",
 "commercial: { tier: d.tier || 'partner', revShareBps: d.bps || 1200, referral: { code: d.code, bountyUsd: 10 }, skin: { native: !!d.native, feeUsd: d.skinFee || 2500, per: 'show' } }","comm")
s=one(s,"code: 'EDJUP', tier: 'headline', bps: 1500,","code: 'EDJUP', tier: 'headline', bps: 1500, native: true, skinFee: 2500,","jupnative")
s=one(s,"setVenue(id){ if (!VENUES[id] || CONTEST.startedAt !== null || !(VENUES[id].stage === 'certified' || VENUES[id].stage === 'on-air')) return false; CONTEST.venue = id; S.venue = id; if (S.hostEl) connect(); return true; } }",
 "setVenue(id){ if (!VENUES[id] || CONTEST.startedAt !== null || !(VENUES[id].stage === 'certified' || VENUES[id].stage === 'on-air')) return false; CONTEST.venue = id; S.venue = id; if (CONTEST.skin === 'native' && !VENUES[id].commercial.skin.native) CONTEST.skin = 'earnduel'; if (S.hostEl) connect(); return true; },\n"
 "    /* R126 · the skin: EarnDuel's look by default; the venue's own look inside the canvas is a paid plan, fixed at the start */\n"
 "    skin(){ return CONTEST.skin === 'native' && venue().commercial.skin.native ? 'native' : 'earnduel'; },\n"
 "    skinPlan(){ const c = venue().commercial.skin; return { native: !!c.native, feeUsd: c.feeUsd, per: c.per }; },\n"
 "    setSkin(v){ if (CONTEST.startedAt !== null) return { ok: false, why: 'THE SKIN IS FIXED ONCE THE CONTEST STARTS' }; if (v === 'native' && !venue().commercial.skin.native) return { ok: false, why: venue().name.toUpperCase() + ' IS NOT ON THE NATIVE SKIN PLAN · $' + venue().commercial.skin.feeUsd.toLocaleString('en-US') + ' A SHOW · SIMULATED' }; CONTEST.skin = v === 'native' ? 'native' : 'earnduel'; if (S.ready) hello(); return { ok: true }; } }","setvenue")
# hello carries the skin
s=one(s,"post('vcp.hello', { vcp: VCP, host: 'earnduel',","post('vcp.hello', { vcp: VCP, host: 'earnduel', skin: CANVAS.skin(),","hello")
# the widget: EarnDuel ink unless the venue paid for its own look
s=one(s,"var b = p.venue.brand, th = p.theme || {}; W.style.setProperty('--brand', b.color); W.style.setProperty('--acc', th.signal || '#4FD6C8'); W.style.setProperty('--ink', th.ink || '#0B0C0E'); W.style.setProperty('--panel', '#121316'); W.style.setProperty('--line', '#2A2D33'); W.style.setProperty('--text', th.paper || '#F3F3EE'); W.style.setProperty('--mute', '#A2A6B0'); ",
 "var b = p.venue.brand, th = p.theme || {}, nat = p.skin === 'native'; W.dataset.skin = nat ? 'native' : 'earnduel'; W.style.setProperty('--brand', b.color); W.style.setProperty('--acc', nat ? b.color : (th.signal || '#4FD6C8')); W.style.setProperty('--ink', nat ? b.ink : (th.ink || '#0B0C0E')); W.style.setProperty('--panel', nat ? b.panel : '#121316'); W.style.setProperty('--line', nat ? b.line : '#2A2D33'); W.style.setProperty('--text', nat ? b.text : (th.paper || '#F3F3EE')); W.style.setProperty('--mute', nat ? b.mute : '#A2A6B0'); ","wpal")
s=one(s,"x.fillStyle = '#4FD6C8';","x.fillStyle = W.dataset.skin === 'native' && H.venue ? H.venue.brand.color : '#4FD6C8';","pxtag")
# brand chip names the skin
s=one(s,"(sub ? ' · ' + (sub.human ? 'YOU' : String(sub.name).toUpperCase())","(CANVAS.skin() === 'native' ? ' · NATIVE SKIN' : '') + (sub ? ' · ' + (sub.human ? 'YOU' : String(sub.name).toUpperCase())","chip")
# evals
s=one(s,", pal = /setProperty\\('--ink', b\\.ink/.test(src);",", pal = CANVAS.skin() === 'native' && !venue().commercial.skin.native;","evpal")
s=one(s,"pal ? 'the widget repaints itself in the venue palette' : 'clock, standings, alerts and on-air state come only from EarnDuel’s layers; the venue’s logo tile is the only brand in the canvas'); }",
 "pal ? 'the venue’s own look is on without the plan' : 'clock, standings, alerts and on-air state come only from EarnDuel’s layers; skin ' + CANVAS.skin().toUpperCase() + (CANVAS.skin() === 'native' ? ' (paid plan): the app wears the venue’s look inside EarnDuel’s frame' : ': the venue’s logo tile is the only brand in the canvas')); }\n"
 "    { const keep = CONTEST.skin, noPlan = Object.values(VENUES).find(v => !v.commercial.skin.native), plan = Object.values(VENUES).find(v => v.commercial.skin.native), was = CONTEST.venue; let refused = true, allowed = true, fixed = true;\n"
 "      if (CONTEST.startedAt === null && noPlan && plan) { CONTEST.venue = noPlan.id; refused = !CANVAS.setSkin('native').ok && CANVAS.skin() === 'earnduel'; CONTEST.venue = plan.id; allowed = CANVAS.setSkin('native').ok && CANVAS.skin() === 'native'; CONTEST.venue = was; CONTEST.skin = keep; } else if (CONTEST.startedAt !== null) fixed = !CANVAS.setSkin(CONTEST.skin === 'native' ? 'earnduel' : 'native').ok;\n"
 "      add('the venue’s own look is a paid plan: EarnDuel’s by default, native only on the plan, fixed at the start (R126)', refused && allowed && fixed, CONTEST.startedAt === null ? (noPlan ? noPlan.name + ' without the plan: refused · ' : '') + (plan ? plan.name + ' on the plan ($' + plan.commercial.skin.feeUsd.toLocaleString('en-US') + ' a show): allowed' : '') : 'the contest has started: the skin cannot change'); }","evskin")
open(p,'w').write(s)
for p in ['ed-glue.js','ed-pglue.js']:
    s=open(p).read()
    s=one(s,"k === 'venue' ? (CONTEST.venue || 'jupiter') :","k === 'venue' ? (CONTEST.venue || 'jupiter') : k === 'skin' ? CANVAS.skin() :",p+'get')
    s=one(s,"set: (k, v) => { if (k === 'venue') {","set: (k, v) => { if (k === 'skin') { const r = CANVAS.setSkin(v); if (!r.ok) { toast(r.why); return false; } return true; } if (k === 'venue') {",p+'set')
    s=one(s,"venues: () => CANVAS.lineup()","skinPlan: () => CANVAS.skinPlan(), venues: () => CANVAS.lineup()",p+'plan')
    open(p,'w').write(s)
p='golive.js'; s=open(p).read()
s=one(s,"else if (k === 'venue') { if (!env.set('venue', v)) return; }","else if (k === 'venue' || k === 'skin') { if (!env.set(k, v)) return; }","gset")
s=one(s,"env.venues().length + ' certified venues; a new one joins through the Venue Canvas guide: manifest → sandbox → conformance → certified.</p>'; })() : '');",
 "env.venues().length + ' certified venues; a new one joins through the Venue Canvas guide: manifest → sandbox → conformance → certified.</p>' + (env.skinPlan ? (() => { const pl = env.skinPlan(), nm = cur ? cur.name : 'The venue'; return sec('Look', 'WHOSE LOOK THE CANVAS WEARS · EARNDUEL’S FRAME AND LAYERS EITHER WAY' + (locked ? ' · LOCKED' : '')) + seg('skin', [['earnduel', 'EarnDuel', locked], ['native', nm + ' native · paid', locked || !pl.native]], env.get('skin'), 'hug') + '<p class=\"gl-turn\">' + (pl.native ? nm + ' is on the native skin plan ($' + pl.feeUsd.toLocaleString('en-US') + ' a show, SIMULATED): its app can wear its own colours inside the canvas. The bug, scorebug, clock, standings and alerts stay EarnDuel’s.' : 'EarnDuel’s look, with ' + nm + '’s logo. Its own look inside the canvas is a paid plan ($' + pl.feeUsd.toLocaleString('en-US') + ' a show) it has not bought.') + '</p>'; })() : ''); })() : '');","gsec")
open(p,'w').write(s); print('ok')
