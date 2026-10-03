import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F,tag,w,h in [('t_p5.html','prod',1440,900),('t_v5.html','arena',1440,900),('t_p5.html','prodph',390,844)]:
      ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      r=await pg.evaluate("()=>__T.EV(\"(function(){ FLOOR.setPlay(CONTEST,'canvas'); renderLive(); open('shLive'); GL.go(1); return document.querySelectorAll('.gl-drum-col').length + ' drums · venue drum ' + !!document.querySelector('.gl-drum-col.child'); })()\")")
      print(tag,r); await pg.wait_for_timeout(600)
      # spin the venue drum by keyboard
      col=await pg.query_selector('.gl-drum-col.child')
      if col:
        await col.focus(); await pg.keyboard.press('ArrowDown'); await pg.wait_for_timeout(300)
        print(tag,'venue now', await pg.evaluate("()=>__T.EV('CONTEST.venue')"))
      await pg.screenshot(path=S+'gl3_'+tag+'.png')
      ev=await pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in ev if not x['ok']]; print(tag,'evals',len(ev)-len(bad),'/',len(ev),bad[:3])
      for e in errs[:3]: print('ERR',e[:200])
      await ctx.close()
    await b.close()
asyncio.run(main())
