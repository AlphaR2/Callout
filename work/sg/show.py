import base64, json, sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.getElementById('sgCanvas'); return c? c.toDataURL('image/png'):null }")
    if d: open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1]))
    print('  ', name, pg.evaluate("()=>STAGEGRID._S.lay+' · '+STAGEGRID._S.why"))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'new show' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setPace('rehearsal')")
    pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })")
    pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(500)
    print('seat bots:', pg.evaluate("()=>window.__V7.directory ? window.__V7.directory().slice(0,6).map(d=>d.id||d.name) : null"))
    for pid in pg.evaluate("()=>(window.__V7.directory()||[]).map(d=>d.id).filter(Boolean).slice(0,3)"):
        pg.evaluate("id=>window.__V7.seat(id)", pid)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(2500)
    print('live:', pg.evaluate("()=>window.__V7.ui().live"), 'started:', pg.evaluate("()=>window.__V7.contest().startedAt"), 'doors:', pg.evaluate("()=>DOORS7.isOpen()"), 'field', pg.evaluate("()=>__SG.field().length"))
    if not pg.evaluate("()=>window.__V7.ui().live"):
        print('gate:', pg.evaluate("()=>{ try { return window.__V3.GL().gate() } catch(e){ return String(e) } }"))
        pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500); print('setLive →', pg.evaluate("()=>window.__V7.ui().live"))
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    pg.wait_for_timeout(1500); snap(pg,'01_doors')
    print('sound sinks:', pg.evaluate("()=>SOUND7.sinksOn()"), 'log:', pg.evaluate("()=>SOUND7.log.slice(0,4).map(l=>l.id+' '+l.what)"))
    pg.evaluate("()=>DOORS7.ring ? DOORS7.ring(true) : window.__V7.ring(15000)"); pg.wait_for_timeout(600)
    print('counting:', pg.evaluate("()=>DOORS7.counting()"))
    pg.wait_for_timeout(11500); snap(pg,'02_bell_3')
    pg.wait_for_timeout(1300); snap(pg,'03_bell_2')
    pg.wait_for_timeout(2600); snap(pg,'04_go')
    pg.wait_for_timeout(2500); snap(pg,'05_quad')
    print('cs:', pg.evaluate("()=>{const c=__SG.cs(); return [c.phase,c.round,c.roundName,Math.round(c.left/1000)]}"))
    print('sound log:', pg.evaluate("()=>SOUND7.log.slice(0,8).map(l=>l.id+' '+l.what)"))
    # a lead change alert (as the auto producer airs it)
    pg.evaluate("""()=>{ const rs=__SG.rows(); const s=rs[1]||rs[0]; const OV=__SG.ov(), EN=__SG.engine(); OV.alert={ id:'t-lead', kind:'lead', tone:'amber', icon:'trophy', kicker:'NEW LEADER', head:(s.seat.human?'You':s.seat.name.split(' ')[0])+' takes #1', val:'+$1,240', valTone:'up' }; EN.air.al=true; }""")
    pg.wait_for_timeout(250); snap(pg,'06_alert_in'); pg.wait_for_timeout(1200); snap(pg,'07_spotlight')
    pg.evaluate("()=>{ __SG.engine().air.al=false; __SG.ov().alert=null; }"); pg.wait_for_timeout(300)
    # a tapped-out alert
    pg.evaluate("""()=>{ const rs=__SG.rows(); const s=rs[rs.length-1]; const OV=__SG.ov(), EN=__SG.engine(); OV.alert={ id:'t-out', kind:'out', tone:'dn', icon:'x', kicker:'TAPPED OUT', head:(s.seat.human?'You':s.seat.name.split(' ')[0])+' is out · loss limit', val:'−$503', valTone:'dn' }; EN.air.al=true; STAGEGRID._S.outAt[s.seat.id]=performance.now(); STAGEGRID._S.spot=null; STAGEGRID.pin('quad'); }""")
    pg.wait_for_timeout(1500); snap(pg,'08_tapped_out')
    pg.evaluate("()=>{ __SG.engine().air.al=false; __SG.ov().alert=null; STAGEGRID.pin('auto'); }")
    # the last part of the round: jump the clock, the cut-line fight
    pg.evaluate("()=>{ const c=__SG.contest(), u=__SG.ui(), r=__SG.sched().segs.find(s=>s.kind==='round'); u.t = r.to - 20000; }"); pg.wait_for_timeout(1500); snap(pg,'09_last_part')
    pg.evaluate("()=>STAGEGRID.pin('duel')"); pg.wait_for_timeout(1300); snap(pg,'10_duel'); pg.evaluate("()=>STAGEGRID.pin('auto')")
    # TIME: results
    pg.evaluate("()=>{ const u=__SG.ui(), r=__SG.sched().segs.find(s=>s.kind==='round'); u.t = r.to + 2000; const OV=__SG.ov(), EN=__SG.engine(); OV.mo.kind='results'; EN.air.mo=true; }"); pg.wait_for_timeout(500); snap(pg,'11_results_mid'); pg.wait_for_timeout(1600); snap(pg,'12_results')
    pg.evaluate("()=>{ __SG.engine().air.mo=false; }"); pg.wait_for_timeout(300)
    # the break: the caller desk
    pg.evaluate("()=>{ const u=__SG.ui(), b=__SG.sched().segs.find(s=>s.kind==='break'); if (b) u.t = b.from + 5000; }"); pg.wait_for_timeout(1500); snap(pg,'13_desk')
    # a screen share: split
    pg.evaluate("()=>STAGEGRID.pin('screen')"); pg.wait_for_timeout(1200); snap(pg,'14_split_screen')
    pg.evaluate("()=>STAGEGRID.pin('bracket')"); pg.wait_for_timeout(1500); snap(pg,'15_bracket')
    pg.evaluate("()=>STAGEGRID.pin('walk')"); pg.wait_for_timeout(1500); snap(pg,'16_walk')
    pg.evaluate("()=>STAGEGRID.pin('solo')"); pg.wait_for_timeout(1500); snap(pg,'17_solo')
    pg.evaluate("()=>STAGEGRID.pin('auto')")
    # the result
    pg.evaluate("()=>{ const u=__SG.ui(), segs=__SG.sched().segs; u.t = segs[segs.length-1].to + 5000; }"); pg.wait_for_timeout(700); snap(pg,'18_champ_mid'); pg.wait_for_timeout(2500); snap(pg,'19_champion')
    print('layout log:', pg.evaluate("()=>STAGEGRID._S.log.slice(0,14).reverse().map(l=>l.lay)"))
    print('sound log:', pg.evaluate("()=>SOUND7.log.slice(0,24).reverse().map(l=>l.id+':'+l.what.slice(0,30))"))
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:12]]
    print('errors', errs[:6]); b.close()
