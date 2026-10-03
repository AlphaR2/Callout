from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); msgs=[]
    pg.on('console', lambda m: msgs.append(m.text))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setPlay('paper')")
    print(pg.evaluate("()=>{ const c=window.__V7.contest(); const before=[c.startedAt,c.id]; let r; try{ r=window.__V3.AIR.on(); }catch(e){ r='ERR '+e.message } return {before, r:String(r), after:[c.startedAt,c.endedAt,c.id], toast:(document.querySelector('.toast,#toast')||{}).textContent} }"))
    pg.wait_for_timeout(1000)
    print(pg.evaluate("()=>{ const c=window.__V7.contest(); return [c.startedAt,c.endedAt,c.id, typeof window.__V3.AIR.on, Object.keys(window.__V3.AIR)] }"))
    # compare: V6 with floor
    pg2=b.new_page(viewport={'width':1920,'height':1080}); pg2.goto('file://'+S+'base_v6.html#producer'); pg2.wait_for_timeout(3000)
    print('v6 reveal:', pg2.evaluate("()=>{ window.__V3.AIR.on(); const c=window.__t.CONTEST; return [c.startedAt, c.play] }"))
    print([m for m in msgs if 'error' in m.lower()][:5])
    b.close()
