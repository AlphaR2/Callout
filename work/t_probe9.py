from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('AO')); a.click(); document.getElementById('pdTake').click(); }"); pg.wait_for_timeout(1000)
    print(pg.evaluate("""()=>{ const prog=document.getElementById('program'), pip=document.getElementById('v2pip'); const cs=getComputedStyle(pip), cp=getComputedStyle(prog); const r=prog.getBoundingClientRect(), q=pip.getBoundingClientRect();
      return {progHidden:prog.hidden, progDisp:cp.display, progVis:cp.visibility, progCls:prog.className, pipHidden:pip.hidden, pipDisp:cs.display, pipVis:cs.visibility, r:[r.x,r.y,r.width,r.height].map(Math.round), q:[q.x,q.y,q.width,q.height].map(Math.round), kids:[...prog.children].map(e=>e.tagName+'#'+e.id), split:typeof SPLIT, S:SPLIT._S} }"""))
    b.close()
