import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
V=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+V+'#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for pid in pg.evaluate("()=>(window.__V7.directory()||[]).map(d=>d.id).filter(Boolean).slice(0,3)"): pg.evaluate("id=>window.__V7.seat(id)", pid)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(20000)
    pg.evaluate("()=>{ const u=window.__V7.ui(); const s=window.__V7.schedule().segs; u.t = s[s.length-1].to + 5000; }"); pg.wait_for_timeout(3000)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in r if not x['ok']]; print(V,'evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    b.close()
