from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(8000)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); PAPERV7._S.H.addBots(3); PAPERV7._S.H.start(300000); }"); pg.wait_for_timeout(1500)
    r=pg.evaluate("""()=>new Promise(res=>{ const s=document.getElementById('ppStage'), R=s.getBoundingClientRect(); const seen={}; const t0=performance.now();
      (function f(){ for(let i=1;i<10;i++) for(let j=1;j<6;j++){ const x=R.left+R.width*i/10, y=R.top+R.height*j/6; const e=document.elementFromPoint(x,y); if(e && !s.contains(e)){ const k=(e.id||'')+'.'+String(e.className).slice(0,30)+' '+(e.textContent||'').trim().slice(0,30); seen[k]=(seen[k]||0)+1; } }
        if(performance.now()-t0<10000) requestAnimationFrame(f); else res(seen); })(); })""")
    print(r)
    print(pg.evaluate("()=>[...document.querySelectorAll('#hotzone *')].filter(e=>{ const z=parseInt(getComputedStyle(e).zIndex)||0; const r=e.getBoundingClientRect(); return z>40 && r.width>0 && getComputedStyle(e).visibility!=='hidden' && getComputedStyle(e).display!=='none'; }).map(e=>(e.id||e.className)+' z'+getComputedStyle(e).zIndex).slice(0,20)"))
    b.close()
