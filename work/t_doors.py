import json, time
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
ST="""()=>{const V=window.__V7,c=V.contest(),u=V.ui(),d=document.getElementById('v7Doors'),seg=window.__t?window.__t.state():null; return {live:u.live,playing:u.playing,started:c.startedAt,doors:DOORS7.isOpen(),bar:d&&!d.hidden,barTxt:d&&!d.hidden?d.innerText.replace(/\\s+/g,' ').slice(0,200):'',phase:seg&&seg.phase,round:seg&&seg.round,air:(document.querySelector('#v3stream .lbl')||{}).textContent,cd:DOORS7.counting()}}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for fmt in ['floor','reveal','canvas','paper']:
        ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("f=>window.__V7.setPlay(f)", fmt); pg.wait_for_timeout(2500 if fmt!='paper' else 6000)
        pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(2500)
        a=pg.evaluate(ST); print(fmt,'DOORS',json.dumps(a))
        pg.screenshot(path='doors_%s_1.png'%fmt)
        r=pg.evaluate("()=>DOORS7.ring(false)"); print('  ring w/o ready ->', json.dumps(r)[:200])
        if fmt=='floor':
            pg.evaluate(FAKE); pg.wait_for_timeout(1500); print('  after screen', pg.evaluate(ST)['barTxt'][:120])
        pg.wait_for_timeout(800)
        r=pg.evaluate("()=>DOORS7.ring(false)"); print('  ring ->', json.dumps(r)[:200])
        if not r.get('ok'): r=pg.evaluate("()=>DOORS7.ring(true)"); print('  ring anyway ->', json.dumps(r)[:200])
        pg.wait_for_timeout(1500); s1=pg.evaluate(ST); print('  countdown', json.dumps(s1)); pg.screenshot(path='doors_%s_2.png'%fmt)
        if fmt=='paper': print('  paper bout at countdown:', pg.evaluate("()=>{try{return PAPERV7._S.H.E.bout.state}catch(e){return 'n/a '+e}}"))
        pg.wait_for_timeout(14500); s2=pg.evaluate(ST); print('  after 16s', json.dumps(s2))
        if fmt=='paper': print('  paper bout after:', pg.evaluate("()=>{try{return PAPERV7._S.H.E.bout.state}catch(e){return 'n/a '+e}}"))
        print('  errs',errs[:3]); ctx.close()
    b.close()
