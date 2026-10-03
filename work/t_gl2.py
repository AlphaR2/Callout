import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1920,height=1080))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{ __T.EV(\"open('shLive')\"); __T.GL.state.spons='off'; __T.GL.go(4); }"); await pg.wait_for_timeout(500)
    print(await pg.evaluate("""()=>{ const e=document.getElementById('goBtn'); const out=[e.className, getComputedStyle(e).backgroundColor];
      for (const ss of document.styleSheets){ let rs; try{rs=ss.cssRules}catch(x){continue} for(const r of rs){ if(r.selectorText && e.matches(r.selectorText) && /background/.test(r.style.cssText)) out.push(r.selectorText+' {'+r.style.cssText.slice(0,120)); } } return out.join('\\n'); }"""))
    await b.close()
asyncio.run(main())
