import base64, json, sys, time
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
SCALE=float(sys.argv[1]) if len(sys.argv)>1 else 4
MODE=sys.argv[2] if len(sys.argv)>2 else 'reveal'
shots={}
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.createElement('canvas'); c.width=1920; c.height=1080; STAGEGRID.render(c.getContext('2d'), 1, performance.now()); return c.toDataURL('image/png') }")
    if d: open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1]))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',('--use-file-for-fake-audio-capture=' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/sg/voice.wav'),'--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'new show' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    # past rooms on the ledger: Chen v Dara twice, Ada v Ben once
    pg.evaluate("""()=>{ const mk=(id,name,seats)=>{ LEDGER7.append('room.created',id,{name,play:'reveal'},{sim:true}); LEDGER7.append('desk.snapshot',id,{why:'end',seats},{sim:true}); LEDGER7.append('room.ended',id,{},{sim:true}); };
      mk('past:1','Monday Open',[{id:'s3',net:420},{id:'s4',net:-180},{id:'s1',net:90}]); mk('past:2','Wednesday Open',[{id:'s3',net:-60},{id:'s4',net:310}]); mk('past:3','Friday Final',[{id:'s1',net:880},{id:'s2',net:240}]); }""")
    pg.evaluate("()=>window.__V7.setPlay('"+MODE+"')")
    pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })")
    pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(500)
    for sid in ['s1','s2','s3','s4','s5','s6','s7']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate(f"()=>{{ for (const q in STAGEGRID.CUES) {{ STAGEGRID.CUES[q].min/= {SCALE}; STAGEGRID.CUES[q].hold/= {SCALE}; }} }}")
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(1500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(800)
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    print('field', pg.evaluate("()=>__SG.field().map(s=>s.id).join()"), 'tables', pg.evaluate("()=>STAGEGRID.tables().map(t=>t.id+':'+t.seats.map(s=>s.name||s.id).join('/')).join(' · ')"))
    pg.evaluate("()=>window.__V7.camOn()")
    if MODE=='floor': print('share', pg.evaluate("()=>{ const s=window.__V7.screen(); return s && !s.stream ? s.toggle().then(()=>!!s.stream).catch(e=>String(e)) : !!(s&&s.stream) }"))
    t0=time.time(); seen=set(); last=None
    while time.time()-t0 < 230/SCALE*1.0+40:
        c=pg.evaluate("()=>{ const P=STAGEGRID._P; return P.cur? P.cur.q+'|'+P.cur.label : '' }")
        if c and c!=last:
            last=c; key=c.replace('|','_').replace(' ','').replace('·','-').replace('’','')[:40]
            pg.wait_for_timeout(int(1100)); snap(pg,MODE[:2]+'_'+key); print('  ', round(time.time()-t0,1), c)
        n=pg.evaluate("()=>STAGEGRID._P.log.filter(l=>!l.skipped).length")
        if pg.evaluate("()=>{ const L=STAGEGRID._P.log; return L.some(l=>l.q==='Q5') && L.filter(l=>l.q==='Q6').length>=2 }"): break
        pg.wait_for_timeout(300)
    pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(2500); snap(pg,MODE[:2]+'_Q9_a'); pg.wait_for_timeout(7000); snap(pg,MODE[:2]+'_Q9_b')
    pg.wait_for_timeout(9000); print('after bell:', pg.evaluate("()=>STAGEGRID._S.lay+' · '+STAGEGRID._S.why"))
    open(S+'sg/runlog_'+MODE+'.txt','w').write(pg.evaluate("()=>STAGEGRID.runLog()"))
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:160] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:12]]
    for x in r:
        if x['name'].startswith('R259') or x['name'].startswith('R26'): print('  ', x['ok'], x['name'], '::', str(x.get('detail',''))[:160])
    print('sound', pg.evaluate("()=>SOUND7.log.slice(0,12).reverse().map(l=>l.id+':'+l.what.slice(0,24)).join(' | ')"))
    print('errors', errs[:6]); b.close()
