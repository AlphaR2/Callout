import sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 'v7.html'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
CUT="lab=>{ const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith(lab)); a&&a.click(); document.getElementById('pdTake').click(); }"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+F+'#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=> window.__V7 ? window.__V7.setPlay('floor') : (window.__t.CONTEST.play='floor')")
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(2000)
    pg.evaluate(FAKE); pg.wait_for_timeout(500)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); }")
    pg.evaluate(CUT,'YU'); pg.wait_for_timeout(1500)
    # sample every frame for 6 s while cutting Stage -> You -> Stage -> You, and record any frame where the camera tile overlaps the screen
    r=pg.evaluate("""cut=>new Promise(res=>{ const cutf=eval(cut); const out=[]; const t0=performance.now(); let k=0; const plan=[[800,'Stage'],[1600,'YU'],[2600,'Stage'],[3400,'YU']];
      (function f(){ const t=performance.now()-t0; while(k<plan.length && t>plan[k][0]){ cutf(plan[k][1]); k++; }
        const p=document.getElementById('program'), v=p&&[...p.children].find(e=>/^(VIDEO|svg)$/i.test(e.tagName)), q=document.getElementById('v2pip'); const qs=q&&getComputedStyle(q); const pipShown=q&&qs.display!=='none'&&!q.hidden&&q.getBoundingClientRect().width>0;
        const a=v?v.getBoundingClientRect():null, c=pipShown?q.getBoundingClientRect():null; const overlap=!!(a&&c&&c.left<a.right-1&&c.right>a.left+1&&c.top<a.bottom-1&&c.bottom>a.top+1);
        out.push({t:Math.round(t), src:p&&p.dataset.src, on:p&&p.classList.contains('on'), vw:a?Math.round(a.width):0, cx:c?Math.round(c.left):null, cw:c?Math.round(c.width):0, overlap});
        if(t<6000) requestAnimationFrame(f); else { let changes=0; for(let i=1;i<out.length;i++){ const A=out[i-1],B=out[i]; if(A.vw!==B.vw||A.cx!==B.cx) changes++; } res({frames:out.length, overlapFrames:out.filter(o=>o.overlap).length, changes, states:[...new Set(out.map(o=>o.src+'|'+o.on+'|'+o.vw+'|'+o.cx+'|'+o.cw))]}); } })(); })""", CUT)
    print(F, r); print('errs', errs[:3]); b.close()
