import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1]; pre=sys.argv[2]; live=len(sys.argv)>3
LIVE="()=>{const T=__T; try{ if(T.GL){T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render();} window.__V3.AIR.on(); document.querySelectorAll('.sheet.on').forEach(s=>s.classList.remove('on')); return T.UI.live}catch(e){return String(e)} }"
SZ={'desk':(1440,900),'wide':(1920,1080),'laptop':(1280,760)}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k,(w,h) in SZ.items():
      ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page()
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      if live: await pg.evaluate(LIVE); await pg.wait_for_timeout(6000)
      info=await pg.evaluate("""()=>{const q=s=>{const e=document.querySelector(s); if(!e) return 'none'; const r=e.getBoundingClientRect(); return [r.x|0,r.y|0,r.width|0,r.height|0]}; return {mon:q('#pdMon'),hz:q('#hotzone'),onair:q('#pdOnAir'),row:q('#pdRow'),tl:q('#pdTl'),src:q('#pdSrc'),dock:q('#pdDock'),rcol:q('#pd .rcol'),lcol:q('#pd .lcol')}}""")
      print(k,info)
      await pg.screenshot(path=S+'%s_%s.png'%(pre,k)); await ctx.close()
    await b.close()
asyncio.run(main())
