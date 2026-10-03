import asyncio, sys
from playwright.async_api import async_playwright
SP='/Users/nzubechukwuezudo/Downloads/earnduel/work'
VIS="""JSON.stringify(['glswipe','v3stream','v3air','trayStream','standBtn','recBtn','edGo','v7Doors','newcBtn'].map(id=>{const e=document.getElementById(id);if(!e)return id+':none';const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return id+':'+(r.width>0&&r.height>0&&cs.visibility!=='hidden'?'VIS '+Math.round(r.x)+','+Math.round(r.y)+' '+(e.innerText||'').replace(/\\s+/g,' ').slice(0,60):'hidden')}))"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    W,H=(390,844) if sys.argv[1]=='m' else (1400,900)
    ctx=await b.new_context(viewport={'width':W,'height':H})
    pg=await ctx.new_page()
    await pg.goto('file://'+SP+'/v7.html#producer'); await pg.wait_for_timeout(4500)
    print('idle',await pg.evaluate(VIS))
    await pg.evaluate("NEWC.create()"); await pg.evaluate("__V7.setLive(true)"); await pg.wait_for_timeout(800)
    await pg.evaluate("DOORS7.ring(true)"); await pg.wait_for_timeout(3000)
    print('live',await pg.evaluate(VIS))
    await pg.evaluate("(()=>{const s=__V7.schedule();__V7.ui().t=s.to+30000})()"); await pg.wait_for_timeout(4000)
    print('done',await pg.evaluate(VIS))
    print(await pg.evaluate("JSON.stringify({live:__V7.ui().live,en:__V7.contest().endedAt,rec:__V7.rec&&String(Object.keys(__V7.rec()||{})), toast:document.getElementById('toast').textContent, phase:(document.getElementById('v2phase')||{}).textContent})"))
    await pg.screenshot(path=SP+'/d_done_'+sys.argv[1]+'.png')
    await b.close()
asyncio.run(main())
