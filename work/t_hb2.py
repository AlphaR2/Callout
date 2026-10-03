import json,sys
from playwright.sync_api import sync_playwright
f='file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-trading-duels-handbook.html'
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,n,cs in [(1280,900,'d','dark'),(390,844,'m','light')]:
        pg=b.new_page(viewport={'width':w,'height':h},color_scheme=cs); e=[]; pg.on('pageerror',lambda x:e.append(str(x)[:200]))
        pg.goto(f); pg.wait_for_timeout(1200)
        res={}
        for t in ['overview','guardrails','system','thumbs','glossary','how','inventory','build','pitch','decisions']:
            pg.click('#t-'+t); pg.wait_for_timeout(250)
            res[t]=pg.evaluate("t=>{const s=document.getElementById(t); return {vis:!s.hidden, h:Math.round(s.getBoundingClientRect().height), hs:document.documentElement.scrollWidth>innerWidth}}", t)
        counts=pg.evaluate("()=>({g:document.getElementById('g-count').textContent, flows:document.querySelectorAll('#flows .panel').length, schemas:document.querySelectorAll('#schemas pre').length, sm:document.querySelectorAll('#sm-body tr').length, api:document.querySelectorAll('#a-body tr').length, ev:document.querySelectorAll('#e-body tr').length, w:document.querySelectorAll('#w-body tr').length, dl:document.querySelectorAll('#d-body tr').length, fr:[...document.querySelectorAll('#fr-body tr:last-child td')].map(x=>x.textContent).slice(2,6), slides:document.querySelectorAll('.deck .sl').length})")
        print(n,'errs',e); print(' ',json.dumps(res)); print(' ',json.dumps(counts))
        if n=='d':
            pg.click('#t-pitch'); pg.wait_for_timeout(300); pg.locator('#deck').screenshot(path='hb2_deck.png')
            pg.click('#t-overview'); pg.wait_for_timeout(300); pg.screenshot(path='hb2_over.png')
            pg.click('#t-guardrails'); pg.wait_for_timeout(300); pg.screenshot(path='hb2_guard.png',full_page=True)
        else:
            pg.click('#t-pitch'); pg.wait_for_timeout(300); pg.locator('#deck .sf').nth(9).screenshot(path='hb2_slide_m.png')
    b.close()
