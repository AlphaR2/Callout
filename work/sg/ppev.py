import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page()
    pg.goto('file://'+S+sys.argv[1]+'#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Paper Night', roundMin: 2, breakMin: 1, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(400)
    for sid in ['s1','s2','s3']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1000)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.wait_for_timeout(8000); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(25000)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:120] for x in r if not x['ok']]; print(sys.argv[1],'evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:12]]
    b.close()
