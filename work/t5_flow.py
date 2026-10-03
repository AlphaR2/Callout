import asyncio, json, sys
from playwright.async_api import async_playwright
F='/Users/nzubechukwuezudo/Downloads/earnduel/work/t_v5.html'
OUT='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
VP=sys.argv[1] if len(sys.argv)>1 else 'desktop'
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP=='phone'
    ctx=await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob,device_scale_factor=2 if mob else 1)
    pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2500)
    r=await pg.evaluate("""()=>{const T=__T; T.SEATS.slice(0,5).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true); return {field:T.FIELD().length}}""")
    print('live',r)
    for k in range(60):
      n=await pg.evaluate("()=>Object.values(__T.DECK).filter(d=>!d.revealed && __T.SEAL.isOpen(d.c) && d.landed!==Infinity).length")
      if n: break
      await pg.wait_for_timeout(1000)
    print('waited',k,'s; sealed cards',n, await pg.evaluate("()=>({t:__T.UI.t, playing:__T.UI.playing, deck:Object.keys(__T.DECK).length})"))
    r=await pg.evaluate("""()=>{const T=__T; const ds=Object.values(T.DECK).filter(d=>!d.revealed && T.SEAL.isOpen(d.c)); if(!ds.length) return {none:Object.keys(T.DECK).length}; const d=ds[ds.length-1], c=d.c; window.__c=c; const b=d.el.querySelector('.tearbtn'); const r0=b.getBoundingClientRect(); window.__tb={x:r0.x+r0.width/2,y:r0.y+r0.height/2}; return {pending:true, call:c.id, tb:window.__tb};
      const hidden=T.ALL.filter(s=>s!==T.ME).every(s=>s.entries.every(e=>e.call!==c||e.t===Infinity));
      const held=(T.SEAL.held[c.id]||[]).length; return {call:c.id, hidden, held, open:T.SEAL.isOpen(c), row:!!d.el.querySelector('.sealrow')}}""")
    print('tearbtn',r)
    tb=r.get('tb') if isinstance(r,dict) else None
    if tb:
      await pg.mouse.click(tb['x'],tb['y']); await pg.wait_for_timeout(900)
      await pg.screenshot(path=OUT+'v5flow_torn_'+VP+'.png')
      print('after tear', await pg.evaluate("()=>{const T=__T,c=window.__c,d=T.DECK[c.id]; return {revealed:d.revealed, inTicket: document.getElementById('edTicket').contains(d.el), focus: window.ED && ED.focus, hidden:T.ALL.filter(s=>s!==T.ME).every(s=>s.entries.every(e=>e.call!==c||e.t===Infinity)), open:T.SEAL.isOpen(c)}}"))
    # back, change to pass, change back to back
    r=await pg.evaluate("""()=>{const T=__T,c=window.__c,d=T.DECK[c.id]; d.el.querySelector('.ctab.yes').click(); T.PAY.amt=700; T.consent(); const a=JSON.stringify(T.SEAL.mine[c.id]);
      const sealedCls=d.el.classList.contains('sealed'); d.el.querySelector('.sealchg').click(); const afterUnlock=!!T.SEAL.mine[c.id];
      d.el.querySelector('.ctab.no').click(); const b=T.SEAL.mine[c.id].verdict; T.SEAL.unlock(c); d.el.querySelector('.ctab.yes').click(); T.PAY.amt=800; T.consent();
      const leak=Object.values(T.INTENT.by).filter(s=>s.call===c && (s.detail || ['backed','passed'].includes(s.kind))).map(s=>s.kind+':'+s.detail);
      return {first:a, sealedCls, afterUnlock, pass:b, now:T.SEAL.mine[c.id], leak, myEntry: !!T.myEntryFor(c, T.UI.t)}}""")
    print('lock',json.dumps(r)[:900])
    await pg.wait_for_timeout(1200); await pg.screenshot(path=OUT+'v5flow_sealed_'+VP+'.png')
    r=await pg.evaluate("""()=>{const T=__T,c=window.__c; const d=T.DECK[c.id]; d.landed-= (c.consent*1000-1200); return true}""")
    for q in range(4):
      print(q, await pg.evaluate("()=>{const T=__T,d=T.DECK[window.__c.id]; if(!d) return 'no deck'; return {gone:!!d.gone, sd:!!d.sealDone, hold:Math.round(d.holdUntil-performance.now()), left:Math.round(d.landed+d.c.consent*1000-performance.now()), done:!!d.done, mine:!!T.myEntryFor(d.c,T.UI.t)}}"))
      await pg.wait_for_timeout(150)
    print('card', await pg.evaluate("()=>{const d=__T.DECK[window.__c.id]; if(!d) return 'no deck'; const r=d.el.getBoundingClientRect(); return {gone:d.gone, hold:d.holdUntil-performance.now(), done:d.el.classList.contains('done'), x:r.x, y:r.y, w:r.width, op:getComputedStyle(d.el).opacity, row:d.el.querySelector('.sealrow').textContent, stamp:d.el.querySelector('.stamp').textContent}}"))
    await pg.screenshot(path=OUT+'v5flow_flip_'+VP+'.png')
    r=await pg.evaluate("""()=>{const T=__T,c=window.__c,R=T.SEAL.results[c.id]; if(!R) return {noR:true, open:T.SEAL.isOpen(c)}; const mine=T.ME.entries.filter(e=>e.call===c); return {R:{lockT:R.lockT,px:R.px,void:R.void,tally:R.tally,field:R.field,seats:R.seats.map(s=>s.name+':'+s.verdict+(s.why?'('+s.why+')':''))}, riders: R.riders && Object.values(R.riders.bySeat).map(x=>x.name+' '+x.n+' '+x.verdict+' '+Math.round(x.filled)+' scale '+x.scale.toFixed(2)), mine:mine.map(e=>e.kind+' t='+(e.t===R.lockT)+' px='+e.lockPx+(e.fills?' fill='+e.fills[0].px:''))}}""")
    print('flip',json.dumps(r)[:1500])
    await pg.wait_for_timeout(5500); await pg.screenshot(path=OUT+'v5flow_after_'+VP+'.png')
    # run many windows fast to measure void rate and exercise sims
    for k in range(14):
      await pg.evaluate("""()=>{const T=__T; Object.values(T.DECK).forEach(d=>{ if(T.SEAL.isOpen(d.c) && d.landed!==Infinity) d.landed-=30000; })}""")
      await pg.wait_for_timeout(1500)
    r=await pg.evaluate("""()=>{const T=__T,rs=Object.values(T.SEAL.results); return {flips:rs.length, void:rs.filter(r=>r.void).length, backs:rs.reduce((a,r)=>a+r.tally.back,0), passes:rs.reduce((a,r)=>a+r.tally.pass,0), log:T.SEAL.log.reduce((a,l)=>(a[l.kind]=(a[l.kind]||0)+1,a),{})}}""")
    print('many',r)
    print('elim', await pg.evaluate("()=>__T.ALL.filter(s=>s.outAt).map(s=>({n:s.name, out:s.outAt, bad:s.entries.filter(e=>e.t>s.outAt&&e.kind==='back').map(e=>({t:e.t, id:e.call.id, sealed:e.sealed, lockPx:e.lockPx}))}))"))
    res=await pg.evaluate('()=>window.__evals()')
    bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res))
    for x in res:
      if x['name'].startswith('R5') and ('R56' in x['name'] or 'R57' in x['name'] or 'R58' in x['name']): print(' ','OK ' if x['ok'] else 'BAD',x['name'],'::',x['detail'][:260])
    for x in bad: print('  FAIL',x['name'],'::',x['detail'][:300])
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
