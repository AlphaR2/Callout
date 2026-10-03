import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page()
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2000)
    print(await pg.evaluate("()=>__T.EV('JSON.stringify({t0:M.t0,t1:M.t1,span:(M.t1-M.t0)/60000,keys:Object.keys(M).slice(0,20)})')"))
    print(await pg.evaluate("()=>__T.EV('String(standingsLive).slice(0,600)')"))
    await b.close()
asyncio.run(main())
