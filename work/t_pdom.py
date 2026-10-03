import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1280,height=720))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2000)
    print(await pg.evaluate("""()=>{const out=[]; const walk=(e,d)=>{ if(d>3) return; for(const c of e.children){ const r=c.getBoundingClientRect(); if(r.height<1) continue; out.push('  '.repeat(d)+c.tagName.toLowerCase()+'#'+c.id+'.'+(c.className+'').split(' ')[0]+' '+[r.x|0,r.y|0,r.width|0,r.height|0].join(',')+' flex:'+getComputedStyle(c).flex); if(d<2 || /pdRow|pdMon/.test(c.id)) walk(c,d+1);} }; walk(document.querySelector('#pd .lcol'),0); return out.join('\\n')}"""))
    await b.close()
asyncio.run(main())
