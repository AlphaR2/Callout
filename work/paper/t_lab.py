import os, time, json
from playwright.sync_api import sync_playwright
F='file://'+os.path.abspath('earnduel-paper-lab.html')
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1360,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('host: '+str(e))); pg.on('console',lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    pg.goto(F); pg.wait_for_timeout(9000)
    st=pg.evaluate("(()=>{const s=PAPERLAB.snapshot(); return {src:s.feed.source,fell:s.feed.fellBack,why:s.feed.fallbackWhy,sol:s.markets.SOL.mid,bids:s.markets.SOL.bids.length,check:s.markets.SOL.state}})()"); print('after auto:',st)
    pg.click('#labCtl [data-c=bots]'); pg.click('#labCtl [data-dur="2"]'); pg.click('#labCtl [data-c=start]'); pg.wait_for_timeout(1500)
    pg.click('.pp-long'); pg.wait_for_timeout(1500)
    print('toast:', pg.inner_text('[data-k="toast"]'))
    print('acct:', pg.evaluate("(()=>{const a=PAPERLAB.snapshot().accounts.you; return {eq:a.equity, pos:a.positions.length, fills:a.fills, stop:a.positions[0]&&a.positions[0].stop}})()"))
    # a seat tab
    sp=ctx.new_page(); sp.on('pageerror',lambda e:errs.append('seat: '+str(e))); sp.set_viewport_size({'width':390,'height':844}); sp.goto(F+'#seat'); sp.wait_for_timeout(1500)
    sp.fill('#labHandle','Maya'); sp.click('#labJoinGo'); sp.wait_for_timeout(1200)
    sp.click('[data-k="sizes"] [data-usd="2500"]'); sp.click('.pp-short'); sp.wait_for_timeout(1800)
    print('seat toast:', sp.inner_text('[data-k="toast"]'))
    print('standings:', pg.evaluate("PAPERLAB.snapshot().standings.map(r=>[r.name,Math.round(r.equity),r.fills])"))
    pg.wait_for_timeout(6000)
    pg.screenshot(path='lab_d.png'); sp.screenshot(path='lab_seat_m.png')
    sp.screenshot(path='lab_seat_full.png', full_page=True)
    print('seat sw', sp.evaluate('document.documentElement.scrollWidth'), 'host sw', pg.evaluate('document.documentElement.scrollWidth'))
    print('errors:', errs[:8])
