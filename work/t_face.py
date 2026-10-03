from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'old7.html'); pg.wait_for_timeout(3000)
    print('start', pg.evaluate("()=>[location.hash, !!document.getElementById('pd'), !!document.getElementById('ed')]"))
    pg.click('#v6Face [data-f="play"]'); pg.wait_for_timeout(4000)
    print('after Player', pg.evaluate("()=>[location.hash, !!document.getElementById('pd'), !!document.getElementById('ed')]"))
    pg.click('#v6Face [data-f="producer"]'); pg.wait_for_timeout(4000)
    print('after Producer', pg.evaluate("()=>[location.hash, !!document.getElementById('pd'), !!document.getElementById('ed')]"))
    pg.goto('file://'+S+'v7.html#contest=c-lagos-late&role=viewer'); pg.wait_for_timeout(3000)
    print('viewer rights', pg.evaluate("()=>JSON.stringify(window.__t ? null : null)"))
    print(errs[:3]); b.close()
