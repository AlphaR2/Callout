from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1600,'height':1000}, accept_downloads=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("""()=>{ const g=window.__V3.GL(); const d=new Date(Date.now()+2*864e5); Object.assign(g.state,{start:'scheduled',date:d.toDateString(),doors:'19:30',bell:'20:00'}); }"""); pg.wait_for_timeout(1500)
    link=pg.evaluate("()=>WATCH7.link()"); print('link', link[-200:])
    pg.screenshot(path='watch_card.png', clip={'x':1150,'y':0,'width':450,'height':520})
    pg.click('#v7WatchCard [data-w7="kit"]'); pg.wait_for_timeout(500); pg.screenshot(path='watch_kit.png')
    with pg.expect_download() as d: pg.click('#v7Share [data-w7="ics"]')
    path=d.value.path(); ics=open(path).read(); print(ics[:600])
    pg2=ctx.new_page(); pg2.on('pageerror',lambda e: errs.append(str(e))); pg2.goto(link); pg2.wait_for_timeout(3500)
    print('watch role', pg2.evaluate("()=>document.body.classList.contains('v7-watch')"), pg2.evaluate("()=>document.getElementById('v7Watch').innerText.slice(0,300)"))
    pg2.screenshot(path='watch_page.png')
    pg3=ctx.new_page(); pg3.set_viewport_size({'width':390,'height':844}); pg3.goto(link); pg3.wait_for_timeout(3500); pg3.screenshot(path='watch_phone.png', full_page=True)
    print('hscroll', pg3.evaluate("()=>document.documentElement.scrollWidth > innerWidth"))
    print(errs[:3]); b.close()
