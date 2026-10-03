import asyncio, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
K=['pass','wallet','email','post','story','cred-player','placard','cred-crew','cred-press','cred-guest','thumb','stickers']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1600,height=1000))
    await pg.goto('file://'+S+'t_p6.html'); await pg.wait_for_timeout(3000)
    info=await pg.evaluate("s=>__T.EV(s)","(()=>{ const r={}; return JSON.stringify({seats:(typeof KIT!=='undefined')}); })()")
    print(info)
    for k in K:
      svg=await pg.evaluate("s=>__T.EV(s)","KIT.render('%s')"%k)
      if not svg: print('none',k); continue
      open(S+'kitshots/'+k+'.svg','w').write(svg)
    # seat count & names
    print(await pg.evaluate("s=>__T.EV(s)","JSON.stringify((typeof CONTEST!=='undefined'&&CONTEST.seats||[]).length)"))
    pg2=await b.new_page(device_scale_factor=2)
    for k in K:
      try: svg=open(S+'kitshots/'+k+'.svg').read()
      except: continue
      await pg2.set_content('<html><body style="margin:0;background:#0B0C0E">'+svg.replace('<svg','<svg id="art" style="display:block;max-width:1400px;height:auto"',1)+'</body></html>')
      await pg2.wait_for_timeout(700)
      el=await pg2.query_selector('#art'); bb=await el.bounding_box(); print(k,bb['width'],bb['height'])
      await el.screenshot(path=S+'kitshots/'+k+'.png')
    await b.close()
asyncio.run(main())
