import asyncio, base64
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE=open(S+'t_all2.py').read().split('LIVE="')[1].split('"\n')[0]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1920,height=1080)); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate(LIVE); await pg.wait_for_timeout(8000)
    await pg.evaluate("()=>{__T.UI.speed=0.05}")
    await pg.evaluate("()=>__T.compStart()")
    for n in range(1,10):
      await pg.evaluate("n=>__T.BX2.scene(n)",n); await pg.wait_for_timeout(1500)
      hz=await pg.query_selector('#hotzone'); await hz.screenshot(path=S+f'scn_{n}.png')
      d=await pg.evaluate("()=>{ __T.EV('compDraw()'); return __T.COMP.cv.toDataURL('image/png') }")
      open(S+f'scn_{n}_out.png','wb').write(base64.b64decode(d.split(',')[1]))
    await pg.evaluate("()=>__T.BX2.release()")
    print('errs',errs[:5])
    await b.close()
asyncio.run(main())
