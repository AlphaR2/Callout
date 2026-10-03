import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport=dict(width=1440,height=900))).new_page()
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{const T=__T; try{T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render(); window.__V3.AIR.on();}catch(e){return String(e)}}")
    q="()=>__T.EV(\"JSON.stringify({t:(UI.t-M.t0)/1000, speed:UI.speed, playing:UI.playing, start:(CONTEST.startedAt-M.t0)/1000, hBig:(document.getElementById('hBig')||{}).getAttribute&&document.getElementById('hBig').getAttribute('aria-label'), sb:(document.querySelector('.ovsb .clk')||{}).textContent, tl:[...document.querySelectorAll('[id*=Clk],[id*=clk],.tlclk')].map(e=>e.id+':'+e.textContent).slice(0,5), cs:(()=>{const c=ovCs();return [c.phase,c.round,c.onBreak,Math.round(c.left/1000),Math.round((c.toNext||0)/1000)]})()})\")"
    for i in range(3):
      print(await pg.evaluate(q)); await pg.wait_for_timeout(3000)
    await pg.screenshot(path=S+'clk_now.png')
    await b.close()
asyncio.run(main())
