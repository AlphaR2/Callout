import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
VP=sys.argv[1]
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP=='phone'
    ctx=await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=S+'p5open_%s_0.png'%VP)
    print(await pg.evaluate("""()=>[...document.querySelectorAll('.sheet.on')].map(s=>s.id)"""))
    # air/go controls
    print(await pg.evaluate("""()=>[...document.querySelectorAll('[id*=ir],[id*=Go],[id*=go],.air *')].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>20).slice(0,15).map(e=>({id:e.id,c:(e.className+'').slice(0,40),t:(e.textContent||'').trim().slice(0,30),r:(r=>[r.x|0,r.y|0,r.width|0,r.height|0])(e.getBoundingClientRect())}))"""))
    for e in errs: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
