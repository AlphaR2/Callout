from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>{window.__V3.GL().go(4)}"); pg.wait_for_timeout(800); pg.screenshot(path='doors_sheet.png')
    print('sheet:', pg.evaluate("()=>[...document.querySelectorAll('#liveBody .gl-hold')].map(x=>x.innerText.replace(/\\s+/g,' ')).join(' || ')"))
    pg.evaluate("()=>document.getElementById('standBtn').click()"); pg.wait_for_timeout(800)
    print('after close:', pg.evaluate("()=>JSON.stringify({live:window.__V7.ui().live, started:window.__V7.contest().startedAt, ended:window.__V7.contest().endedAt, bar:!document.getElementById('v7Doors').hidden})"))
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(800)
    print('reopen:', pg.evaluate("()=>JSON.stringify({doors:DOORS7.isOpen()})"))
    print(errs[:3]); b.close()
