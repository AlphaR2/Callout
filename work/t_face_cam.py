import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for w,h in [(1440,900),(400,860)]:
      ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=w<700,has_touch=w<700); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+'t_p6.html'); await pg.wait_for_timeout(2500)
      print(w,'producer cam on:', await pg.evaluate("()=>__T.EV('toggleCam(true)').then(()=>__T.EV(\"!!camStream\"))"))
      await pg.evaluate("()=>document.querySelector('#v6Face [data-f=\"play\"]').click()"); await pg.wait_for_timeout(4000)
      r=await pg.evaluate("()=>({face:__T.EV('SEAT.face()'),cam:__T.EV('!!camStream'),box:!!document.querySelector('#edCam.on video'),self:!!document.querySelector('#edSelf.on video'),cta:document.getElementById('edCamCta')&&document.getElementById('edCamCta').hidden})")
      print(w,'after switch:',r); await pg.screenshot(path=S+'fc_%d.png'%w)
      await pg.evaluate("()=>__T.EV('toggleCam(false)')"); await pg.wait_for_timeout(300)
      await pg.evaluate("()=>document.querySelector('#v6Face [data-f=\"producer\"]').click()"); await pg.wait_for_timeout(3500)
      print(w,'back on producer after turning off:', await pg.evaluate("()=>({face:__T.EV('SEAT.face()'),cam:__T.EV('!!camStream')})"), 'errs', errs[:2])
      await ctx.close()
    await b.close()
asyncio.run(main())
