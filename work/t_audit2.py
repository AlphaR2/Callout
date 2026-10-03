from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:150]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    print('face', pg.evaluate("()=>[location.hash, !!document.getElementById('pd'), !!document.getElementById('ed')]"))
    pg.screenshot(path='m_p1.png')
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(2500); pg.screenshot(path='m_p2.png')
    print('doors', pg.evaluate("()=>{const d=document.getElementById('v7Doors'); return d? (d.hidden?'hidden':d.className+' '+JSON.stringify(d.getBoundingClientRect())):'none'}"))
    print('watch card', pg.evaluate("()=>!!document.getElementById('v7WatchCard')"), 'dock', pg.evaluate("()=>!!document.getElementById('v7Dock')"))
    seat=pg.evaluate("()=>{ try{ return window.__V7.contest().id }catch(e){return null} }"); print('cid', seat)
    print(errs[:3]); b.close()
