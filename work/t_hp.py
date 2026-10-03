import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for fmt in ['reveal','floor','paper']:
        ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
        pg.evaluate("f=>window.__V7.setPlay(f)", fmt); pg.wait_for_timeout(1500)
        pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)")
        pg.wait_for_timeout(17000); pg.evaluate("()=>{window.__V7.ui().speed=6}"); pg.wait_for_timeout(8000)
        st=pg.evaluate("""()=>{const d=document.getElementById('v7Dock'); const H=window.__V7.hp; const riv=window.__V7.field().find(s=>!s.human);
          return {dock:!!d&&!d.hidden, mode:HOSTPLAY.mode(), text:d?d.innerText.replace(/\\s+/g,' ').slice(0,220):'', cards:d?d.querySelectorAll('.card').length:0, auto:(()=>{try{return AUTO.mode}catch(e){return 'n/a'}})(),
            lag:Math.round((H.t()-HOSTPLAY.tFor(riv,H.t()))/1000), trade:window.__V7.rightsNow().trade}}""")
        print(fmt, json.dumps(st))
        if fmt=='reveal':
            r=pg.evaluate("""()=>{const y=document.querySelector('#v7Dock .card .ctab.yes'); if(!y) return 'no back button'; const n0=window.__V7.hp.me().entries.length; y.click(); return new Promise(res=>setTimeout(()=>{ const sh=document.getElementById('shPay'); res({sheet:sh.classList.contains('on'), vis:getComputedStyle(sh).opacity, n0}); },600)); }""")
            print('  back ->', r); pg.screenshot(path='hp_reveal.png')
            r2=pg.evaluate("""()=>new Promise(res=>{ const h=document.getElementById('pHold'); const n0=window.__V7.hp.me().entries.length; h.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); setTimeout(()=>{ h.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); setTimeout(()=>res({n0, n1:window.__V7.hp.me().entries.length, kinds:window.__V7.hp.me().entries.map(e=>e.kind).slice(-3)}),2500) },1600) })""")
            print('  hold ->', r2)
        if fmt=='floor':
            pg.click('#v7Dock [data-hp="ticket"]'); pg.wait_for_timeout(800)
            print('  ticket open', pg.evaluate("()=>document.getElementById('shTrade').classList.contains('on')")); pg.screenshot(path='hp_floor.png')
        if fmt=='paper':
            pg.click('#v7Dock [data-hp="paper"]'); pg.wait_for_timeout(2500); print('  term', pg.evaluate("()=>!!document.getElementById('ppTerm')")); pg.screenshot(path='hp_paper.png')
        pg.evaluate("()=>HOSTPLAY.setMode('produce')"); print('  lock after bell ->', pg.evaluate("()=>HOSTPLAY.mode()"))
        print('  errs', errs[:3]); ctx.close()
    b.close()
