import asyncio,sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page()
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=S+'bc0.png')
    print(await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,started:CONTEST.startedAt,gate:GL.gate(),air:document.getElementById(\"edAir\")&&document.getElementById(\"edAir\").outerHTML.slice(0,300)})')"))
    await b.close()
asyncio.run(main())
