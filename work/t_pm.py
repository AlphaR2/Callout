import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in ['t_p5.html','t_v5.html']:
      pg=await b.new_page(viewport=dict(width=1440,height=900))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.t = CONTEST.startedAt + 14*60000; render(true)"); await pg.wait_for_timeout(2500)
      print(F, await pg.evaluate("s=>__T.EV(s)", "JSON.stringify([...document.querySelectorAll('.cmemo')].map(m=>[m.offsetWidth, m.closest('[id]') && m.closest('[id]').id]))"))
      await pg.close()
    await b.close()
asyncio.run(main())
