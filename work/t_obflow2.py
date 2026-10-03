import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 't_p5.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900),permissions=['camera','microphone']); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    EV=lambda code: pg.evaluate("s=>__T.EV(s)", code)
    Q=lambda: EV("JSON.stringify({live:UI.live, why:GL.gate().why, ob:document.getElementById('obSheet')&&!document.getElementById('obSheet').hidden, sheet:$('shLive').classList.contains('on'), step:GL.step, obStep:(document.querySelector('#obSheet .ob-st.cur .l')||{}).textContent, miss:ONBOARD.missing()})")
    async def click(sel, t=3000):
        el=await pg.query_selector(sel)
        if not el: return False
        await el.click(timeout=t); await pg.wait_for_timeout(400); return True
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(3000)
    await EV("window.__V3 ? window.__V3.AIR.on() : (renderLive(), open('shLive'))"); await pg.wait_for_timeout(500)
    for i in range(4): await click('.gl-foot2 .next')
    print('step4', await Q())
    gb=await pg.query_selector('#goBtn'); bb=await gb.bounding_box(); await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(300); await pg.mouse.up(); await pg.wait_for_timeout(500)
    print('blocked hold opens the seat check:', await Q())
    await click('#obSheet [data-ob="signin"][data-v="email"]')
    await pg.set_input_files('#obFile', S+'face.jpg'); await pg.wait_for_timeout(1200)
    print('after photo, next button:', await EV("(document.querySelector('#obSheet .ob-on')||{}).textContent||''"))
    await click('#obSheet .ob-on'); await click('#obSheet [data-ob="cam"]'); await pg.wait_for_timeout(3500)
    await click('#obSheet .ob-on'); print('now on', await Q())
    await click('#obSheet [data-ob="mic"]'); await pg.wait_for_timeout(1500)
    # leave before the mic check finishes, the way a hurried host would
    await click('#obSheet [data-ob="go"][data-v="rules"]')
    for c in await pg.query_selector_all('#obSheet .ob-rule input'): await c.check()
    await click('#obSheet [data-ob="rules"]'); await click('#obSheet [data-ob="acct"]')
    print('after account:', await Q()); await pg.screenshot(path=S+'ob2_after_acct.png')
    for attempt in range(3):
        if 'mic' not in json.loads(await Q())['miss']: break
        await click('#obSheet [data-ob="mic"]')
        for k in range(16):
            await pg.wait_for_timeout(1000)
            if 'mic' not in json.loads(await Q())['miss']: break
    print('mic done:', await Q())
    await click('#obSheet .ob-on'); print('review', await Q()); await pg.screenshot(path=S+'ob2_ready.png')
    await click('#obSheet [data-ob="seat"]'); await pg.wait_for_timeout(600)
    print('after take my seat:', await Q()); await pg.screenshot(path=S+'ob2_back.png')
    for f in ['fill','free','collect']:
        if await click('[data-fix="%s"]'%f): print('  fixed', f)
    gb=await pg.query_selector('#goBtn'); bb=await gb.bounding_box(); await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(1800); await pg.mouse.up(); await pg.wait_for_timeout(800)
    print('FINAL', await Q())
    for e in errs[:5]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
