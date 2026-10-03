import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in ['t_v5.html','t_p5.html']:
      pg=await b.new_page(viewport=dict(width=1440,height=900)); msgs=[]
      pg.on('pageerror',lambda e: msgs.append('ERR '+str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      await pg.evaluate("()=>__T.EV(\"renderLive(); open('shLive'); GL.go(1)\")"); await pg.wait_for_timeout(400)
      print(F,'drums',await pg.evaluate("()=>[...document.querySelectorAll('.gl-drum-col')].map(c=>c.dataset.drum+':'+c.querySelectorAll('[data-i]').length).join(' ')"))
      col=await pg.query_selector('.gl-drum-col[data-drum="turn"]')
      items=await col.query_selector_all('[data-i]')
      for it in items:
        try:
          await it.click(timeout=2000); await pg.wait_for_timeout(300)
        except Exception as e: print(' click fail',str(e)[:150])
        col=await pg.query_selector('.gl-drum-col[data-drum="turn"]'); items2=await col.query_selector_all('[data-i]')
        print(' play now',await pg.evaluate("()=>__T.EV('CONTEST.play')"), await pg.evaluate("()=>document.querySelector('#toast,.toast') ? (document.querySelector('#toast,.toast').textContent||'').slice(0,80) : ''"))
      await col.focus(); await pg.keyboard.press('ArrowUp'); await pg.wait_for_timeout(300); print(' key up ->',await pg.evaluate("()=>__T.EV('CONTEST.play')"))
      await pg.screenshot(path=S+'fmt_'+F[:4]+'.png')
      for m in msgs[:3]: print(m[:200])
      await pg.close()
    await b.close()
asyncio.run(main())
