from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(10000)
    H="PAPERV7._S.H"
    print('catalog', pg.evaluate(f"()=>{H}.cat && [{H}.cat.src, {H}.cat.list.length, {H}.cat.list.map(r=>r.sym+':'+r.maxLeverage).join(' ')]"))
    print('desk list', pg.evaluate("()=>document.querySelector('#ppDesk [data-c=ml]').innerText.slice(0,200)"))
    pg.evaluate("()=>document.querySelector('#ppDesk [data-addm=SUI]').click()"); pg.wait_for_timeout(3000)
    print('symbols', pg.evaluate(f"()=>{H}.symbols.join()"), 'SUI mid', pg.evaluate(f"()=>{{ const m={H}.E.markets.SUI; return m && m.book.bids.length ? [m.book.bids[0][0], m.maxLeverage, {H}.E.levCap('SUI')] : null }}"))
    pg.evaluate(f"()=>{{ {H}.join('t1','Tester'); {H}.start(60000); }}"); pg.wait_for_timeout(500)
    for lev in [5, 20]:
        pg.evaluate(f"()=>{H}.setLeverage({lev})")
        print('lev', lev, 'cap SUI', pg.evaluate(f"()=>{H}.E.levCap('SUI')"), 'cap SOL', pg.evaluate(f"()=>{H}.E.levCap('SOL')"), pg.evaluate(f"()=>{H}.order({{seat:'t1', sym:'SUI', side:'buy', usd: 150000}}).then(r=>r.ok?'ok':r.why)"))
    # a seat tab: the terminal's picker
    sp=ctx.new_page(); sp.goto('file://'+S+'v7.html#play'); sp.wait_for_timeout(6000)
    print('term', sp.evaluate("()=>!!document.getElementById('ppTerm')"))
    sp.evaluate("()=>{ const b=document.querySelector('#ppTerm [data-pick=open]'); b&&b.click() }"); sp.wait_for_timeout(500)
    sp.fill('#ppTerm .pp-pick-in','wi'); sp.wait_for_timeout(300)
    print('picker', sp.evaluate("()=>document.querySelector('#ppTerm .pp-pick-l').innerText.replace(/\\s+/g,' ').slice(0,200)"), '|', sp.evaluate("()=>document.querySelector('#ppTerm .pp-pick-src').innerText.slice(0,80)"))
    sp.screenshot(path=S+'sg/mk_picker.png')
    sp.evaluate("()=>{ const b=document.querySelector('#ppTerm [data-add=WIF]'); b&&b.click() }"); sp.wait_for_timeout(3500)
    print('host symbols after seat add', pg.evaluate(f"()=>{H}.symbols.join()"), '| seat chart', sp.evaluate("()=>document.querySelector('#ppTerm [data-k=cmeta]').innerText"))
    print('errors', errs[:4]); b.close()
