from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(500)
    pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('AO')); b.click(); }"); pg.wait_for_timeout(600)
    print(pg.evaluate("()=>[...document.querySelectorAll('button,[role=button]')].filter(x=>x.offsetParent && /take|cut|auto/i.test(x.textContent+(x.title||'')+(x.getAttribute('aria-label')||''))).map(x=>x.id+'|'+x.className+'|'+x.textContent.trim().slice(0,30)+'|'+(x.title||'').slice(0,60))"))
    b.close()
