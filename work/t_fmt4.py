import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F,w,h in [('t_v5.html',1440,900),('t_v5.html',390,844)]:
      pg=await b.new_page(viewport=dict(width=w,height=h), has_touch=w<500)
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      await pg.evaluate("()=>__T.EV(\"renderLive(); open('shLive'); GL.go(1)\")"); await pg.wait_for_timeout(400)
      for d,i in [('size',1),('round',3),('turn',2)]:
        await pg.click('.gl-drum-col[data-drum="%s"] [data-i="%d"]'%(d,i)); await pg.wait_for_timeout(300)
      print(w,await pg.evaluate("()=>__T.EV('JSON.stringify({size:CONTEST.size,round:CONTEST.roundMin,brk:CONTEST.breakMin,play:CONTEST.play,venueDrum:!!document.querySelector(\".gl-drum-col.child\")})')"))
      await pg.screenshot(path=S+'fmt_after_%d.png'%w)
      await pg.close()
    await b.close()
asyncio.run(main())
