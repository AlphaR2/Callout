from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(17000)
    pg.evaluate("()=>{ const u=__SG.ui(), segs=__SG.sched().segs; u.t = segs[segs.length-1].to + 5000; }"); pg.wait_for_timeout(1500)
    print(pg.evaluate("()=>{ const e=document.getElementById('v7Session'); const r=e.getBoundingClientRect(); const a=document.getElementById('pdAir'); const ar=a&&a.getBoundingClientRect(); return [e.className, e.parentElement.id||e.parentElement.className, JSON.stringify(r), a && JSON.stringify(ar), a && a.offsetParent && (a.offsetParent.id||a.offsetParent.className)] }"))
    b.close()
