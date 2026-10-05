import base64
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for pid in pg.evaluate("()=>(window.__V7.directory()||[]).map(d=>d.id).filter(Boolean).slice(0,3)"): pg.evaluate("id=>window.__V7.seat(id)", pid)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(3000); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(19000)
    info=pg.evaluate("()=>{ const C=window.__V7.comp(), R=window.__V7.rec(); return { comp: Object.keys(C||{}).slice(0,20), on: C&&C.on, cv: !!(C&&C.cv), recOn: R&&R.on, source: R&&R.source, tracks: R&&R.mr? 'mr':'none', atrack: !!(R&&R.atrack), sinks: SOUND7.sinksOn(), peak: SOUND7.peak() } }")
    print(info)
    d=pg.evaluate("()=>{ const C=window.__V7.comp(); const c=C && (C.cv||C.canvas); return c? c.toDataURL('image/png'):null }")
    if d: open(S+'sg/take_frame.png','wb').write(base64.b64decode(d.split(',')[1])); print('take frame saved')
    # play a few cues and read the take's level
    print('ctx:', pg.evaluate("()=>{ const k=SOUND7._S.sinks.rec; return k? [k.A.state, k.A.currentTime.toFixed(2), k.fx.gain.value, k.master.gain.value, SOUND7.st.fx, SOUND7.killed] : null }"))
    pg.evaluate("()=>SOUND7.play('S12',{force:true})")
    for i in range(6):
        pg.wait_for_timeout(250); print('  peak', round(pg.evaluate("()=>SOUND7.peak()"),1), pg.evaluate("()=>SOUND7._S.sinks.rec.A.currentTime.toFixed(2)"))
    print('log', pg.evaluate("()=>SOUND7.log.slice(0,3).map(l=>l.id+' '+l.what)"))
    print('errors', errs[:4]); b.close()
