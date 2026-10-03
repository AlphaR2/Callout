import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport=dict(width=1440,height=900))).new_page()
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{const T=__T; T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render(); window.__V3.AIR.on();}")
    await pg.wait_for_timeout(int(sys.argv[1]) if len(sys.argv)>1 else 20000)
    print(await pg.evaluate("""()=>{const L=[...document.querySelectorAll('#pd *')].filter(e=>e.offsetParent||e.getClientRects().length).filter(e=>{const c=getComputedStyle(e).color, b=getComputedStyle(e).backgroundColor; return /(240, 68, 90)|(61, 220, 132)/.test(c+b)}); const MONEY=document.querySelectorAll('x'); return L.filter(e=>e.tagName==='I').slice(0,8).map(e=>e.outerHTML.slice(0,160)+' <- '+(e.parentElement.className||e.parentElement.id))}"""))
    print(await pg.evaluate("()=>{const E=__T.AUTO.engine; return JSON.stringify({mode:E.mode, log:E.log.slice(-25).map(l=>[Math.round(l.w/1000),l.rule,l.outcome,l.note].join(' | '))})}"))
    await pg.screenshot(path=S+'ap_live.png')
    await b.close()
asyncio.run(main())
