import time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.clock.install()
    pg.goto('file://'+S+'v7.html#producer'); pg.clock.run_for(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Timelapse', roundMin: 20, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.clock.run_for(3000); pg.evaluate("()=>DOORS7.ring(true)")
    print('speed', pg.evaluate("()=>__V7.ui().speed"), 'sched', pg.evaluate("()=>__V7.schedule().segs.map(s=>s.kind+':'+Math.round((s.to-s.from)/1000)).join(' ')"))
    t=time.time(); pg.clock.run_for(60000); print('60 s of show clock took', round(time.time()-t,1),'s real', pg.evaluate("()=>{const c=__SG.cs(); return [c.phase,c.round,Math.round(c.left/1000)]}"), 'stage', pg.evaluate("()=>STAGEGRID._S.lay"))
    print(errs[:3]); b.close()
