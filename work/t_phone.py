import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera','microphone'])
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:160]))
    pg.goto('file://'+S+'v7.html'); pg.wait_for_timeout(1500); pg.evaluate("()=>localStorage.setItem('ed.onboard.v1', JSON.stringify({id:{ok:true,name:'Nzube'},photo:'data:image/png;base64,iVBORw0KGgo=',cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:'earnduel'}}))"); pg.reload(); pg.wait_for_timeout(3500)
    st="()=>({face: document.body.className.slice(0,80), nav:[...document.querySelectorAll('#v7Nav [data-v7nav]')].filter(b=>!b.hidden).map(b=>b.innerText.trim()), sess: (()=>{const s=document.getElementById('pdSess'); if(!s) return null; const r=s.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width)]})(), doors: !!document.querySelector('#v7Doors:not([hidden])'), live: window.__V7.ui().live, hscroll: document.documentElement.scrollWidth>innerWidth})"
    print('open:', json.dumps(pg.evaluate(st))); pg.screenshot(path='ph1.png')
    pg.screenshot(path='ph1full.png', full_page=True)
    pg.evaluate("()=>{window.__V7.setCfg({size:5}); window.__V7.redraw()}"); pg.wait_for_timeout(600)
    pg.click('#v7Nav [data-v7nav="newc"]'); pg.wait_for_timeout(1200); pg.screenshot(path='ph2.png')
    print('sheet open:', pg.evaluate("()=>{const s=document.getElementById('shLive'); return s && s.classList.contains('on')}"))
    # walk to the last step and create
    for i in range(8):
        if pg.query_selector('#newcBtn'): break
        n=pg.query_selector('#shLive .gl-btn.next')
        if not n: break
        n.click(); pg.wait_for_timeout(500)
    has=pg.query_selector('#newcBtn'); print('create button:', bool(has))
    if has: has.scroll_into_view_if_needed(); pg.screenshot(path='ph3.png'); has.click(); pg.wait_for_timeout(1200)
    print('created:', json.dumps(pg.evaluate(st)))
    pg.screenshot(path='ph4.png')
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(2500)
    print('go live:', json.dumps(pg.evaluate(st))); pg.screenshot(path='ph5.png')
    bell=pg.query_selector('#v7Doors .v7d-btn.bell'); print('bell visible:', bool(bell and bell.is_visible()), bell and bell.bounding_box())
    pg.evaluate("()=>window.__V7.camOn()"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(2000); pg.screenshot(path='ph6.png')
    pg.wait_for_timeout(15000); print('round one:', pg.evaluate("()=>window.__V7.contest().startedAt!==null")); pg.screenshot(path='ph7.png')
    print(errs[:5]); b.close()
