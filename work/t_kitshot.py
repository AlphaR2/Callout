import asyncio, os
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/kit/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=2000,height=2000))
    for f in sorted(os.listdir(S)):
      if not f.endswith('.svg'): continue
      await pg.goto('file://'+S+f); await pg.wait_for_timeout(150)
      el=await pg.query_selector('svg'); await el.screenshot(path=S+f.replace('.svg','.png'))
    await b.close()
asyncio.run(main())
