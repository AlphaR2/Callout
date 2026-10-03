import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in ['t_v5.html','t_p5.html','t_s1.html']:
      pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(3000)
      ev=await pg.evaluate('()=>window.__evals()'); bad=[(x['name'],x.get('detail','')[:300]) for x in ev if not x['ok']]
      print(F,'evals',len(ev)-len(bad),'/',len(ev))
      for x in bad: print('  FAIL',x)
      for x in ev:
        if x['name'].startswith(('R135','R136','R137')): print('  ',x['ok'],x['name'][:60],'|',x.get('detail','')[:400])
      for e in errs[:3]: print('ERR',e[:200])
      await pg.close()
    await b.close()
asyncio.run(main())
