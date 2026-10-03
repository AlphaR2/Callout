from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('floor')")
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(2000)
    pg.evaluate(FAKE); pg.wait_for_timeout(500)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('YU')); a.click(); document.getElementById('pdTake').click(); }"); pg.wait_for_timeout(1500)
    print(pg.evaluate("""()=>{ const p=document.getElementById('program'), old=document.getElementById('progVid'), q=document.getElementById('v2pip');
      /* what a cut does: a brand-new screen element, and the camera tile rebuilt */
      const nv=document.createElement('video'); nv.id='progVid2'; nv.muted=true; nv.srcObject=old.srcObject; p.innerHTML=''; p.appendChild(nv);
      const kids=[...q.childNodes]; q.innerHTML=''; kids.forEach(k=>q.appendChild(k));
      const a=nv.getBoundingClientRect(), c=q.getBoundingClientRect();   /* read in the same task: no timer has run */
      return {newScreen:[a.left,a.width,a.height].map(Math.round), cameraTile:[c.left,c.width,c.height].map(Math.round), beside: c.left>=a.right-1 && Math.abs(c.height-a.height)<2 } }"""))
    b.close()
