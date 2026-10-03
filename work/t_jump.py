import sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 'v7.html'
exec(open(S+'t_split2.py').read().split("with sync_playwright()")[0].split("F=sys.argv")[0])
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+F+'#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=> window.__V7 ? window.__V7.setPlay('floor') : (window.__t.CONTEST.play='floor')")
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(2000)
    pg.evaluate(FAKE); pg.wait_for_timeout(600)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('YU')); a.click(); document.getElementById('pdTake').click(); }"); pg.wait_for_timeout(2500)
    # sample every animation frame for 4 s: rects of the screen video and the camera tile, and element identity
    r=pg.evaluate("""()=>new Promise(res=>{ const out=[]; let n=0, lastV=null, swaps=0; const t0=performance.now(); (function f(){ const v=document.getElementById('progVid'), q=document.getElementById('v2pip'); if(v!==lastV){ swaps++; lastV=v; }
        const a=v?v.getBoundingClientRect():{x:0,y:0,width:0,height:0}, b=q?q.getBoundingClientRect():{x:0,y:0,width:0,height:0}; out.push([Math.round(a.x),Math.round(a.width),Math.round(b.x),Math.round(b.width), q&&getComputedStyle(q).display]); if(performance.now()-t0<4000) requestAnimationFrame(f); else { const keys={}; out.forEach(o=>{ const k=o.join(','); keys[k]=(keys[k]||0)+1; }); let ch=0; for(let i=1;i<out.length;i++) if(out[i].join()!==out[i-1].join()) ch++; res({frames:out.length, distinct:keys, changes:ch, videoSwaps:swaps-1}); } })(); })""")
    print(F, r); b.close()
