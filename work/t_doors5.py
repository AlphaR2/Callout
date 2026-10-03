from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    print(pg.evaluate("""()=>{const g=window.__V3.GL(); g.state.asked=true; try{ONBOARD.nudgeAll&&0}catch(e){} return g.gate().why}"""))
    print(pg.evaluate("""()=>{ try{ if(typeof ONBOARD!=='undefined'&&ONBOARD.complete) ONBOARD.complete(); }catch(e){} const g=window.__V3.GL(); return Object.keys(typeof ONBOARD!=='undefined'?ONBOARD:{}).join(',')+' | '+g.gate().why}"""))
    b.close()
