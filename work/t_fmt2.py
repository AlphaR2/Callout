import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in ['t_v5.html','t_p5.html']:
      pg=await b.new_page(viewport=dict(width=1440,height=900))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      await pg.evaluate("()=>__T.EV(\"renderLive(); open('shLive'); GL.go(1)\")"); await pg.wait_for_timeout(400)
      n=await pg.evaluate("""()=>new Promise(r=>{let n=0;const o=new MutationObserver(m=>{n++});o.observe(document.getElementById('liveBody'),{childList:true});setTimeout(()=>{o.disconnect();r(n)},3000)})""")
      print(F,'liveBody rerenders in 3s:',n)
      for i in [1,2,0]:
        await pg.click('.gl-drum-col[data-drum="turn"] [data-i="%d"]'%i); await pg.wait_for_timeout(400)
        print('  clicked',i,'->',await pg.evaluate("()=>__T.EV('CONTEST.play')"))
      await pg.close()
    await b.close()
asyncio.run(main())
