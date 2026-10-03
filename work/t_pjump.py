from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(8000)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); PAPERV7._S.H.addBots(3); PAPERV7._S.H.start(300000); }"); pg.wait_for_timeout(1500)
    r=pg.evaluate("""()=>new Promise(res=>{ const out=[]; const t0=performance.now(); (function f(){ const a=document.querySelector('#ppStage .ppv7-board').getBoundingClientRect(), c=document.getElementById('v7Cam').getBoundingClientRect(), v=document.querySelector('#v7Cam video');
       out.push([Math.round(a.left),Math.round(a.width),Math.round(c.left),Math.round(c.width), v.paused?'paused':'playing', document.getElementById('v7Cam').dataset.live]); if(performance.now()-t0<8000) requestAnimationFrame(f); else { let ch=0; for(let i=1;i<out.length;i++) if(out[i].join()!==out[i-1].join()) ch++; res({frames:out.length, changes:ch, states:[...new Set(out.map(o=>o.join()))]}); } })(); })""")
    print('paper 8 s:', r)
    import base64; u=pg.evaluate("()=>window.__out()"); open('pp_out.png','wb').write(base64.b64decode(u.split(',')[1])); pg.screenshot(path='pp_scr.png')
    b.close()
