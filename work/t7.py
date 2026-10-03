import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport=dict(width=2000,height=825))).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/work/v3wrap.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>document.getElementById('trayStream').click()"); await pg.wait_for_timeout(300)
    for i in range(3):
        await pg.locator('#shLive .pseat.open').first.click(); await pg.wait_for_timeout(150)
    await pg.evaluate("()=>document.querySelectorAll('.sheet.on').forEach(x=>x.classList.remove('on'))")
    bb=await pg.locator('#v3stream').bounding_box(); y=bb['y']+bb['height']/2
    await pg.mouse.move(bb['x']+20,y); await pg.mouse.down(); await pg.mouse.move(bb['x']+bb['width']-6,y,steps=10); await pg.mouse.up(); await pg.wait_for_timeout(1500)
    print('state', await pg.evaluate("()=>document.getElementById('v3air').dataset.state"), [s for s in await pg.evaluate("()=>[...document.querySelectorAll('.sheet.on')].map(x=>x.id)")])
    await pg.screenshot(path='/Users/nzubechukwuezudo/Downloads/earnduel/work/v3f_live.png')
    res=await pg.evaluate('()=>window.__evals()'); bad=[r for r in res if not r['ok']]; print('EVALS',len(res)-len(bad),'/',len(res)); [print(' FAIL',r['name'],r['detail'][:150]) for r in bad]
    print(errs[:3]); await b.close()
asyncio.run(main())
