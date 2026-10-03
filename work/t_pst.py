import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    for play in ['reveal','canvas']:
      pg=await b.new_page(viewport=dict(width=1440,height=900))
      await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
      await pg.evaluate("()=>__T.EV('FLOOR.setPlay(CONTEST,\"%s\"); CANVAS.linkAll(); ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:ONBOARD.status ? \"venue:jupiter\" : \"x\"}}); GL.state.spons=\"off\"; GL.go(1); for(let n=0;n<10 && document.querySelector(\"[data-pass]\");n++) document.querySelector(\"[data-pass]\").click(); GL.go(4)')"%play)
      for k in range(4):
        print(play,k,await pg.evaluate("()=>__T.EV('JSON.stringify({g:GL.gate().why, live:UI.live, st:CONTEST.startedAt, t:UI.t-M.t0})')"))
        if k==0: print(await pg.evaluate("()=>__T.EV('String(window.__V3.AIR.on())')"))
        await pg.wait_for_timeout(1500)
      await pg.close()
    await b.close()
asyncio.run(main())
