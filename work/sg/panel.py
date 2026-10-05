from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    print('rail tabs:', pg.evaluate("()=>[...document.querySelectorAll('#pdTabs [data-k], #pdTabs button, .r7-tabs button')].map(b=>(b.dataset.k||'')+':'+b.textContent.trim()).slice(0,20)"))
    print('tab attrs:', pg.evaluate("()=>{ const b=[...document.querySelectorAll('#pdTabs button')].find(x=>x.textContent.trim()==='Stage'); return b? b.outerHTML.slice(0,200):null }"))
    pg.evaluate("()=>RAIL7.open('director')"); pg.wait_for_timeout(700); pg.evaluate("()=>{ const b=[...document.querySelectorAll('#pdTabs button')].find(x=>x.textContent.trim()==='Stage'); b&&b.click(); }"); pg.wait_for_timeout(1200)
    print('motion tab:', pg.evaluate("()=>{ const b=[...document.querySelectorAll('#pdTabs button')].find(x=>x.textContent.trim()==='Motion'); return b? b.outerHTML.slice(0,160):null }"))
    print('panel present:', pg.evaluate("()=>!!document.getElementById('sgPanel')"))
    if not pg.evaluate("()=>!!document.getElementById('sgPanel')"):
        b2=pg.query_selector("[data-k='stage']"); print('tab el', b2 is not None)
        if b2: b2.click(); pg.wait_for_timeout(800)
    pg.screenshot(path=S+'sg/panel_full.png')
    el=pg.query_selector('#r7s-director') or pg.query_selector('#sgPanel')
    if el: el.screenshot(path=S+'sg/panel.png')
    # click a pin and kill
    pg.evaluate("()=>{ const b=document.querySelector('#sgPanel [data-sg=pin][data-v=spot]'); b&&b.click(); }"); pg.wait_for_timeout(1500)
    print('after pin:', pg.evaluate("()=>STAGEGRID._S.lay+' / '+STAGEGRID._S.pin"))
    pg.evaluate("()=>{ const b=document.querySelector('#sgPanel [data-sg=on]'); b&&b.click(); }"); pg.wait_for_timeout(800)
    print('classic:', pg.evaluate("()=>[STAGEGRID.cfg.on, document.body.classList.contains('sg-on')]"))
    pg.screenshot(path=S+'sg/classic.png')
    pg.evaluate("()=>{ const b=document.querySelector('#sgPanel [data-sg=on]'); b&&b.click(); }")
    print('errors', errs[:4]); b.close()
