import time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(permissions=['camera','microphone']).new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
    pg.evaluate("()=>window.__V7.setPlay('reveal')"); pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(300)
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>{ for (const q in STAGEGRID.CUES) { STAGEGRID.CUES[q].min/=4; STAGEGRID.CUES[q].hold/=4; } const o=DOORS7.seats; window.__hold=true; DOORS7.seats=()=>o().map(s=>window.__hold && /s[2-6]/.test(s.id)?Object.assign({},s,{ok:false,label:'Needs camera'}):s); }")
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(800)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>window.__V7.camOn()")
    pg.wait_for_timeout(40000); pg.evaluate("()=>{ window.__hold=false }"); pg.wait_for_timeout(25000)
    print('\n'.join(pg.evaluate("()=>STAGEGRID._P.log.slice().reverse().map(l=>l.clock+' '+l.q+' '+l.name+' · '+(l.skipped?'skipped':l.held+' s')+' · '+(l.trig||l.why))")))
    print('errors', errs); b.close()
