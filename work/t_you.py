import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    for mode in ['canvas']:
      await pg.evaluate("s=>__T.EV(s)", 'FLOOR.setPlay(CONTEST,"%s"); render(true)'%mode); await pg.wait_for_timeout(1500)
      await pg.evaluate("s=>__T.EV(s)", 'try{ CANVAS.linkAll(); ONBOARD.set({id:{ok:true},photo:"data:x",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:"venue:jupiter"}}); GL.state.spons="off"; GL.go(1); for(let n=0;n<10 && document.querySelector("[data-pass]");n++) document.querySelector("[data-pass]").click(); GL.go(4); if (window.__V3 && window.__V3.AIR) window.__V3.AIR.on(); else setLive(true); UI.t = CONTEST.startedAt + 9*60000; render(true);}catch(e){}'); await pg.wait_for_timeout(3000)
      print(mode, await pg.evaluate("s=>__T.EV(s)", """(()=>{ const me=(standingsLive(UI.t)).map(r=>r.seat).find(s=>s.human); setProgram(me,'screen'); render(true);
        const strips=[...document.querySelectorAll('#v3strips .strip')]; const lit=strips.filter(s=>s.querySelector('.ccap.on')).map(s=>s._seat?(s._seat.human?'ME':s._seat.name||'caller'):'stage');
        const hasMe=strips.some(s=>s._seat===me); const pip=$('v2pip'); return JSON.stringify({me:!!me, hasMe, lit, pipHidden:pip.hidden, disp:getComputedStyle(pip).display, air:ENGINE.air.pip, nopip:document.body.classList.contains('nopip')}) })()"""))
      for k in range(8):
       await pg.wait_for_timeout(700)
       r=await pg.evaluate('()=>window.__evals()'); print('  ',k,await pg.evaluate("s=>__T.EV(s)","PROGRAM.seat?(PROGRAM.seat.human?'ME':PROGRAM.seat.name):'stage'")); print('  fails',[x['name']+' :: '+x['detail'][:120] for x in r if not x['ok']])
    await b.close()
asyncio.run(main())
