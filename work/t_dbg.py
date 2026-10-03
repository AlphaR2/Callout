import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.SPEC.setPage('rooms')"); await pg.wait_for_timeout(500)
    print(await pg.evaluate("""()=>{const r=document.querySelector('#sp .xroom'); return r.outerHTML.slice(0,900)+'\\n'+[...r.querySelectorAll('*')].slice(0,6).map(e=>e.className+' '+getComputedStyle(e).display+' '+getComputedStyle(e).height+' '+getComputedStyle(e).position).join('\\n')}"""))
    await b.close()
asyncio.run(main())
