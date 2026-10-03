import asyncio, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE="()=>{const T=__T; try{ if(T.GL){T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render();} if (window.__V3 && window.__V3.AIR && document.getElementById('pd')) window.__V3.AIR.on(); else T.setLive(true); return T.UI.live}catch(e){ try{T.setLive(true); return T.UI.live}catch(x){return String(e)} } }"
async def names(b, F):
    pg=await b.new_page(viewport=dict(width=1440,height=900)); await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
    await pg.evaluate(LIVE); await pg.wait_for_timeout(6000)
    r=await pg.evaluate('()=>window.__evals()'); await pg.close(); return {x['name']:x['ok'] for x in r}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    a=await names(b,'t_v5.html'); v=await names(b,'t_p6.html#play')
    miss=[n for n in a if n not in v]
    print('Arena checks:',len(a),' in V6 play:',len(a)-len(miss),' missing:',len(miss))
    for n in miss: print('  -',n[:150])
    await b.close()
asyncio.run(main())
