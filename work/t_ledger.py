import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.wait_for_timeout(1500); pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(16000); pg.evaluate("()=>{window.__V7.ui().speed=12}"); pg.wait_for_timeout(30000)
    print(pg.evaluate("()=>JSON.stringify({pre:window.__V7.contest().preshowMin, st0:(window.__V7.contest().startedAt-1789565400000)/60000, ut0:(window.__V7.ui().t-1789565400000)/60000, min:(window.__V7.ui().t-window.__V7.contest().startedAt)/60000, speed:window.__V7.ui().speed, dbg:(()=>{const s=window.__V7.field()[1]; return [s.id, s.entries.length, s.outAt, (s.entries.find(e=>e.kind==='back')||{}).t-1789565400000, __t.book(s.id).trades, __t.SP.RULES.verifiedOnly, window.__V7.contest().play]})(), books:window.__V7.books().map(b=>b.trades+'/'+b.notional), snaps:EDLEDGER.events().filter(e=>e.type==='desk.snapshot').map(e=>e.data.why+':'+e.data.seats.reduce((a,x)=>a+x.notional,0))})"))
    print(pg.evaluate("()=>JSON.stringify(EDLEDGER.totals())")[:300])
    pg.evaluate("()=>{ const b=document.querySelector('[data-pt=\"ledger\"],[data-tab=\"ledger\"]'); b&&b.click(); }"); pg.wait_for_timeout(1200)
    pg.screenshot(path='ledger_panel.png')
    pg.evaluate("()=>window.__V3.AIR.off()"); pg.wait_for_timeout(2500)
    pg.evaluate("()=>document.querySelector('[data-lg=\"open\"]').click()"); pg.wait_for_timeout(1500)
    pg.screenshot(path='ledger_dash.png')
    print(pg.evaluate("()=>JSON.stringify(EDLEDGER.health())"))
    print([ (e['type'],e['room']) for e in pg.evaluate("()=>EDLEDGER.events()")][:20])
    print(errs[:3]); b.close()
