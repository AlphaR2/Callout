import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def slide(pg, sel, dx):
    bb=await (await pg.query_selector(sel)).bounding_box(); x=bb['x']+20; y=bb['y']+bb['height']/2
    await pg.mouse.move(x,y); await pg.mouse.down(); 
    for i in range(12): await pg.mouse.move(x+dx*(i+1)/12,y)
    await pg.mouse.up(); await pg.wait_for_timeout(500)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.EV('ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:\"earnduel\"}})')")
    await slide(pg,'#edGo',400)
    st=await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live, sheet:$(\"shLive\").classList.contains(\"on\"), step:GL.step, ask:!!document.querySelector(\".gl-ask\")})')")
    print('arena after slide:',st); await pg.screenshot(path=S+'r136_arena_ask.png')
    # walk: next buttons to step 4, then hold
    for i in range(3):
        nx=await pg.query_selector('.gl-foot2 .next')
        if nx: await nx.click(); await pg.wait_for_timeout(300)
    print('step',await pg.evaluate("()=>__T.GL.step"), 'gate', await pg.evaluate("()=>JSON.stringify(__T.GL.gate())"))
    gb=await pg.query_selector('#goBtn'); bb=await gb.bounding_box()
    await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(1800); await pg.mouse.up(); await pg.wait_for_timeout(800)
    print('live?',await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,started:CONTEST.startedAt!==null,name:CONTEST.name})')"))
    await pg.evaluate("()=>__T.EV('UI.t += 20*60000; render(true)')"); await pg.wait_for_timeout(500)
    await slide(pg,'#edGo',-400)
    print('after end:',await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,started:CONTEST.startedAt,ended:CONTEST.endedAt,name:CONTEST.name,t0:UI.t===M.t0,asked:GL.asked,air:document.getElementById(\"edAir\").dataset.state})')"))
    await pg.screenshot(path=S+'r137_arena_after.png')
    await slide(pg,'#edGo',400)
    print('slide again:',await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live, step:GL.step, ask:!!document.querySelector(\".gl-ask\")})')"))
    for e in errs[:4]: print('ERR',e[:200])
    await ctx.close()
    # producer
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(3000)
    await pg.evaluate("()=>__T.EV('ONBOARD.set({id:{ok:true},photo:\"data:x\",cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:\"earnduel\"}})')")
    print('prod AIR.on unasked:', await pg.evaluate("()=>__T.EV('JSON.stringify({r:window.__V3.AIR.on(), live:UI.live, step:GL.step, sheet:$(\"shLive\").classList.contains(\"on\")})')"))
    await pg.evaluate("()=>__T.EV('GL.state.spons=\"off\"; GL.go(1)')"); await pg.wait_for_timeout(300)
    for i in range(4):
        pb=await pg.query_selector('[data-pass]')
        if pb: await pb.click(); await pg.wait_for_timeout(200)
    await pg.evaluate("()=>__T.EV('GL.go(4); window.__V3.AIR.on()')"); await pg.wait_for_timeout(800)
    print('prod live:', await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,name:CONTEST.name})')"))
    await pg.evaluate("()=>__T.EV('UI.t += 40*60000; ENGINE.air.sb=true; ENGINE.air.bug=true; ENGINE.air.l3=true; ENGINE.air.mo=false; OV.scene=null; render(true)')"); await pg.wait_for_timeout(1500)
    # capture the compositor canvas scorebug area
    ok=await pg.evaluate("""()=>{ const c=__T.EV('compStart()'); if(!c) return 'no canvas'; return c.width+'x'+c.height+'|'+c.toDataURL('image/png'); }""")
    if '|' in ok:
        import base64; open(S+'r138_comp.png','wb').write(base64.b64decode(ok.split(',')[1])); print('canvas',ok.split('|')[0])
    else: print(ok)
    await pg.evaluate("()=>__T.EV('window.__V3.AIR.off()')"); await pg.wait_for_timeout(800)
    print('prod after end:', await pg.evaluate("()=>__T.EV('JSON.stringify({live:UI.live,started:CONTEST.startedAt,name:CONTEST.name,air:Object.keys(ENGINE.air).filter(k=>ENGINE.air[k]),t0:UI.t===M.t0,gate:GL.gate().why})')"))
    await pg.screenshot(path=S+'r137_prod_after.png')
    for e in errs[:4]: print('ERR',e[:200])
    await b.close()
asyncio.run(main())
