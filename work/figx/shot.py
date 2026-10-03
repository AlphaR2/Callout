import asyncio, sys
from playwright.async_api import async_playwright
f=sys.argv[1]; out=sys.argv[2]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1700,height=700))
    await pg.set_content('<body style="margin:0;background:#333">'+open(f).read()+'</body>'); await pg.wait_for_timeout(300)
    await pg.locator('svg').first.screenshot(path=out); await b.close()
asyncio.run(main())
