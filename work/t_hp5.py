from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)")
    for i in range(12):
        pg.wait_for_timeout(2500)
        print(pg.evaluate("()=>{let c=[];try{c=window.__V7.hp.calls()}catch(e){return 'ERR '+e.message} return JSON.stringify({n:c.length, deck:Object.keys(DECK||{}).length, html:(document.querySelector('#v7Dock [data-k=deck]')||{}).innerHTML?.slice(0,120), c0:c[0]})}") if False else pg.evaluate("()=>{let c; try{c=window.__V7.hp.calls()}catch(e){return 'ERR '+e.message} return JSON.stringify({n:c.length, html:(document.querySelector('#v7Dock [data-k=deck]')||{}).innerHTML.slice(0,100), c0:c[0]})}"))
    print(errs[:3]); b.close()
