import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE=open(S+'t_all5.py').read().split('LIVE="')[1].split('"\nasync')[0]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>__T.EV(\"FLOOR.setPlay(CONTEST,'canvas')\")"); await pg.evaluate(LIVE); await pg.wait_for_timeout(1000)
    await pg.evaluate("()=>{const T=__T; const sc=T.EV('contestSchedule(CONTEST)'); const r=sc.segs.find(s=>s.kind==='round'); T.UI.t=r.from+Math.round((r.to-r.from)*0.35); T.UI.playing=true;}")
    await pg.wait_for_timeout(1500)
    print(await pg.evaluate("()=>__T.EV('JSON.stringify({ph: contestState(UI.t, FIELD(), (x, tt) => SP.seatBook(M, x, tt)).phase, ended: CONTEST.endedAt, started: CONTEST.startedAt, t: UI.t, st: CANVAS.tradingState(FIELD()[1]), k: TIME.now().kind})')"))
    await b.close()
asyncio.run(main())
