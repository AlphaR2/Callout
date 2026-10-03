import base64, sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 'v7.html'
FAKE = """()=>{ const c=document.createElement('canvas'); c.width=1600; c.height=900; const g=c.getContext('2d'); let t=0;
  const draw=()=>{ t++; g.fillStyle='#fafafa'; g.fillRect(0,0,1600,900); g.fillStyle='#111'; g.font='600 34px sans-serif'; g.fillText('HYPE  $86.864', 40, 64); g.fillStyle='#e9e9e9'; g.fillRect(1180,100,390,760); g.fillStyle='#2e9e5b'; g.fillRect(1200,520,350,50);
    g.strokeStyle='#2e9e5b'; g.lineWidth=3; g.beginPath(); for(let x=0;x<1100;x+=10){ const y=600-200*Math.sin((x+t*4)/120)-x*0.15; x?g.lineTo(40+x,y):g.moveTo(40,y);} g.stroke(); requestAnimationFrame(draw); }; draw();
  const s=c.captureStream(30); const ft=window.__ft(); ft.FEEDS.consent[ft.ME.id+'.screen']={granted:true,at:Date.now()}; ft.ME._screenTrack=s; ft.ME._screenSince=Date.now(); ft.FeedTransport.publish(ft.ME.id,'screen',s); window.__fakeScreen=s; return true }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+F+'#producer'); pg.wait_for_timeout(3000)
    print('floor', pg.evaluate("()=> window.__V7 ? window.__V7.setPlay('floor') : (window.__t.CONTEST.play='floor', true)"))
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(2000)
    print('screen', pg.evaluate(FAKE)); pg.wait_for_timeout(800)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('YU')); a.click(); document.getElementById('pdTake').click(); }"); pg.wait_for_timeout(2500)
    print(pg.evaluate("()=>{ const p=document.getElementById('program'); return {src:p.dataset.src, kids:[...p.children].map(e=>e.tagName+'#'+e.id), split: typeof SPLIT!=='undefined' ? SPLIT._S.on : 'n/a'} }"))
    print(pg.evaluate("()=>{ const v=document.getElementById('progVid'), q=document.getElementById('v2pip'); const a=v.getBoundingClientRect(), b=q.getBoundingClientRect(); return {v:[a.x,a.y,a.width,a.height].map(Math.round), style:v.getAttribute('style'), pip:[b.x,b.y,b.width,b.height].map(Math.round), op:v.offsetParent&&v.offsetParent.id} }"))
    tag=F.split('.')[0]
    pg.screenshot(path='sp_%s.png'%tag); u=pg.evaluate("()=>window.__out()"); open('sp_out_%s.png'%tag,'wb').write(base64.b64decode(u.split(',')[1]))
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:160] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    print([x['name']+' :: '+x['detail'] for x in r if x['name'].startswith('R212')])
    print(errs[:3]); b.close()
