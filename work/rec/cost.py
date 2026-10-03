from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
INIT=open(S+'flick/harness.py').read().split('INIT=r"""')[1].split('"""')[0]
with sync_playwright() as p:
    for args in [[], ['--enable-gpu-rasterization','--ignore-gpu-blocklist']]:
        b=p.chromium.launch(args=args); ctx=b.new_context(viewport={'width':1920,'height':1080}); ctx.add_init_script(INIT); pg=ctx.new_page()
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.wait_for_timeout(1000)
        pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500); pg.evaluate("()=>{try{DOORS7.ring(true)}catch(e){}}"); pg.wait_for_timeout(3000)
        print(args, pg.evaluate("""()=>{ const C=window.__V7.comp(); const t=[]; for(let i=0;i<20;i++){ const a=performance.now(); compDraw(); t.push(performance.now()-a);} t.sort((a,b)=>a-b); 
          let raf=0; return new Promise(r=>{ const a=performance.now(); let n=0; const f=()=>{ n++; if(performance.now()-a<2000) requestAnimationFrame(f); else r({compDraw_ms_median:t[10].toFixed(1), p90:t[18].toFixed(1), rafFps:(n/2).toFixed(1)}) }; requestAnimationFrame(f); }) }""") if False else pg.evaluate("""()=>new Promise(r=>{ const a=performance.now(); let n=0; const f=()=>{ n++; if(performance.now()-a<2000) requestAnimationFrame(f); else r({rafFps:(n/2).toFixed(1)}) }; requestAnimationFrame(f); })"""))
        b.close()
