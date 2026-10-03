import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def run(b,F,w,h,tag,venue):
    ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(1800)
    await pg.evaluate("()=>__T.EV(\"FLOOR.setPlay(CONTEST,'canvas') && CANVAS.setVenue('%s') && (render(true), 1)\")"%venue)
    await pg.wait_for_timeout(3500)
    print(tag, await pg.evaluate("()=>__T.EV('JSON.stringify({ready:!!CANVAS.ready, v:CANVAS.venue().name, lu:!document.getElementById(\"vcLineup\").hidden, n:document.querySelectorAll(\"#vcLineup [data-vcv]\").length})')"))
    await pg.screenshot(path=S+'byov_'+tag+'.png')
    fr=[f for f in pg.frames if f!=pg.main_frame]
    if fr:
      try: print(tag,'vn',await fr[0].inner_text('#vn'))
      except Exception as e: print('vn fail',str(e)[:80])
    for e in errs[:4]: print(' ERR',e[:200])
    await ctx.close()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    await run(b,'t_v5.html',1440,900,'arena_hl','hyperliquid')
    await run(b,'t_p5.html',1440,900,'prod_met','meteora')
    await run(b,'t_v5.html',390,844,'arena_ph','nectarfi')
    await b.close()
asyncio.run(main())
