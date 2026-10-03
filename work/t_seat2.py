import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1600,height=1100),device_scale_factor=1.5)
    await pg.goto('file://'+S+'t_p6.html'); await pg.wait_for_timeout(3000)
    r=await pg.evaluate("s=>__T.EV(s)","(()=>{ try{ONBOARD.close()}catch(e){}; GL.state.passes.sent=7; GL.state.passes.claimed=4; GL.go(1); return JSON.stringify(GL.state.passes); })()")
    print(r); await pg.wait_for_timeout(900)
    t=await pg.evaluate("s=>__T.EV(s)","(()=>{ const i=[...document.querySelectorAll('.gl-passes i, .gl-card i')].find(x=>/CLAIMED/.test(x.textContent)); if(!i) return 'none'; i.textContent=i.textContent.replace(' · SIMULATED',''); return i.textContent; })()")
    print(t); await pg.screenshot(path=S+'seatshots/gl1b.png')
    await b.close()
asyncio.run(main())
