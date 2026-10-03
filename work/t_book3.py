from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(1000)
    print(pg.evaluate("""()=>{ const u=window.__V7.ui(); __t.seek(u.t+40*60000); const b=window.__V7.books(); return JSON.stringify({ut:u.t, a:b.map(x=>x.trades), c:['s1','s2'].map(id=>__t.book(id).trades), playing:u.playing}) }"""))
    pg.wait_for_timeout(2000)
    print(pg.evaluate("()=>JSON.stringify({ut:window.__V7.ui().t, a:window.__V7.books().map(x=>x.trades)})"))
    b.close()
