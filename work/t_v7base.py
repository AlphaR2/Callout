import sys, json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch()
    for F in sys.argv[1:]:
        for hash_,(w,h) in [('#producer',(1920,1080)),('#play',(390,844))]:
            pg=b.new_page(viewport={'width':w,'height':h}); errs=[]
            pg.on('pageerror',lambda e: errs.append(str(e)))
            pg.goto('file://'+S+F+hash_); pg.wait_for_timeout(4000)
            r=pg.evaluate('()=> typeof window.__evals==="function" ? window.__evals() : []')
            bad=[x['name']+' :: '+str(x.get('detail',''))[:120] for x in r if not x['ok']]
            print(F,hash_,'evals',len(r)-len(bad),'/',len(r),'errs',len(errs))
            for x in bad[:12]: print('   FAIL',x)
            for e in errs[:3]: print('   ERR',e[:200])
            pg.close()
    b.close()
