import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE=open(S+'t_all2.py').read().split('LIVE="')[1].split('"\n')[0]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500); await pg.evaluate(LIVE); await pg.wait_for_timeout(4000)
    await pg.click('[data-lay="L4"]'); await pg.wait_for_timeout(500); await pg.click('[data-scn="4"]'); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=S+'p5_scenes.png'); await b.close()
asyncio.run(main())
