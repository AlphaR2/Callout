import sys, time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_page(viewport={'width':1600,'height':1000})
    pg.add_init_script("window.__lt=0; new PerformanceObserver(l=>{ for (const e of l.getEntries()) window.__lt+=e.duration; }).observe({type:'longtask', buffered:true});")
    pg.goto('file://'+S+sys.argv[1]+'#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>{ window.__V7.setPlay(sys_play); }".replace('sys_play', "'"+sys.argv[2]+"'"))
    pg.evaluate("()=>window.__V7.setCfg({ name:'Busy test', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for s in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", s)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(2500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(20000)
    pg.evaluate("()=>{ window.__lt=0 }"); t=time.time(); pg.wait_for_timeout(20000); el=time.time()-t
    lt=pg.evaluate("()=>window.__lt"); t2=time.time(); pg.evaluate("()=>1"); rt=time.time()-t2
    print(sys.argv[1], sys.argv[2], 'busy %.0f%% of 20 s in long tasks · a command waits %.2f s' % (lt/el/10, rt)); b.close()
