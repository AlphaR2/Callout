import asyncio, base64
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(3000)
    await pg.evaluate("()=>__T.EV('ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:\"earnduel\"}})')")
    await pg.evaluate("()=>__T.EV('FLOOR.setPlay(CONTEST,\"canvas\"); GL.state.spons=\"off\"; GL.go(1)')"); await pg.wait_for_timeout(500)
    for i in range(4):
        pb=await pg.query_selector('[data-pass]')
        if pb: await pb.click(); await pg.wait_for_timeout(200)
    await pg.evaluate("()=>__T.EV('CANVAS.linkAll(); GL.go(4); window.__V3.AIR.on()')"); await pg.wait_for_timeout(1000)
    print('gate', await pg.evaluate("()=>__T.EV('JSON.stringify(GL.gate())')")); await pg.evaluate("()=>__T.EV('if(!UI.live) setLive(true)')"); await pg.wait_for_timeout(800); print('live', await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,play:CONTEST.play,skin:CANVAS.skin()})')"))
    await pg.evaluate("()=>__T.EV('$(\"shLive\").classList.remove(\"on\"); UI.t = CONTEST.startedAt + 8*60000; render(true)')"); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.EV('ONBOARD.close && ONBOARD.close(); document.querySelectorAll(\".sheet.on\").forEach(x=>x.classList.remove(\"on\")); UI.t += 6*60000; OV.scene=null; ENGINE.air.mo=false; ENGINE.air.sb=true; ENGINE.air.bug=true; render(true)')"); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=S+'vc_prod_stage.png')
    el=await pg.query_selector('#hotzone')
    if el: await el.screenshot(path=S+'vc_prod_hz.png')
    print(await pg.evaluate("()=>{ const sc=document.getElementById('stageCards'); const ch=[]; for(let n=sc;n&&n!==document.body;n=n.parentElement){ const cs=getComputedStyle(n); ch.push((n.id||String(n.className).slice(0,20))+' z='+cs.zIndex+' pos='+cs.position+' disp='+cs.display+' w='+(n.getBoundingClientRect().width|0)); } const vc=document.getElementById('vcHost'); const cv=[]; for(let n=vc;n&&n!==document.body;n=n.parentElement){ const cs=getComputedStyle(n); cv.push((n.id||String(n.className).slice(0,20))+' z='+cs.zIndex); } const on=[...sc.querySelectorAll('.ovz.on')].map(x=>String(x.className)); return ch.join(' < ')+' || VC: '+cv.join(' < ')+' || ON: '+on.join(','); }"))
    ok=await pg.evaluate("""()=>{ const c=__T.EV('compStart()'); return c.toDataURL('image/png'); }""")
    await pg.wait_for_timeout(800)
    ok=await pg.evaluate("""()=>__T.EV('COMP.cv.toDataURL(\"image/png\")')""")
    open(S+'vc_prod_comp.png','wb').write(base64.b64decode(ok.split(',')[1]))
    for e in errs[:4]: print('ERR',e[:200])
    await b.close()
asyncio.run(main())
