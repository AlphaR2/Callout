import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in ['t_p5.html','t_s1.html']:
      ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(e.stack or str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      for venue,skin in [('jupiter','native'),('meteora','earnduel'),('jupiter','earnduel')]:
        await pg.evaluate("()=>__T.EV(\"(function(){ const st=CONTEST.startedAt; CONTEST.startedAt=null; FLOOR.setPlay(CONTEST,'canvas'); CANVAS.setVenue('%s'); CANVAS.setSkin('%s'); CONTEST.startedAt=st; CANVAS.linkAll(); render(true); })()\")"%(venue,skin))
        await pg.wait_for_timeout(3000)
        info=await pg.evaluate("()=>__T.EV(\"JSON.stringify({inline:CANVAS.state.inline, frames:document.querySelectorAll('#vcHost iframe').length, sh:document.querySelectorAll('#vcHost .vcshadow').length, chip:(document.getElementById('vcBrand')||{}).textContent})\")")
        fr=[f for f in pg.frames if f!=pg.main_frame and not f.is_detached()]
        w=None
        if fr: w=await fr[-1].evaluate("()=>document.querySelector('.w').dataset.skin+' '+getComputedStyle(document.querySelector('.w')).backgroundColor")
        print(F,venue,skin,info,len(fr),w)
      for e in errs[:3]: print('ERR',e[:600])
      await ctx.close()
    await b.close()
asyncio.run(main())
