import base64
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.createElement('canvas'); c.width=1920; c.height=1080; STAGEGRID.render(c.getContext('2d'), 1, performance.now()); return c.toDataURL('image/png') }")
    open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1]))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'WebSocket' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Paper Cup', roundMin: 1, breakMin: 0, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>{ for (const q in STAGEGRID.CUES) { STAGEGRID.CUES[q].min/=4; STAGEGRID.CUES[q].hold/=4; } }")
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1000)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    print('speed', pg.evaluate("()=>window.__V7.ui().speed"), 'sched', pg.evaluate("()=>window.__V7.schedule().segs.map(s=>s.kind+(s.round||'')+':'+Math.round((s.to-s.from)/1000)+'s').join(' ')"))
    pg.wait_for_timeout(3000); pg.evaluate("()=>DOORS7.ring(true)"); last=''
    pg.wait_for_timeout(20000)
    who=pg.evaluate("()=>{ const rs=__SG.rows(); return rs[1].seat.id }")
    pg.evaluate("id=>{ const R=STAGEGRID._RC, rs=__SG.rows(); R.kind='focus'; R.cards=['window','tape']; R.ci=0; R.cardAt=performance.now()+20000; STAGEGRID._RC.l12=1; STAGEGRID._RC.cutFired=performance.now()+60000; R.at=performance.now(); R.sub=rs.find(r=>r.seat.id===id).seat; STAGEGRID._S.spot=null; }", who)
    for i in range(6):
        pg.wait_for_timeout(700); print('airterm', pg.evaluate("()=>JSON.stringify(AIRTERM.stats())"), STAGE:=pg.evaluate("()=>STAGEGRID._S.lay"))
    snap(pg,'at_window')
    d=pg.evaluate("()=>{ const im=AIRTERM._S.img; if(!im) return null; const c=document.createElement('canvas'); c.width=im.width; c.height=im.height; c.getContext('2d').drawImage(im,0,0); return c.toDataURL('image/png') }")
    import base64
    if d: open(S+'sg/at_term.png','wb').write(base64.b64decode(d.split(',')[1]))
    # the real thing, for comparison: the off-screen component itself, screenshotted by the browser
    pg.evaluate("()=>{ const w=document.getElementById('v7AirTerm'); w.style.left='0px'; w.style.zIndex='2147483600'; const h=w.firstChild; return 0 }"); print('content heights', pg.evaluate("()=>{ const w=document.getElementById('v7AirTerm'); const r=[...w.querySelectorAll('.pk-left,.pk-right')].map(e=>e.scrollHeight+'/'+e.clientHeight); return r }")); pg.wait_for_timeout(300)
    pg.screenshot(path=S+'sg/at_dom.png', clip={'x':0,'y':0,'width':1600,'height':900})
    # the trader's own terminal, for comparison: the host's player terminal as that seat
    print('errors', errs[:4]); b.close()
