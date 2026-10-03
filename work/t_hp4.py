from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)+' '+(e.stack or '')[:600]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)")
    for i in range(40):
        pg.wait_for_timeout(1000)
        if pg.evaluate("()=>document.querySelectorAll('#v7Dock .hp-call').length")>0: break
    cid=pg.evaluate("()=>{ const b=document.querySelector('#v7Dock [data-hp^=rv]'); const id=b.dataset.hp.slice(3); b.click(); return id }"); print('call', cid); pg.wait_for_timeout(700)
    print(pg.evaluate("id=>{ const b=document.querySelector('#v7Dock [data-hp=\"bk:'+id+'\"]'); return b? b.closest('.hp-call').innerText.replace(/\\s+/g,' ') : 'not open' }", cid))
    pg.screenshot(path='hp_call.png')
    pg.evaluate("id=>document.querySelector('#v7Dock [data-hp=\"bk:'+id+'\"]').click()", cid); pg.wait_for_timeout(800)
    print('pay sheet', pg.evaluate("()=>{const s=document.getElementById('shPay'); return s.classList.contains('on')+' op '+getComputedStyle(s).opacity+' z '+getComputedStyle(s).zIndex}"))
    pg.screenshot(path='hp_pay.png')
    hb=pg.query_selector('#pHold').bounding_box(); n0=pg.evaluate("()=>window.__V7.hp.me().entries.length")
    pg.mouse.move(hb['x']+hb['width']/2, hb['y']+hb['height']/2); pg.mouse.down(); pg.wait_for_timeout(2200); pg.mouse.up(); pg.wait_for_timeout(1000); print("toast", pg.evaluate("()=>(document.getElementById('toast')||{}).textContent")); pg.wait_for_timeout(55000)
    print("sheet after", pg.evaluate("()=>document.getElementById('shPay').classList.contains('on')"), "entries", n0, '->', pg.evaluate("()=>window.__V7.hp.me().entries.length"), pg.evaluate("()=>JSON.stringify(window.__V7.hp.me().entries.map(e=>({k:e.kind,amt:e.amt,call:e.call&&e.call.id})))"))
    print(errs[:3]); b.close()
