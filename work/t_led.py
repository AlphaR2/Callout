import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h in [(1300,900),(390,844)]:
      pg=await b.new_page(viewport=dict(width=w,height=h)); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-cost-ledger.html'); await pg.wait_for_timeout(800)
      await pg.fill('#fSpend','25000'); await pg.wait_for_timeout(200)
      print(w, await pg.evaluate("()=>['cX','cXs','vX','vXs','vCac','b1','b2','b3','b3r','marg'].map(i=>i+': '+document.getElementById(i).textContent).join('\\n')"))
      print('hscroll', await pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth"))
      await pg.screenshot(path='/Users/nzubechukwuezudo/Downloads/earnduel/work/led_%d.png'%w, full_page=True)
      for e in errs: print('ERR',e)
      await pg.close()
    await b.close()
asyncio.run(main())
