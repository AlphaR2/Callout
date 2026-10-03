from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("""()=>{ window.__V7.goLive=()=>{window.__V7.setLive(true);return true}; const g=window.__V3.GL(); const d=new Date(Date.now()-60000), bl=new Date(Date.now()+60000), hm=x=>String(x.getHours()).padStart(2,'0')+':'+String(x.getMinutes()).padStart(2,'0'); Object.assign(g.state,{start:'scheduled',date:d.toDateString(),doors:hm(d),bell:hm(bl)}); }""")
    pg.wait_for_timeout(1500)
    print('doors auto:', pg.evaluate("()=>JSON.stringify({doors:DOORS7.isOpen(), bar:document.getElementById('v7Doors').innerText.replace(/\\s+/g,' ').slice(0,160)})"))
    pg.wait_for_timeout(62000)
    print('bell time:', pg.evaluate("()=>JSON.stringify({doors:DOORS7.isOpen(), started:window.__V7.contest().startedAt, bar:document.getElementById('v7Doors').innerText.replace(/\\s+/g,' ').slice(0,160)})"))
    print(errs[:3]); b.close()
