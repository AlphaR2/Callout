import base64, json, sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.getElementById('sgCanvas'); return c? c.toDataURL('image/png'):null }")
    if d: open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1]))
    print('  ', name, pg.evaluate("()=>STAGEGRID._S.lay+' · '+STAGEGRID._S.why"))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',('--use-file-for-fake-audio-capture=' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/sg/voice.wav'),'--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.add_init_script("(()=>{ const o=performance.now.bind(performance); window.__off=0; performance.now=()=>o()+window.__off; })()")
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'new show' not in m.text else None)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setPace('rehearsal')")
    pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })")
    pg.evaluate("()=>NEWC.create()"); pg.wait_for_timeout(500)
    for pid in pg.evaluate("()=>['s1','s2','s3','s4','s5','s6','s7']"):
        pg.evaluate("id=>window.__V7.seat(id)", pid)
    pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(2500)
    if not pg.evaluate("()=>window.__V7.ui().live"): pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }")
    pg.evaluate("()=>DOORS7.ring ? DOORS7.ring(true) : window.__V7.ring(15000)"); pg.wait_for_timeout(16000)
    r0=pg.evaluate("()=>__SG.sched().segs.find(s=>s.kind==='round')")
    print('field', pg.evaluate("()=>__SG.field().length"), 'rows', pg.evaluate("()=>__SG.rows().map(r=>r.seat.name+':'+Math.round(r.book.net||0))"))
    print('round', r0['from'], r0['to'], 'keep', r0.get('keep'))
    shots=0
    for i in range(70):
        # advance the show clock 25 s and the wall 8 s per step
        # one round trip per step: move the clock, let the page run 350 ms, then read the stage (the test used to make two)
        st=pg.evaluate("i=>new Promise(res=>{ const u=__SG.ui(), r=__SG.sched().segs.find(s=>s.kind==='round'); u.t = Math.min(r.to-500, r.from + 25000*(i+1)); window.__off += 8000; setTimeout(()=>{ const R=STAGEGRID._RC; res([STAGEGRID._S.lay, R.kind, R.card, R.sub&&R.sub.name]); }, 350); })", i)
        if st[0]=='data' and shots<12: shots+=1; snap(pg, 'r1_%02d_%s'%(i, st[2]))
        elif i in (2,40,69): snap(pg,'r1_%02d_%s'%(i,st[0]))
    print('round log:')
    import json; LG=list(reversed(pg.evaluate("()=>STAGEGRID.roundLog().map(l=>({l:l.l,kind:l.kind,why:l.why,t:l.t, sub:l.sub}))"))); json.dump(LG, open(S+'sg/r1_log.json','w'))
    r0f=r0['from']
    for l in LG: print('  ', l['l'], l['kind'], '|', l['why'][:110])
    lg=pg.evaluate("()=>STAGEGRID._S.log.slice(0,80).reverse().map(l=>l.lay)"); print('layouts:', lg)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:160] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:12]]
    print('errors', errs[:6]); b.close()
