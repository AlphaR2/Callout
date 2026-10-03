from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.wait_for_timeout(1000)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate(FAKE); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(20000)
    pg.click('#v7Dock [data-hp="ticket"]'); pg.wait_for_timeout(700)
    print(pg.evaluate("()=>document.getElementById('tradeBody').innerText.replace(/\\s+/g,' ').slice(0,200)"))
    btns=pg.evaluate("()=>[...document.querySelectorAll('#tradeBody button')].map(b=>b.textContent.trim()).slice(0,8)"); print(btns)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('#tradeBody button')].find(x=>/long|buy/i.test(x.textContent)); b&&b.click(); }"); pg.wait_for_timeout(700)
    print('pay', pg.evaluate("()=>document.getElementById('shPay').classList.contains('on')"))
    hb=pg.query_selector('#pHold').bounding_box(); pg.mouse.move(hb['x']+hb['width']/2, hb['y']+hb['height']/2); pg.mouse.down(); pg.wait_for_timeout(1500); pg.mouse.up(); pg.wait_for_timeout(1500)
    print('entries', pg.evaluate("()=>JSON.stringify(window.__V7.hp.me().entries.map(e=>({k:e.kind,amt:e.amt,ver:e.fills&&e.fills.every(f=>f.verified)})))"))
    print('dock', pg.evaluate("()=>document.querySelector('#v7Dock .hp-kv').innerText.replace(/\\s+/g,' ')"))
    # rival on program, live screen veil: give a rival a fake screen and put them on program
    pg.evaluate("""()=>{ const c=document.createElement('canvas'); c.width=800;c.height=450; const g=c.getContext('2d'); setInterval(()=>{g.fillStyle='#'+Math.floor(Math.random()*999);g.fillRect(0,0,800,450)},100); const s=c.captureStream(15); const ft=window.__ft(); const r=window.__V7.field().find(x=>!x.human); ft.FEEDS.consent[r.id+'.screen']={granted:true,at:Date.now()}; r._screenTrack=s; ft.FeedTransport.publish(r.id,'screen',s); window.__riv=r.id; }""")
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); }")
    av=pg.evaluate("()=>window.__V7.field().find(x=>!x.human).av")
    pg.evaluate("lab=>{ const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith(lab)); a&&a.click(); document.getElementById('pdTake').click(); }", av); pg.wait_for_timeout(1500)
    print('program src', pg.evaluate("()=>document.getElementById('program').dataset.src"), 'veil', pg.evaluate("()=>{const v=document.getElementById('v7Veil'); return !!v && !v.hidden}"))
    pg.screenshot(path='hp_veil.png')
    print('integrity', pg.evaluate("()=>HOSTPLAY.integrityHTML().length>0"))
    print(errs[:3]); b.close()
