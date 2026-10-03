import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>{const T=__T; T.SEATS.slice(0,5).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true); T.UI.t+=40*60000;}"); await pg.wait_for_timeout(2000)
    print(await pg.evaluate("""()=>{const rows=document.getElementById('edRows'); const b0=rows.querySelector('.srow2[data-seat]:not(.me)'); b0.click(); const on=rows.querySelector('.srw.on'); const bd=on&&on.querySelector('.abody'); return {on:!!on, n:rows.querySelectorAll('.srw.on').length, cam:!!(bd&&bd.querySelector('.acam')), cells:bd?bd.querySelectorAll('.aproof > span').length:0, pos:!!(bd&&bd.querySelector('.apos')), btn:!!(bd&&bd.querySelector('.abtn'))}}"""))
    await b.close()
asyncio.run(main())
