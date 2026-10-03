import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 't_p5.html'
Q="()=>__T.EV('JSON.stringify({live:UI.live, st:CONTEST.startedAt!==null, gate:GL.gate(), ob:!document.getElementById(\"obSheet\")||document.getElementById(\"obSheet\").hidden?\"closed\":\"open\", live_sheet:$(\"shLive\").classList.contains(\"on\"), step:GL.step, ready:ONBOARD.ready()})')"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900),permissions=['camera','microphone']); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(3000)
    print('start',await pg.evaluate(Q))
    # user presses go live
    print('AIR.on', await pg.evaluate("()=>__T.EV('String(window.__V3.AIR.on())')")); await pg.wait_for_timeout(600)
    print('after on',await pg.evaluate(Q))
    # walk go live to step 4 via Next buttons
    for i in range(4):
        nx=await pg.query_selector('.gl-foot2 .next')
        if nx and await nx.is_visible(): await nx.click(); await pg.wait_for_timeout(300)
    print('at step 4',await pg.evaluate(Q))
    gb=await pg.query_selector('#goBtn')
    if gb:
        bb=await gb.bounding_box(); await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(1800); await pg.mouse.up(); await pg.wait_for_timeout(600)
    print('after hold',await pg.evaluate(Q))
    fx=await pg.query_selector('[data-fix="onboard"]'); print('onboard fix button:', bool(fx))
    if fx: await fx.click(); await pg.wait_for_timeout(500)
    print('after fix',await pg.evaluate(Q))
    # onboarding walk by clicking
    async def ob(sel):
        el=await pg.query_selector('#obSheet '+sel)
        if not el: print('   missing',sel); return False
        await el.click(); await pg.wait_for_timeout(400); return True
    if await pg.query_selector('#obSheet:not([hidden])'):
        await ob('[data-ob="go"][data-v="id"]'); await ob('[data-ob="signin"][data-v="email"]')
        await pg.set_input_files('#obFile', S+'face.jpg'); await pg.wait_for_timeout(1200)
        await ob('[data-ob="go"][data-v="cam"]'); await ob('[data-ob="cam"]'); await pg.wait_for_timeout(3500)
        await ob('[data-ob="go"][data-v="mic"]'); await ob('[data-ob="mic"]')
        for k in range(14):
            await pg.wait_for_timeout(1000); t=await pg.evaluate("()=>{const o=document.getElementById('obMicOut'); return o?o.textContent:''}")
            if 'hear' in t.lower(): break
        print('mic says:', t, '| peak', await pg.evaluate("()=>__T.EV('JSON.stringify(ONBOARD.status())')"))
        ST="()=>__T.EV('JSON.stringify(ONBOARD.status().mic)+\" \"+(localStorage.getItem(\"ed.onboard.v1\")||\"\").includes(\"mic\\\":{\\\"ok\\\":true\")')"
        for k in range(3): print('  mic now', await pg.evaluate(ST)); await pg.wait_for_timeout(1000)
        await ob('[data-ob="go"][data-v="rules"]'); print('  after go rules', await pg.evaluate(ST))
        for c in await pg.query_selector_all('#obSheet .ob-rule input'): await c.check()
        await ob('[data-ob="rules"]'); print('  after rules', await pg.evaluate(ST)); await ob('[data-ob="acct"]'); print('  after acct', await pg.evaluate(ST))
        print('  dom mic row', await pg.evaluate("()=>[...document.querySelectorAll('#obSheet .ob-row')].map(r=>r.textContent).join(' | ')"))
        print('ob status', await pg.evaluate("()=>__T.EV('JSON.stringify({s:ONBOARD.status(), miss:ONBOARD.missing()})')"))
        await pg.screenshot(path=S+'ob_ready.png')
        b2=await pg.query_selector('#obSheet [data-ob="seat"]'); print('seat disabled', await b2.is_disabled()); await b2.click(timeout=3000); await pg.wait_for_timeout(600)
    print('after seat',await pg.evaluate(Q)); await pg.screenshot(path=S+'ob_after.png')
    gb=await pg.query_selector('#goBtn')
    if gb and await gb.is_visible():
        bb=await gb.bounding_box(); await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(1800); await pg.mouse.up(); await pg.wait_for_timeout(800)
        print('after 2nd hold',await pg.evaluate(Q))
    else:
        print('no visible hold; AIR.on again', await pg.evaluate("()=>__T.EV('String(window.__V3.AIR.on())')")); await pg.wait_for_timeout(600); print(await pg.evaluate(Q))
    await pg.screenshot(path=S+'ob_final.png')
    for e in errs[:5]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
