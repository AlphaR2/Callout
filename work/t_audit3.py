from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
    print(pg.evaluate("""()=>{ const out=[]; const walk=(e,d)=>{ if(d>3) return; for(const c of e.children){ const r=c.getBoundingClientRect(); const cs=getComputedStyle(c); if(cs.display==='none') continue; out.push('  '.repeat(d)+c.tagName+'#'+c.id+'.'+String(c.className).slice(0,30)+' '+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)); walk(c,d+1);} }; walk(document.getElementById('pd'),0); return out.join('\\n') }"""))
    print(pg.evaluate("()=>document.body.dataset.layout+' | '+[...document.querySelectorAll('#pdDock button, #bnav button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()+'['+(b.dataset.lay||b.dataset.k||b.dataset.pt||'')+']').join(' ')"))
    b.close()
