import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for (w,h,tag) in [(1440,900,'d'),(390,844,'p')]:
      ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(3000)
      print(tag, await pg.evaluate("()=>__T.EV(\"(function(){ const st = CONTEST.startedAt; CONTEST.startedAt = null; const a = FLOOR.setPlay(CONTEST,'canvas'), b = CANVAS.setVenue('roots'); CONTEST.startedAt = st; CANVAS.linkAll(); render(true); return a + '/' + b + '/' + CONTEST.play + '/' + CONTEST.venue; })()\")"))
      await pg.wait_for_timeout(4000)
      r=await pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+x['detail'][:160] for x in r if not x['ok']]
      print(tag,'evals',len(r)-len(bad),'/',len(r),'vc',len([x for x in r if x['name'].startswith('VC')]))
      for x in bad: print('  FAIL',x)
      print(tag, await pg.evaluate("()=>__T.EV('JSON.stringify({ready:!!CANVAS.ready, mode:CANVAS.state.mode, lu:!document.getElementById(\"vcLineup\").hidden, dis:document.querySelectorAll(\"#vcLineup button:disabled\").length})')"))
      await pg.screenshot(path=S+'spvc_'+tag+'.png')
      for e in errs[:4]: print(' ERR',e[:200])
      await ctx.close()
    await b.close()
asyncio.run(main())
