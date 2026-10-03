import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
SZ={'wide':(1920,1080),'desktop':(1440,900),'laptop':(1280,800),'phone':(390,844),'side':(844,390)}
only=sys.argv[2:] or list(SZ)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k in only:
        w,h=SZ[k]; mob=k in('phone','side'); ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto('file://'+S+sys.argv[1]); await pg.wait_for_timeout(4000)
        r=await pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+x['detail'][:200] for x in r if not x['ok']]
        print(k,'evals',len(r)-len(bad),'/',len(r),'errs',len(errs))
        for x in bad: print('   FAIL',x)
        for e in errs[:5]: print('   ERR',e[:300])
        await pg.screenshot(path=S+'sp_'+k+'.png')
        await ctx.close()
    await b.close()
asyncio.run(main())
