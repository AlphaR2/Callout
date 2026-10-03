import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    for w,h,tag in [(1440,900,'d'),(390,844,'p')]:
      ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+'t_v5.html#contest=abc&role=seat'); await pg.wait_for_timeout(2500)
      print(tag,'auto-open', await pg.evaluate("()=>!document.getElementById('obSheet').hidden"), await pg.evaluate("()=>__T.EV('ONBOARD.step')"))
      await pg.screenshot(path=S+'ob_%s_1.png'%tag)
      await pg.click('[data-ob="signin"][data-v="google"]'); await pg.wait_for_timeout(300)
      await pg.set_input_files('#obFile', S+'face.jpg'); await pg.wait_for_timeout(800)
      print(' photo', await pg.evaluate("()=>document.getElementById('obPhotoOut').textContent"))
      await pg.screenshot(path=S+'ob_%s_2.png'%tag)
      await pg.click('[data-ob="go"][data-v="cam"]'); await pg.click('[data-ob="cam"]'); await pg.wait_for_timeout(2500)
      print(' cam', await pg.evaluate("()=>document.getElementById('obCamOut').textContent"))
      await pg.screenshot(path=S+'ob_%s_3.png'%tag)
      await pg.click('[data-ob="go"][data-v="mic"]'); await pg.click('[data-ob="mic"]'); await pg.wait_for_timeout(6000)
      print(' mic', await pg.evaluate("()=>document.getElementById('obMicOut').textContent"))
      await pg.click('[data-ob="go"][data-v="rules"]'); 
      for c in await pg.query_selector_all('.ob-rule input'): await c.check()
      await pg.click('[data-ob="rules"]'); await pg.wait_for_timeout(200)
      await pg.screenshot(path=S+'ob_%s_4.png'%tag)
      await pg.click('[data-ob="acct"]'); await pg.wait_for_timeout(300)
      print(' ready', await pg.evaluate("()=>__T.EV('ONBOARD.ready()+\" \"+ONBOARD.missing()')"))
      await pg.screenshot(path=S+'ob_%s_5.png'%tag)
      await pg.click('[data-ob="seat"]'); await pg.wait_for_timeout(300)
      # venues format: account step needs relinking
      await pg.evaluate("()=>__T.EV(\"FLOOR.setPlay(CONTEST,'canvas')\")")
      print(' venues missing', await pg.evaluate("()=>__T.EV('ONBOARD.missing().join()')"))
      await pg.evaluate("()=>__T.EV(\"ONBOARD.open('id')\")"); await pg.wait_for_timeout(300); await pg.screenshot(path=S+'ob_%s_6.png'%tag)
      await pg.evaluate("()=>{__T.EV('ONBOARD.close()'); __T.EV(\"FLOOR.setPlay(CONTEST,'reveal'); renderLive(); open('shLive'); GL.go(1)\")}"); await pg.wait_for_timeout(400)
      await pg.screenshot(path=S+'ob_%s_7.png'%tag)
      for e in errs[:4]: print('ERR',e[:200])
      await ctx.close()
    await b.close()
asyncio.run(main())
