import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>__T.EV(\"FLOOR.setPlay(CONTEST,'canvas')\")"); await pg.wait_for_timeout(3500)
    print(await pg.evaluate("()=>JSON.stringify(__T.EV('CANVAS.state.zones'))"))
    print(await pg.evaluate("()=>['edBug','edCam','edCanvas','vcHost'].map(id=>{const e=document.getElementById(id); if(!e) return id+' none'; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return id+' '+[r.x,r.y,r.width,r.height].map(Math.round)+' vis='+cs.visibility+' disp='+cs.display+' z='+cs.zIndex+' pos='+cs.position})"))
    await b.close()
asyncio.run(main())
