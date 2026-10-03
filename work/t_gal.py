import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
# usage: t_gal.py name 'js-expression-returning-html' [w h]
items=json.loads(open(S+'gal_items.json').read())
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1920,height=1080))
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>{const T=__T; T.SEATS.slice(0,7).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true); T.UI.t+=45*60000; }"); await pg.wait_for_timeout(3000)
    await pg.evaluate("()=>{const g=document.createElement('div'); g.id='GAL'; g.className='edov'; g.style.cssText='position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:99999;background:linear-gradient(#1b1d21,#0d0e10);display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:24px;padding:40px;box-sizing:border-box;--ov-s:1'; document.body.appendChild(g);}")
    for name,expr in items:
      try:
        await pg.evaluate("(e)=>{document.getElementById('GAL').innerHTML=(new Function('return ('+e+')'))()}", expr)
      except Exception as ex: print('ERR',name,str(ex)[:200]); continue
      await pg.wait_for_timeout(250)
      await pg.screenshot(path=S+'gal_'+name+'.png')
      print('shot',name)
    for e in errs[:5]: print('PAGEERR',e[:200])
    await b.close()
asyncio.run(main())
