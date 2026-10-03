from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for (w,h,tag) in [(1440,900,'desk'),(390,844,'phone')]:
        ctx=b.new_context(viewport={'width':w,'height':h},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('file://'+S+'v7.html#play'); pg.wait_for_timeout(3500)
        pg.evaluate("()=>window.__V7.setPlay('floor')")
        pg.evaluate("()=>{ const c=document.getElementById('edCam'); c && c.click(); }"); pg.wait_for_timeout(2000)
        pg.evaluate("""()=>{ const c=document.createElement('canvas'); c.width=1600; c.height=900; const g=c.getContext('2d'); (function d(){ g.fillStyle='#fafafa'; g.fillRect(0,0,1600,900); g.fillStyle='#111'; g.font='600 40px sans-serif'; g.fillText('HYPE  $86.864  · my trading window', 40, 70); requestAnimationFrame(d); })();
          const v=document.getElementById('stageVid'); v.srcObject=c.captureStream(30); v.play(); document.getElementById('stage').classList.add('scr'); }"""); pg.wait_for_timeout(1500)
        print(tag, pg.evaluate("()=>{ const a=document.getElementById('stageVid').getBoundingClientRect(), b=document.getElementById('edCam').getBoundingClientRect(), s=document.getElementById('stage').getBoundingClientRect(); return {arena:SPLIT._S.arena, stage:[s.width,s.height].map(Math.round), vid:[a.x,a.y,a.width,a.height].map(Math.round), cam:[b.x,b.y,b.width,b.height].map(Math.round)} }"))
        pg.screenshot(path='sp_arena_%s.png'%tag)
        r=pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in r if not x['ok']]; print('  evals', len(r)-len(bad),'/',len(r), bad[:4], errs[:2])
        ctx.close()
    b.close()
