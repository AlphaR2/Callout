import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
SEATS = sys.argv[1] == 'seats'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:300]) if m.type=='error' and 'net::' not in m.text and 'WebSocket' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    st=lambda tag: print(tag, pg.evaluate("()=>({grid: STAGEGRID.on(), lay: STAGEGRID._S.lay, why: (STAGEGRID._S.why||'').slice(0,60), split: STAGESPLIT.on(), cv: (()=>{ const c=document.getElementById('sgCanvas'); if(!c) return null; const r=c.getBoundingClientRect(); return [c.hidden, Math.round(r.width), Math.round(r.height), getComputedStyle(c).zIndex, getComputedStyle(c).display] })(), board: !!document.getElementById('ppStage'), host: !!(PAPERV7._S.H), bout: PAPERV7._S.H && PAPERV7._S.H.E.bout.state, started: __SG.contest().startedAt!==null, phase: __SG.cs().phase })"))
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(400)
    if SEATS:
        for sid in ['s1','s2','s3']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.wait_for_timeout(3000); st('before live')
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }"); pg.wait_for_timeout(2500); st('doors open'); pg.screenshot(path=S+'sg/real_doors.png')
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(5000); st('counting'); pg.screenshot(path=S+'sg/real_bell.png')
    pg.wait_for_timeout(14000); st('after bell'); pg.screenshot(path=S+'sg/real_live.png')
    for k in range(6):
        pg.wait_for_timeout(7000); st('live +%ds' % (7*(k+1))); pg.screenshot(path=S+'sg/real_r%d.png' % k)
    print('log', pg.evaluate("()=>STAGEGRID._S.log.slice(0,10).reverse().map(l=>l.lay+': '+l.why.slice(0,70))"))
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r), bad[:5]); print([x['detail'] for x in r if x['name'].startswith('R270')])
    print('errors', errs[:6]); b.close()
