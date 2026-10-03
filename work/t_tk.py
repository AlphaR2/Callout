import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.t = CONTEST.startedAt + 14*60000; render(true)"); await pg.wait_for_timeout(1500)
    print(await pg.evaluate("s=>__T.EV(s)", "(()=>{ const d=Object.values(DECK)[0]; reveal(d.c); render(true); return JSON.stringify({rev:d.revealed, memo: !!d.memo, tk: !!document.querySelector('#edTicket .cmemo')}) })()"))
    await pg.wait_for_timeout(1200)
    m=await pg.query_selector('#edTicket .cmemo')
    if m:
      print(await pg.evaluate("s=>__T.EV(s)", "(()=>{ const m=document.querySelector('#edTicket .cmemo'); m.click(); const a=m.className; return JSON.stringify({a, speakIsWave: speak===WAVE.speak, src: speak.toString().slice(0,80)}) })()"))
      await pg.wait_for_timeout(1000)
      t=await pg.query_selector('#edTicket'); await t.screenshot(path=S+'wv_count.png')
      await pg.wait_for_timeout(4200)
      t=await pg.query_selector('#edTicket'); await t.screenshot(path=S+'wv_ticket.png')
      print(await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({playing: !!document.querySelector('#edTicket .cmemo.playing'), lit: document.querySelectorAll('#edTicket .cmemo .wave b.lit').length, n: document.querySelectorAll('#edTicket .cmemo .wave b').length, head: !!document.querySelector('#edTicket .wave b.wv-head')})"))
    print('errs', errs[:3]); await b.close()
asyncio.run(main())
