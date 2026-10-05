import base64, time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.createElement('canvas'); c.width=1920; c.height=1080; STAGEGRID.render(c.getContext('2d'), 1, performance.now()); return c.toDataURL('image/png') }")
    open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1])); print('  ', name, pg.evaluate("()=>STAGEGRID._S.lay+' · '+STAGEGRID._S.why"))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'new show' not in m.text and 'WebSocket' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')")
    pg.evaluate("()=>window.__V7.setCfg({ name:'Paper Night', roundMin: 2, breakMin: 1, preshowMin: 0 })")
    pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(400)
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>{ for (const q in STAGEGRID.CUES) { STAGEGRID.CUES[q].min/=4; STAGEGRID.CUES[q].hold/=4; } }")
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1000)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }"); pg.evaluate("()=>window.__V7.camOn()")
    print('grid on:', pg.evaluate("()=>STAGEGRID.on()"), 'split:', pg.evaluate("()=>STAGESPLIT.on()"), 'paper host:', pg.evaluate("()=>!!PAPERV7._S.H"), 'desk in hotzone:', pg.evaluate("()=>!!document.querySelector('#hotzone .ppv7-desk')"))
    pg.wait_for_timeout(9000); print('source', pg.evaluate("()=>PAPERV7._S.H.source"), 'accounts', pg.evaluate("()=>Object.keys(PAPERV7._S.H.E.accounts).join()"))
    snap(pg,'pp_pre1'); pg.wait_for_timeout(20000); snap(pg,'pp_pre2')
    print('cues', pg.evaluate("()=>STAGEGRID._P.log.slice().reverse().map(l=>l.q+(l.skipped?'x':'')).join(' ')"))
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(6000); snap(pg,'pp_bell')
    pg.wait_for_timeout(12000); print('bout', pg.evaluate("()=>PAPERV7._S.H.E.bout.state"), pg.evaluate("()=>JSON.stringify(STAGEGRID._S.lay)"))
    snap(pg,'pp_live1')
    pg.evaluate("()=>STAGEGRID.pin('screen')"); pg.wait_for_timeout(1500); snap(pg,'pp_screen')
    pg.evaluate("()=>STAGEGRID.pin('spot')"); pg.wait_for_timeout(1500); snap(pg,'pp_spot'); pg.evaluate("()=>STAGEGRID.pin('auto')")
    pg.wait_for_timeout(20000); snap(pg,'pp_live2'); print('rows', pg.evaluate("()=>__SG && STAGEGRID._S && JSON.stringify(PAPERV7._S.H.E.standings().slice(0,4).map(r=>[r.name,r.equity,r.fills]))"))
    print('alerts seen', pg.evaluate("()=>SOUND7.log.slice(0,12).map(l=>l.id+':'+l.what.slice(0,26)).join(' | ')"))
    pg.wait_for_timeout(80000); print('bout', pg.evaluate("()=>PAPERV7._S.H.E.bout.state")); pg.wait_for_timeout(2500); snap(pg,'pp_done')
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:160] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:12]]
    print('errors', errs[:6]); b.close()
