from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(8500)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>{ PAPERV7._S.H.addBots(3); PAPERV7._S.H.start(300000); }"); pg.wait_for_timeout(1000)
    r=pg.evaluate("""()=>new Promise(res=>{ const st={stageSwaps:0, boardSwaps:0, chartCanvases:new Set(), stageHidden:0, frames:0, progOver:0, mo:0}; let lastStage=document.getElementById('ppStage');
      const mo=new MutationObserver(m=>{ m.forEach(x=>{ x.removedNodes.forEach(n=>{ if(n.id==='ppStage'||(n.querySelector&&n.querySelector('#ppStage'))) st.mo++; }); }); }); mo.observe(document.body,{childList:true,subtree:true});
      const t0=performance.now(); (function f(){ st.frames++; const s=document.getElementById('ppStage'); if(s!==lastStage){ st.stageSwaps++; lastStage=s; }
        if(s){ const c=s.querySelector('.pp-cv canvas'); if(c) st.chartCanvases.add(c); const cs=getComputedStyle(s); if(cs.display==='none'||cs.visibility==='hidden'||s.getBoundingClientRect().width<10) st.stageHidden++;
          /* is anything from V6 drawn on top of the board? */ const r=s.getBoundingClientRect(); const top=document.elementFromPoint(r.left+r.width*0.3, r.top+r.height*0.5); if(top && !s.contains(top)) st.progOver++; }
        if(performance.now()-t0<8000) requestAnimationFrame(f); else { mo.disconnect(); res({frames:st.frames, stageSwaps:st.stageSwaps, removedByV6:st.mo, chartCanvases:st.chartCanvases.size, stageHidden:st.stageHidden, somethingOnTop:st.progOver}); } })(); })""")
    print(r)
    print(pg.evaluate("()=>{ const s=document.getElementById('ppStage'); const r=s.getBoundingClientRect(); const top=document.elementFromPoint(r.left+r.width*0.3, r.top+r.height*0.5); return top.id+'|'+top.className+'|'+top.tagName }"))
    pg.screenshot(path='pf.png'); print(errs[:3]); b.close()
