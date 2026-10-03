from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(25000)
    print(pg.evaluate("()=>{ const t=__t; const s=window.__V7.field()[1]; const e=s.entries; return JSON.stringify({ut:window.__V7.ui().t, first:e[0]&&e[0].t, kinds:[...new Set(e.map(x=>x.kind))], end:t.book(s.id, 9e15)?{tr:t.book(s.id,9e15).trades,no:t.book(s.id,9e15).notional}:null, e0:JSON.stringify(e[0]).slice(0,300)})}"))
    print(pg.evaluate("()=>{ const t=__t; const r=t.rows(); return JSON.stringify((r||[]).slice(0,3).map(x=>({id:x.seat.id, keys:Object.keys(x.book).slice(0,40), trades:x.book.trades, notional:x.book.notional, gross:x.book.gross, n:x.seat.entries.length})))}"))
    b.close()
