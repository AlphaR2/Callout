from playwright.sync_api import sync_playwright
import sys
V=sys.argv[1] if len(sys.argv)>1 else 'v7.html'
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:300]) if m.type=='error' and 'net::' not in m.text else None)
    pg.goto('file://'+S+V#producer'); pg.wait_for_timeout(5000)
    print('stage' if V=='v7.html' else '') or pg.evaluate("()=>1") if V!='v7.html' else print(pg.evaluate("()=>({on:STAGEGRID.on(), lay:STAGEGRID._S.lay, why:STAGEGRID._S.why, frames:STAGEGRID._S.frames, cv:!!document.getElementById('sgCanvas'), field:__SG.field().length, play:__SG.contest().play, bracket:__SG.contest().bracket, started:__SG.contest().startedAt, probe:['cs','label','sched','rows','lower','compDraw','you','gl'].map(k=>{try{const v=__SG[k](k==='label'?__SG.cs():k==='lower'?'market':undefined); return k+':'+(v===undefined?'undef':typeof v)}catch(e){return k+':ERR '+e.message.slice(0,50)}})})"))
    hz=pg.query_selector('#hotzone'); hz.screenshot(path=S+'sg/pre.png')
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:160] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad[:20]]
    print([x['name']+' :: '+str(x.get('detail',''))[:120] for x in r if x['name'].startswith(('R248','R249','R250','R251','R157','R25'))])
    print('errors', errs[:8]); b.close()
