import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); logs=[]
    pg.on('console',lambda m: logs.append(m.text))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.EV(\"renderLive(); open('shLive'); GL.go(1); window.__t=[]; const T0=toast; toast=m=>{window.__t.push(m); return T0(m)}\")")
    print(await pg.evaluate("()=>__T.EV('String(FLOOR.setPlay).slice(0,500)')"))
    await pg.click('.gl-drum-col[data-drum="turn"] [data-i="1"]'); await pg.wait_for_timeout(300)
    print('toasts',await pg.evaluate("()=>__T.EV('JSON.stringify(window.__t)')"), await pg.evaluate("()=>__T.EV('CONTEST.play+\" locked \"+(CONTEST.startedAt)')"))
    el=await pg.evaluate("""()=>{const r=document.querySelector('.gl-drum-col[data-drum="turn"] [data-i="1"]').getBoundingClientRect(); const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return e.outerHTML.slice(0,200)+' | '+JSON.stringify(r)}""")
    print(el)
    print(logs[-5:])
    await b.close()
asyncio.run(main())
