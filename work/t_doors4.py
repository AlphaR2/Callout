from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{window.__V3.GL().go(4)}"); pg.wait_for_timeout(800); pg.screenshot(path='doors_sheet.png')
    pg.evaluate("()=>document.querySelector('.gl-hold[data-v7d]').click()"); pg.wait_for_timeout(800)
    print('sheet ring:', pg.evaluate("()=>JSON.stringify({cd:DOORS7.counting(), sheet:document.getElementById('shLive').classList.contains('on')})"))
    # scheduled: fresh page
    pg2=ctx.new_page(); pg2.on('pageerror',lambda e: errs.append(str(e))); pg2.goto('file://'+S+'v7.html#producer'); pg2.wait_for_timeout(3000)
    print('sched:', pg2.evaluate("""()=>{const g=window.__V3.GL(); const d=new Date(Date.now()-60000), bl=new Date(Date.now()+120000), hm=x=>String(x.getHours()).padStart(2,'0')+':'+String(x.getMinutes()).padStart(2,'0'); Object.assign(g.state,{start:'scheduled',date:d.toDateString(),doors:hm(d),bell:hm(bl)}); return JSON.stringify(DOORS7.when())}"""))
    pg2.wait_for_timeout(1500)
    print('auto doors:', pg2.evaluate("()=>JSON.stringify({live:window.__V7.ui().live, doors:DOORS7.isOpen(), toast:(document.querySelector('#toast,.toast')||{}).textContent})"))
    print(errs[:3]); b.close()
