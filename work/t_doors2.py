import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("f=>window.__V7.setPlay(f)", 'floor'); pg.wait_for_timeout(2000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(2000)
    pg.evaluate(FAKE); pg.wait_for_timeout(1500)
    print(pg.evaluate("()=>document.getElementById('v7Doors').innerText.replace(/\\s+/g,' ').slice(0,90)"))
    pg.screenshot(path='doors_floor_ready.png')
    print(pg.evaluate("()=>JSON.stringify(DOORS7.ring(false))"))
    for i in range(4):
        pg.wait_for_timeout(1000*(1 if i==0 else 5))
        print(pg.evaluate("()=>{const t=__t, c=window.__V7.contest(), u=window.__V7.ui(); const sch=t.schedule(); const sg=sch.segs.find(s=>u.t>=s.from&&u.t<s.to); return JSON.stringify({cd:DOORS7.counting(), seg:sg&&sg.kind+' '+(sg.name||''), toRound:Math.round((sch.segs.find(s=>s.kind==='round').from-u.t)/1000), pre:c.preshowMin, trade:(document.querySelector('.tr-why,.lock-why')||{}).textContent||''})}"))
    pg.screenshot(path='doors_floor_cd.png')
    print(errs[:3]); b.close()
