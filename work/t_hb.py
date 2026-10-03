import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1300,height=900)); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-handbook.html'); await pg.wait_for_timeout(800)
    el=await pg.query_selector('text=Creators and venues pay for the show'); await el.scroll_into_view_if_needed()
    await pg.screenshot(path='/Users/nzubechukwuezudo/Downloads/earnduel/work/hb_bm.png')
    print(errs, await pg.evaluate("()=>document.querySelectorAll('#slides .slide').length"))
    await b.close()
asyncio.run(main())
