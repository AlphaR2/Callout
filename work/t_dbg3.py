import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE=open(S+'t_all2.py').read().split('LIVE="')[1].split('"\n')[0]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1920,height=1080))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate(LIVE); await pg.wait_for_timeout(5000)
    for n in [1,8]:
      await pg.evaluate("n=>__T.BX2.scene(n)",n); await pg.wait_for_timeout(1200)
      print(await pg.evaluate("""()=>{ const z=document.querySelector('#stageCards .zmo'); const r=e=>{const q=e&&e.getBoundingClientRect(); return q?[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)]:null}; return JSON.stringify({mo:__T.EV('ENGINE.air.mo'), kind:__T.EV('OV.mo.kind'), cls:z.className, zone:r(z), edov:r(document.querySelector('#stageCards .edov')), child:z.firstElementChild&&z.firstElementChild.className, cr:r(z.firstElementChild), lb:r(z.querySelector('.ovlb2')), op:getComputedStyle(z).opacity}) }"""))
    await b.close()
asyncio.run(main())
