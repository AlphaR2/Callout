import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport=dict(width=1440,height=900))).new_page()
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    print(await pg.evaluate(sys.argv[1]))
    await b.close()
asyncio.run(main())
