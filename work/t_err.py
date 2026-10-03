import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console '+m.text) if m.type=='error' else None)
    await pg.goto('file://'+S+sys.argv[1]); await pg.wait_for_timeout(3000)
    for e in errs[:8]: print(e[:400])
    await b.close()
asyncio.run(main())
