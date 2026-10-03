from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true); DOORS7.ring(true)}"); pg.wait_for_timeout(4000)
    q="()=>({src:getComputedStyle(document.getElementById('pdSrc')).display, onair:getComputedStyle(document.getElementById('pdOnAir')).display, L1:!!document.querySelector('#pdDock [data-lay=L1]')&&getComputedStyle(document.querySelector('#pdDock [data-lay=L1]')).display, mon:Math.round(document.getElementById('pdMon').getBoundingClientRect().width)})"
    print('auto', pg.evaluate(q)); pg.screenshot(path='min_auto.png')
    pg.evaluate("()=>window.__V3.AUTO().setMode('manual')"); pg.wait_for_timeout(1200); print('manual', pg.evaluate(q))
    print(errs[:3]); b.close()
