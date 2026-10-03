from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
def blocking(pg): return pg.evaluate("()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && /^BLOCKING$/.test(e.textContent.trim()) && e.offsetParent).length")
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.get_by_text('Go live', exact=True).first.click(); pg.wait_for_timeout(800)
    for i in range(3): pg.click('[data-drum="turn"] [data-i="%d"]' % min(i+1,3)); pg.wait_for_timeout(300)
    pg.wait_for_timeout(8500)
    pg.get_by_text('Pre-flight', exact=True).first.click(); pg.wait_for_timeout(800)
    for label in ['SEND 3 PASSES TO FILL','NUDGE 2 PLAYERS']:
        try: pg.get_by_text(label).first.click(); pg.wait_for_timeout(1500)
        except Exception as e: print('no', label)
    print('blocking after passes/nudge:', blocking(pg))
    try: pg.get_by_text('DO YOUR SEAT CHECK').first.click(); pg.wait_for_timeout(1500)
    except Exception as e: print('no seat check')
    pg.screenshot(path='v7_sc.png')
    print([t for t in pg.evaluate("()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim().slice(0,40))") if t][:30])
    b.close()
