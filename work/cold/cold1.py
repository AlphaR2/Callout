# A first-time open: brand new browser profile, the downloaded file, no helpers called.
import sys, time
from playwright.sync_api import sync_playwright
W,H = int(sys.argv[1]), int(sys.argv[2])
F='file://'+__import__('os').path.abspath('perch-producer-v7.html')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':W,'height':H})
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: m.type=='error' and errs.append('console: '+m.text[:200]))
    pg.add_init_script("""(()=>{ window.__trace=[]; const t0=performance.now();
      const log=(k,v)=>window.__trace.push([Math.round(performance.now()-t0),k,String(v).slice(0,160)]);
      const mo=new MutationObserver(()=>{ const c=document.body&&document.body.className; if(c!==window.__lastc){ window.__lastc=c; log('body.class',c);} });
      document.addEventListener('DOMContentLoaded',()=>mo.observe(document.body,{attributes:true,attributeFilter:['class']}));
      window.addEventListener('hashchange',()=>log('hash',location.hash));
    })()""")
    pg.goto(F)
    for t in [300,1000,2000,4000,8000]:
        pg.wait_for_timeout(t - (0 if t==300 else [300,1000,2000,4000,8000][[300,1000,2000,4000,8000].index(t)-1]))
        st=pg.evaluate("""()=>({ home: !!document.querySelector('#v7Home') && getComputedStyle(document.querySelector('#v7Home')).display!=='none',
            fresh: typeof HOME7!=='undefined' && HOME7.fresh ? HOME7.fresh() : null,
            created: typeof NEWC!=='undefined' && NEWC.created ? NEWC.created() : null,
            name: window.__V7 ? window.__V7.contest().name : null, play: window.__V7 ? window.__V7.contest().play : null,
            hash: location.hash, ls: Object.keys(localStorage) })""")
        print(t, st); pg.screenshot(path=f'c1_{W}_{t}.png')
    print('trace', pg.evaluate('window.__trace'))
    print('errors', errs[:8])
