import asyncio, sys
from playwright.async_api import async_playwright
SP='/Users/nzubechukwuezudo/Downloads/earnduel/work'
ST="""JSON.stringify((()=>{const c=__V7.contest(),u=__V7.ui();let ph='';try{ph=__V7.schedule&&JSON.stringify(Object.keys(__V7.schedule()))}catch(e){};return {live:u.live,t:u.t,name:c.name,id:c.id,created:c.createdAt,st:c.startedAt,en:c.endedAt,newc:localStorage.getItem('ed.newc.v1'),setup:(localStorage.getItem('ed.setup.v1')||'').slice(0,200),phase:(document.getElementById('v2phase')||{}).textContent, ls:Object.keys(localStorage)}})())"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=await b.new_context(viewport={'width':1400,'height':900})
    pg=await ctx.new_page()
    await pg.goto('file://'+SP+'/v7.html#producer'); await pg.wait_for_timeout(4500)
    await pg.evaluate("NEWC.create()"); await pg.evaluate("__V7.setLive(true)"); await pg.wait_for_timeout(800)
    await pg.evaluate("DOORS7.ring(true)"); await pg.wait_for_timeout(4000)
    print('sched', await pg.evaluate("(()=>{const s=__V7.schedule();return JSON.stringify(s,(k,v)=>typeof v==='object'&&v&&v.name?v.name:v).slice(0,600)})()"))
    await pg.evaluate("(()=>{const s=__V7.schedule();const u=__V7.ui();u.t=(s.end||s.endsAt||s.close||u.t)+60000})()")
    await pg.wait_for_timeout(4000)
    print('DONE-STATE', await pg.evaluate(ST))
    await pg.screenshot(path=SP+'/c_done.png')
    if sys.argv[1]=='reload':
      await pg.reload(); await pg.wait_for_timeout(5000)
      print('RELOAD-AFTER-DONE', await pg.evaluate(ST)); await pg.screenshot(path=SP+'/c_reload_done.png')
    else:
      await pg.evaluate("__V3.AIR.off()"); await pg.wait_for_timeout(2500)
      print('AFTER-END', await pg.evaluate(ST))
      await pg.reload(); await pg.wait_for_timeout(5000)
      print('RELOAD-AFTER-END', await pg.evaluate(ST)); await pg.screenshot(path=SP+'/c_reload_end.png')
    await b.close()
asyncio.run(main())
