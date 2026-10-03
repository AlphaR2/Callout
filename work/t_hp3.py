from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{window.__V7.camOn(); window.__V7.setLive(true)}"); pg.wait_for_timeout(1500); pg.evaluate("()=>DOORS7.ring(true)")
    for i in range(30):
        pg.wait_for_timeout(1000)
        if pg.evaluate("()=>document.querySelectorAll('#v7Dock .card').length")>0: break
    print(pg.evaluate("()=>{const c=document.querySelector('#v7Dock .card'); const r=c.getBoundingClientRect(); return c.className+' '+Math.round(r.width)+'x'+Math.round(r.height)+' | '+[...c.children].map(x=>x.className+':'+Math.round(x.getBoundingClientRect().width)+'x'+Math.round(x.getBoundingClientRect().height)).join(' , ')}"))
    print(pg.evaluate("()=>{ const s=[...document.styleSheets].flatMap(ss=>{try{return [...ss.cssRules]}catch(e){return []}}).filter(r=>r.selectorText&&/(^|[ ,])(#deck )?\\.card(\\.sealed)?($|[ ,{])/.test(r.selectorText)).slice(0,8).map(r=>r.cssText.slice(0,200)); return s.join('\\n') }"))
    b.close()
