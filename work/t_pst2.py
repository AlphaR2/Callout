import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
Q="()=>__T.EV('JSON.stringify({live:UI.live, st:CONTEST.startedAt, t:UI.t-M.t0, play:CONTEST.play})')"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.EV('FLOOR.setPlay(CONTEST,\"canvas\"); render(true)')"); await pg.wait_for_timeout(3000)
    r0=await pg.evaluate('()=>window.__evals()')
    print('after rest evals',await pg.evaluate(Q))
    await pg.evaluate("()=>__T.EV('CANVAS.linkAll(); ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:\"venue:jupiter\"}}); GL.state.spons=\"off\"; GL.go(1); for(let n=0;n<10 && document.querySelector(\"[data-pass]\");n++) document.querySelector(\"[data-pass]\").click(); GL.go(4); window.__V3.AIR.on()')")
    print('after on',await pg.evaluate(Q)); await pg.wait_for_timeout(3000); print('3s',await pg.evaluate(Q))
    await pg.evaluate("s=>__T.EV(s)", '(()=>{ let v = CONTEST.startedAt; window.__stk=[]; Object.defineProperty(CONTEST, "startedAt", { configurable:true, enumerable:true, get(){ return v; }, set(x){ if (x===null && v!==null) window.__stk.push(new Error().stack.split(String.fromCharCode(10)).slice(1,7).join(" | ")); v = x; } }); })()')
    names=await pg.evaluate("()=>{ const out=[]; const R=window.__evals(); return R.map(x=>x.name) }")
    print('after live evals',await pg.evaluate(Q))
    fails=await pg.evaluate("()=>window.__evals().filter(x=>!x.ok).map(x=>x.name+' :: '+x.detail)"); print(fails); print(await pg.evaluate('()=>window.__stk')); print('after 2nd',await pg.evaluate(Q))
    await b.close()
asyncio.run(main())
