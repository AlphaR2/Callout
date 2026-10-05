from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
Q="""()=>{ const v=__V7, H=v.hp, rival=v.field().find(s=>!s.human); HOSTPLAY._S.mode='play'; let r={}; try{ r={t:H.t(), t0:H.t0(), d:H.delay(), me:H.me()&&H.me().id, rival:rival&&rival.id, rt:HOSTPLAY.tFor(rival,H.t()), on:HOSTPLAY._S.mode, host:v.host(), started:v.contest().startedAt, ended:v.contest().endedAt} }catch(e){ r.err=String(e) } return JSON.stringify(r) }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(2000); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(16000)
    print('in round', pg.evaluate(Q))
    pg.evaluate("()=>{ const u=__SG.ui(), r=__SG.sched().segs.find(s=>s.kind==='round'); u.t = r.to - 20000; }"); pg.wait_for_timeout(1500); print('late round', pg.evaluate(Q))
    pg.evaluate("()=>{ const u=__SG.ui(), segs=__SG.sched().segs; u.t = segs[segs.length-1].to + 5000; }"); pg.wait_for_timeout(3000); print('after end', pg.evaluate(Q))
    b.close()
