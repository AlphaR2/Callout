import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone'])
    host=ctx.new_page(); errs=[]; host.on('pageerror',lambda e: errs.append('H '+str(e)[:160]))
    host.goto('file://'+S+'v7.html#producer'); host.wait_for_timeout(3000)
    host.evaluate("()=>{ window.__V7.setPlay('reveal'); localStorage.setItem('ed.newc.v1', JSON.stringify({id:window.__V7.ensureId(),at:Date.now(),ended:false})); }"); host.wait_for_timeout(1500)
    print('test card:', host.evaluate("()=>{const c=document.getElementById('v7TestSeat'); return c? c.innerText.replace(/\\s+/g,' ').slice(0,140):'none'}"))
    with ctx.expect_page() as pi: host.click('#v7TestSeat [data-ts="open"]')
    seat=pi.value; seat.on('pageerror',lambda e: errs.append('S '+str(e)[:160])); seat.set_viewport_size({'width':1280,'height':860}); seat.wait_for_timeout(4500)
    q="()=>({hash:location.hash, face:!!document.getElementById('ed')?'player':'console', banner:(document.getElementById('v7TestBanner')||{}).innerText, trade:window.__V7.rightsNow().trade, setup:window.__V7.host()})"
    print('seat tab:', json.dumps(seat.evaluate(q)))
    host.wait_for_timeout(1500); print('host sees:', host.evaluate("()=>document.getElementById('v7TestSeat').innerText.replace(/\\s+/g,' ').slice(-60)"))
    host.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); host.wait_for_timeout(2500)
    print('seat at doors:', seat.evaluate("()=>document.getElementById('v7TestBanner').innerText.replace(/\\s+/g,' ')"))
    print('host doors (Ada):', host.evaluate("()=>{const s=[...document.querySelectorAll('#v7Doors .v7d-seat')].find(x=>/Ada/.test(x.innerText)); return s? s.innerText.replace(/\\s+/g,' '):'?'}"))
    seat.evaluate("()=>window.__V7.camOn()"); seat.wait_for_timeout(2500)
    print('host doors after seat camera:', host.evaluate("()=>{const s=[...document.querySelectorAll('#v7Doors .v7d-seat')].find(x=>/Ada/.test(x.innerText)); return s? s.innerText.replace(/\\s+/g,' '):'?'}"))
    host.evaluate("()=>DOORS7.ring(true)"); host.wait_for_timeout(2500)
    print('seat at bell:', seat.evaluate("()=>document.getElementById('v7TestBanner').innerText.replace(/\\s+/g,' ')"))
    host.wait_for_timeout(16000)
    print('seat live:', seat.evaluate("()=>document.getElementById('v7TestBanner').innerText.replace(/\\s+/g,' ')"), '| seat clock started:', seat.evaluate("()=>window.__V7.contest().startedAt!==null"))
    seat.screenshot(path='seat_live.png')
    # the seat backs a call from its own desk (player face): use the bridge like the dock does
    for i in range(30):
        seat.wait_for_timeout(1000)
        n=seat.evaluate("()=>{try{return window.__V7.hp.calls().length}catch(e){return -1}}")
        if n>0: break
    cid=seat.evaluate("()=>{const c=window.__V7.hp.calls()[0]; window.__V7.hp.back(c.id); return c.id}"); seat.wait_for_timeout(600)
    hb=seat.query_selector('#pHold').bounding_box(); seat.mouse.move(hb['x']+hb['width']/2, hb['y']+hb['height']/2); seat.mouse.down(); seat.wait_for_timeout(1500); seat.mouse.up()
    seat.wait_for_timeout(62000)
    print('seat entries:', seat.evaluate("()=>window.__V7.myEntries().filter(e=>e.kind==='back').length"), '| host sees Ada entries:', host.evaluate("()=>{const s=window.__V7.field().find(x=>x.id==='s1'); return s? s.entries.filter(e=>e.kind==='back').map(e=>e.call&&e.call.id).join(','):'?'}"), 'relay?', host.evaluate("()=>!!(window.__V7.field().find(x=>x.id==='s1')||{})._relay"), '| backed', cid)
    print(errs[:4]); b.close()
