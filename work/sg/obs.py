import sys, json, base64, time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
MODE=sys.argv[1]
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.createElement('canvas'); c.width=1920; c.height=1080; STAGEGRID.render(c.getContext('2d'), 1, performance.now()); return c.toDataURL('image/jpeg',0.7) }")
    open(S+'sg/obs_%s_%s.jpg'%(MODE,name),'wb').write(base64.b64decode(d.split(',')[1]))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("m=>window.__V7.setPlay(m)", MODE)
    pg.evaluate("()=>window.__V7.setCfg({ name:'Audit Night', roundMin: 2, breakMin: 1, preshowMin: 1 })")
    pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)")
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    log=[]; last=None; t0=time.time(); rang=False; shots=set()
    Q="""()=>{ const cs=__SG.cs(), U=__V7.ui(), C=__V7.contest(), H=(typeof PAPERV7!=='undefined'&&PAPERV7._S.H)||null, R=STAGEGRID._RC;
      return { wall: Math.round(performance.now()), phase: cs.phase, seg: cs.seg&&cs.seg.kind, round: cs.round, onBreak: !!cs.onBreak, left: Math.round((cs.left||0)/1000), toNext: Math.round((cs.toNext||0)/1000),
        started: C.startedAt!==null, doors: DOORS7.isOpen(), bout: H?H.E.bout.state:null, boutLeft: H&&H.E.bout.state==='live'?Math.round((H.E.bout.endAt-Date.now())/1000):null,
        lay: STAGEGRID._S.lay, why: STAGEGRID._S.why, q: STAGEGRID._P.cur?STAGEGRID._P.cur.q:null, rc: R.kind+':'+(R.card||'')+':'+(R.sub?R.sub.name:''), speed: U.speed } }"""
    for k in range(900):
        pg.wait_for_timeout(1000)
        st=pg.evaluate(Q)
        el=round(time.time()-t0)
        if not rang and el>=75: pg.evaluate("()=>DOORS7.ring(true)"); rang=True; log.append({'el':el,'event':'RING (host rang the bell)'})
        key=(st['phase'],st['seg'],st['round'],st['onBreak'],st['bout'],st['lay'],st['why'],st['q'],st['rc'])
        if key!=last: st['el']=el; log.append(st); last=key
        tag=(st['seg'],st['round'],st['lay'])
        if tag not in shots and len(shots)<40: shots.add(tag); snap(pg,'%03d_%s_%s'%(el,st['seg'],st['lay']))
        if st['phase']=='done' and el>60:
            pg.wait_for_timeout(15000); snap(pg,'end'); break
    json.dump({'log':log,'stage':pg.evaluate("()=>STAGEGRID._S.log.slice().reverse()"),'round':pg.evaluate("()=>STAGEGRID.roundLog().reverse()"),'pre':pg.evaluate("()=>STAGEGRID.cues().reverse()"),'errs':errs,
      'evals':[x for x in pg.evaluate('()=>window.__evals()') if not x['ok']]}, open(S+'sg/obs_%s.json'%MODE,'w'), indent=1, default=str)
    print('done', MODE, len(log), errs[:3]); b.close()
