import json,sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
def run(p,w,h,tag,mobile=False):
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,permissions=['camera','microphone'])
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:160]))
    pg.goto('file://'+S+'v7.html'+('' if mobile else '#producer')); pg.wait_for_timeout(1500)
    pg.evaluate("()=>localStorage.setItem('ed.onboard.v1', JSON.stringify({id:{ok:true,name:'N'},photo:'data:image/png;base64,iVBORw0KGgo=',cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:'earnduel'}}))")
    pg.reload(); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{window.__V7.setCfg({size:5}); window.__V7.redraw()}"); pg.wait_for_timeout(500)
    # create the contest through New contest (as a host would)
    pg.evaluate("()=>NEWC.open(1)"); pg.wait_for_timeout(800)
    for i in range(8):
        if pg.query_selector('#newcBtn'): break
        n=pg.query_selector('#shLive .gl-btn.next'); 
        if not n: break
        n.click(); pg.wait_for_timeout(400)
    pg.click('#newcBtn'); pg.wait_for_timeout(900)
    print(tag,'rail hidden under setup?', 'n/a', '| created', pg.evaluate("NEWC.created()"))
    # Go live from the Show sheet
    pg.click('.r7-btn[data-r7="show"]'); pg.wait_for_timeout(600)
    sw=pg.query_selector('#r7s-show #v3stream') or pg.query_selector('#r7s-show #pdAir [role=switch]') or pg.query_selector('#r7s-show #pdAir button, #r7s-show #pdAir .go, #r7s-show #pdAir')
    sw.click(); pg.wait_for_timeout(2500)
    s=lambda: pg.evaluate("()=>({live:window.__V7.ui().live, state:document.querySelector('.r7-btn[data-r7=show]').dataset.state, st:document.querySelector('.r7-btn[data-r7=show] .r7-st').textContent, open:RAIL7._S.open, v6sheet:!!document.querySelector('.sheet.on'), railOpacity:getComputedStyle(document.getElementById('v7Rail')).opacity})")
    print(tag,'after Go live', json.dumps(s()))
    pg.screenshot(path=f'rail2_{tag}_doors.png')
    if pg.evaluate("RAIL7._S.open")!='show': 
        if mobile and pg.evaluate("RAIL7._S.open"): pg.mouse.click(30,120); pg.wait_for_timeout(400)
        pg.click('.r7-btn[data-r7="show"]'); pg.wait_for_timeout(600)
    bell=pg.query_selector('#r7s-show #v7Doors .v7d-btn.bell'); print(tag,'bell in sheet:', bool(bell and bell.is_visible()))
    bell.click(); pg.wait_for_timeout(1500); print(tag,'after ring', json.dumps(s()))
    pg.screenshot(path=f'rail2_{tag}_bell.png')
    pg.wait_for_timeout(15000); print(tag,'round one', pg.evaluate("window.__V7.contest().startedAt!==null"), json.dumps(s()))
    pg.click('.r7-btn[data-r7="director"]') if not mobile else (pg.mouse.click(30,120), pg.wait_for_timeout(400), pg.click('.r7-btn[data-r7="director"]'))
    pg.wait_for_timeout(700); print(tag,'director sheet h', pg.evaluate("Math.round(document.getElementById('r7s-director').getBoundingClientRect().height)"))
    pg.screenshot(path=f'rail2_{tag}_director.png')
    print(tag,'errors',errs[:4]); b.close()
with sync_playwright() as p:
    run(p,1600,1000,'desk'); run(p,390,844,'phone',True)
