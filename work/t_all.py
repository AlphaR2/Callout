import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
SZ={'desktop':(1440,900),'laptop':(1280,760),'wide':(1920,1200),'phone':(390,844),'side':(844,390)}
LIVE="()=>{const T=__T; try{ if(T.GL){T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render();} if (window.__V3 && window.__V3.AIR) window.__V3.AIR.on(); else T.setLive(true); return T.UI.live}catch(e){ try{T.setLive(true); return T.UI.live}catch(x){return String(e)} } }"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in sys.argv[1:]:
      for k,(w,h) in SZ.items():
        mob=k in('phone','side'); ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
        r0=await pg.evaluate('()=>window.__evals()'); b0=[x['name'] for x in r0 if not x['ok']]
        lv=await pg.evaluate(LIVE); await pg.wait_for_timeout(9000)
        r1=await pg.evaluate('()=>window.__evals()'); b1=[x['name']+' :: '+x['detail'][:160] for x in r1 if not x['ok']]
        print(F,k,'rest',len(r0)-len(b0),'/',len(r0),'live',len(r1)-len(b1),'/',len(r1), 'errs',len(errs))
        for x in b0: print('   REST FAIL',x)
        for x in b1: print('   LIVE FAIL',x)
        for e in errs[:3]: print('   ERR',e[:200])
        await ctx.close()
    await b.close()
asyncio.run(main())
