from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
    pg.evaluate("()=>window.__V7.setPlay('reveal')"); pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(300)
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>{ for (const q in STAGEGRID.CUES) { STAGEGRID.CUES[q].min/=4; STAGEGRID.CUES[q].hold/=4; } }")
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(800)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    pg.wait_for_timeout(26000)
    pg.evaluate("()=>RAIL7.open('director')"); pg.wait_for_timeout(700); pg.evaluate("()=>{ const b=[...document.querySelectorAll('#pdTabs button')].find(x=>x.textContent.trim()==='Stage'); b&&b.click(); }"); pg.wait_for_timeout(1500)
    pg.screenshot(path=S+'sg/panel_cues_full.png')
    el=pg.query_selector('#sgPanel'); print('panel', bool(el))
    if el:
        pg.evaluate("()=>{ const k=[...document.querySelectorAll('#sgPanel .sgp-k')].find(x=>/CUE SHEET/.test(x.textContent)); k&&k.scrollIntoView(); }"); pg.wait_for_timeout(300)
        el.screenshot(path=S+'sg/panel_cues.png')
    print('errors', errs); b.close()
