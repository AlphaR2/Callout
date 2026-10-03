import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
SZ={'desktop':(1440,900),'phone':(390,844)}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k in (sys.argv[2:] or SZ):
      w,h=SZ[k]; mob=k=='phone'; ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+sys.argv[1]); await pg.wait_for_timeout(3000)
      lead="__T.standingsLive(__T.UI.t).find(x=>!x.out).seat.id"
      r=await pg.evaluate("()=>{const s=__T.SPEC; const id="+lead+"; const a=s.newCopy({sid:id,mode:'auto',amt:50,cap:150}); return a.ok||a.why}")
      print(k,'copy',r)
      await pg.evaluate("()=>{ const S=__T.SPEC.S; S.copies.forEach(c=>{ c.t0 = __T.UI.t - 40*60000; }); }")
      for page in ['watch','copy','league','rooms','hall']+(['feed','you'] if mob else []):
        await pg.evaluate("p=>__T.SPEC.setPage(p)",page); await pg.wait_for_timeout(700)
        await pg.screenshot(path=S+'tour_'+k+'_'+page+'.png')
      await pg.evaluate("p=>__T.SPEC.setPage('watch')",None)
      for sh in ['copy','basket','research','state','share']:
        if sh=='copy': await pg.evaluate("()=>__T.SPEC.openSheet({kind:'copy',sid:"+lead+"})")
        elif sh=='state': await pg.evaluate("()=>__T.SPEC.openSheet({kind:'state',cp:__T.SPEC.S.copies[0].id})")
        elif sh=='share': await pg.evaluate("()=>__T.SPEC.openSheet({kind:'share',key:'x',sid:"+lead+",pnl:12,toast:'Copy closed · +$12'})")
        else: await pg.evaluate("k=>__T.SPEC.openSheet({kind:k})",sh)
        await pg.wait_for_timeout(600); await pg.screenshot(path=S+'tour_'+k+'_sh_'+sh+'.png'); await pg.evaluate("()=>__T.SPEC.closeSheet()")
      for e in errs[:5]: print('  ERR',e[:300])
      await ctx.close()
    await b.close()
asyncio.run(main())
