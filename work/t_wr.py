import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=900,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_s1.html#wrist'); await pg.wait_for_timeout(2500)
    print(await pg.evaluate("""()=>{ const st=document.getElementById('wxStage'); const r=st&&st.getBoundingClientRect(); const top=document.elementFromPoint(450,450); return JSON.stringify({hash:location.hash, st:!!st, r: r&&[r.width,r.height], disp: st&&getComputedStyle(st).display, z: st&&getComputedStyle(st).zIndex, full: document.body.className, top: top && (top.id||top.className), bodyKids:[...document.body.children].map(x=>x.id||x.className).slice(0,12)}) }"""))
    print(errs[:3]); await b.close()
asyncio.run(main())
