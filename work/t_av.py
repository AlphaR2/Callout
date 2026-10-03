import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=900,height=900))
    await pg.goto('file://'+S+'t_s1.html#wrist'); await pg.wait_for_timeout(2000)
    await pg.evaluate("s=>__T.EV(s)", "WATCH.demo('alert')"); await pg.wait_for_timeout(500)
    print(await pg.evaluate("()=>{ const b=document.querySelector('.wx-av b'); const cs=getComputedStyle(b); return cs.fontSize+' '+cs.fontFamily+' '+cs.width }"))
    await b.close()
asyncio.run(main())
