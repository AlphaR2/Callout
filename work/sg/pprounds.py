import base64
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def snap(pg, name):
    d=pg.evaluate("()=>{ const c=document.createElement('canvas'); c.width=1920; c.height=1080; STAGEGRID.render(c.getContext('2d'), 1, performance.now()); return c.toDataURL('image/png') }")
    open(S+'sg/'+name+'.png','wb').write(base64.b64decode(d.split(',')[1]))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',('--use-file-for-fake-audio-capture=' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/sg/voice.wav')])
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
    for k in range(60):
        pg.wait_for_timeout(5000)
        st=pg.evaluate("()=>{ const RS=PAPERV7.RS, H=PAPERV7._S.H, cs=__SG.cs(); return [cs.phase, cs.round, cs.seg&&cs.seg.kind, Math.round(cs.left/1000), H.E.bout.state, RS.round, RS.cuts.map(c=>c.round+':'+c.through.map(s=>s.name.split(' ')[0]).join('/')).join(' | '), Object.keys(H.E.accounts).length, STAGEGRID._S.lay] }")
        line=str(st)
        if line!=last: print(k*5, line); last=line
        if st[-1]=='data': snap(pg,'pr_data%d_%s'%(k, pg.evaluate('()=>STAGEGRID._RC.card')))
        if st[0]=='done' or (st[2]=='result'):
            pg.wait_for_timeout(4000); snap(pg,'pr_champ'); print('final', pg.evaluate("()=>STAGEGRID._S.lay+' · '+STAGEGRID._S.why")); break
    print('round log:'); [print('  ',l['l'],l['kind'],'|',l['why'][:100]) for l in reversed(pg.evaluate('()=>STAGEGRID.roundLog()'))]
    print('layouts', pg.evaluate("()=>STAGEGRID._S.log.slice(0,25).reverse().map(l=>l.lay).join(' ')"))
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:100] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    print('errors', errs[:5]); b.close()
