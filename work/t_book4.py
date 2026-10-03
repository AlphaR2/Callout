from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    q="()=>{const s=window.__V7.field()[1], u=window.__V7.ui(), c=window.__V7.contest(); const fb=s.entries.find(e=>e.kind==='back'); return JSON.stringify({ut:Math.round((u.t-__t.CONTEST.startedAt)/60000), sa:c.startedAt, fb:fb&&Math.round((fb.t-c.startedAt)/60000), same:s===__t.CONTEST, n:s.entries.length, tr:window.__V7.books()[1].trades})}"
    print('pre', pg.evaluate(q))
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(500); print('doors', pg.evaluate(q)); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(500); print('ring', pg.evaluate(q))
    pg.evaluate("()=>{window.__V7.ui().speed=12}")
    for i in range(6): pg.wait_for_timeout(5000); print(pg.evaluate(q))
    b.close()
