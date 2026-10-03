from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)")
    for i in range(30):
        pg.wait_for_timeout(1000)
        if pg.evaluate("()=>document.querySelectorAll('#v7Dock .card').length")>0: break
    print('auto', pg.evaluate("()=>window.__V3.AUTO().mode"), 'cards', pg.evaluate("()=>document.querySelectorAll('#v7Dock .card').length"))
    pg.evaluate("()=>{window.__V7.ui().playing=false}")
    rip=pg.query_selector('#v7Dock .card .rip'); bb=rip.bounding_box() if rip else None; print('rip', bb)
    if bb:
        pg.mouse.move(bb['x']+bb['width']*0.5, bb['y']+bb['height']*0.5); pg.mouse.down(); 
        for k in range(1,12): pg.mouse.move(bb['x']+bb['width']*0.5+k*20, bb['y']+bb['height']*0.5); pg.wait_for_timeout(30)
        pg.mouse.up(); pg.wait_for_timeout(1200)
    print('yes btn', pg.evaluate("()=>!!document.querySelector('#v7Dock .card .ctab.yes')"))
    pg.screenshot(path='hp_reveal2.png')
    if pg.evaluate("()=>!!document.querySelector('#v7Dock .card .ctab.yes')"):
        pg.click('#v7Dock .card .ctab.yes'); pg.wait_for_timeout(700)
        print('pay sheet', pg.evaluate("()=>{const s=document.getElementById('shPay'); return s.classList.contains('on')+' '+getComputedStyle(s).opacity}"))
        pg.screenshot(path='hp_pay.png')
        hb=pg.query_selector('#pHold').bounding_box(); pg.mouse.move(hb['x']+hb['width']/2, hb['y']+hb['height']/2); n0=pg.evaluate("()=>window.__V7.hp.me().entries.length"); pg.mouse.down(); pg.wait_for_timeout(2200); pg.mouse.up(); pg.wait_for_timeout(1500)
        print('entries', n0, '->', pg.evaluate("()=>window.__V7.hp.me().entries.length"), pg.evaluate("()=>JSON.stringify(window.__V7.hp.me().entries.slice(-1).map(e=>({k:e.kind,v:e.verdict,amt:e.amt})))"), pg.evaluate("()=>JSON.stringify(SEAL? null:null)") if False else '')
    print(errs[:3]); b.close()
