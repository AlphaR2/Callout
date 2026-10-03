import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    for F in ['t_p5.html']:
      pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      await pg.evaluate("()=>__T.EV('FLOOR.setPlay(CONTEST,\"canvas\"); render(true)')"); await pg.wait_for_timeout(3500)
      r0=await pg.evaluate('()=>window.__evals()'); b0=[x['name']+' :: '+x['detail'][:200] for x in r0 if not x['ok']]
      await pg.evaluate("()=>__T.EV('try{ CANVAS.linkAll(); if (typeof ONBOARD!==\"undefined\") ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:\"venue:jupiter\"}}); GL.state.spons=\"off\"; GL.go(1); for(let n=0;n<10 && document.querySelector(\"[data-pass]\");n++) document.querySelector(\"[data-pass]\").click(); GL.go(4); if (window.__V3 && window.__V3.AIR) window.__V3.AIR.on(); else setLive(true); $(\"shLive\").classList.remove(\"on\"); UI.t = CONTEST.startedAt + 9*60000; render(true);}catch(e){}')"); await pg.wait_for_timeout(6000)
      await pg.evaluate("s=>__T.EV(s)", "window.__extraEvals.push(add=>{ const st=[...document.querySelectorAll('#v3strips .strip')]; add('ZDBG', true, JSON.stringify({pgm:PROGRAM.seat&&PROGRAM.seat.id, lit:st.filter(x=>x.querySelector('.ccap.on')).map(x=>x._seat?x._seat.id:'stage'), me:st.map(x=>x._seat===PROGRAM.seat), pipH:$('v2pip').hidden, pipD:getComputedStyle($('v2pip')).display, air:ENGINE.air.pip, live:UI.live, pb:window.__pbErr, ps:window.__psErr, strips:st.length, host:!!$('v3strips'), vis: $('v3strips') && $('v3strips').offsetParent!==null})) })")
      r1=await pg.evaluate('()=>window.__evals()')
      print('   ', [x['detail'] for x in r1 if x['name']=='ZDBG']); b1=[x['name']+' :: '+x['detail'][:200] for x in r1 if not x['ok']]
      print('   PGMDBG', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({ids:[...document.querySelectorAll('#v3strips .strip')].map(x=>x._seat?x._seat.id+(x._seat===PROGRAM.seat?'*':'')+(x.querySelector('.ccap.on')?'L':''):'stage'+(x.querySelector('.ccap.on')?'L':'')), same: PROGRAM.seat? (standingsLive(UI.t).map(r=>r.seat).includes(PROGRAM.seat)):null, pgm: PROGRAM.seat && PROGRAM.seat.id, kind: PROGRAM.kind, log: PROGRAM.log.slice(-4).map(e=>e.seat+'/'+e.kind), ob: !!document.getElementById('obSheet') && !document.getElementById('obSheet').hidden, cam: typeof camStream!=='undefined' && !!camStream})"))
      vc=[x for x in r1 if 'as in the recording' in x['name']]
      print(F,'venues rest',len(r0)-len(b0),'/',len(r0),'live',len(r1)-len(b1),'/',len(r1),'errs',len(errs))
      print('   started', await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live, pb:window.__pbErr, ps:window.__psErr,st:CONTEST.startedAt!==null,gate:GL.gate().why})')"))
      for x in vc: print('   NEW', x['ok'], x['detail'][:200])
      for x in b0: print('   REST FAIL',x)
      for x in b1: print('   LIVE FAIL',x)
      for e in errs[:3]: print('   ERR',e[:200])
      await pg.close()
    await b.close()
asyncio.run(main())
