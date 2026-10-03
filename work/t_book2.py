from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    print(pg.evaluate("""()=>{ const f=window.__V7.field(); const s=f[1]; const backs=s.entries.filter(e=>e.kind==='back'); const t=__t; 
      return JSON.stringify({play:window.__V7.contest().play, vo:t.SP.RULES.verifiedOnly, nback:backs.length, firstBack:backs[0]&&backs[0].t, ver:backs[0]&&JSON.stringify(backs[0].fills||null).slice(0,120), ut:window.__V7.ui().t, t0s:[1,2,3].map(i=>f[i].entries.filter(e=>e.kind==='back').length)}) }"""))
    b.close()
