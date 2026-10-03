from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.get_by_text('Go live', exact=True).first.click(); pg.wait_for_timeout(800)
    for i in range(3):
        pg.click('[data-drum="turn"] [data-i="%d"]' % min(i+1,3)); pg.wait_for_timeout(400)
    print('play:', pg.evaluate("()=>window.__V7.contest().play"), '| sel:', pg.inner_text('[data-drum="turn"] [aria-selected="true"]'))
    print('text:', pg.inner_text('.gl-turn')[:200])
    pg.wait_for_timeout(8500)
    pg.screenshot(path='v7_gl_paper.png')
    # pre-flight step
    pg.get_by_text('Pre-flight', exact=True).first.click(); pg.wait_for_timeout(1500)
    rows=pg.evaluate("()=>[...document.querySelectorAll('.gl-pf li, .gl-pf .row, [class*=pf] li')].map(e=>e.textContent.trim().slice(0,160)).slice(0,10)"); print(rows)
    pg.screenshot(path='v7_gl_pf.png'); print(errs[:3])
    b.close()
