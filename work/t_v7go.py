import sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
def blocking(pg): return pg.evaluate("()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && /^BLOCKING$/.test(e.textContent.trim()) && e.offsetParent).length")
def click_text(pg, rx):
    return pg.evaluate("rx=>{ const r=new RegExp(rx,'i'); const b=[...document.querySelectorAll('button,[role=button],.opt,label')].filter(e=>e.offsetParent && r.test(e.textContent.trim())); if(!b.length) return null; b[b.length-1].click(); return b[b.length-1].textContent.trim().slice(0,40) }", rx)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080}, permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.get_by_text('Go live', exact=True).first.click(); pg.wait_for_timeout(800)
    for i in range(3): pg.click('[data-drum="turn"] [data-i="%d"]' % min(i+1,3)); pg.wait_for_timeout(300)
    pg.wait_for_timeout(8500)
    pg.get_by_text('Pre-flight', exact=True).first.click(); pg.wait_for_timeout(800)
    print(click_text(pg,'^SEND \\d+ PASSES')); pg.wait_for_timeout(1500)
    print(click_text(pg,'^NUDGE')); pg.wait_for_timeout(1500)
    print(click_text(pg,'DO YOUR SEAT CHECK')); pg.wait_for_timeout(1200)
    print('hdr:', pg.evaluate("()=>{const h=[...document.querySelectorAll('*')].find(e=>/^Seat check/.test(e.textContent.trim()) && e.offsetParent && e.children.length<4); return h? h.parentElement.textContent.trim().slice(0,80):''}"))
    steps=[('^Email',None),('NEXT',None)]
    for k in range(14):
        got=None
        for rx in ['^Email','^Google','^Use (this|a) photo|^Take|^Upload|^Use','^I agree|^Agree|^Accept','^Create|^Open|^Link|^Fund','^NEXT','^Done|^FINISH|^Take my seat|^Ready']:
            got=click_text(pg, rx)
            if got: pg.wait_for_timeout(900); 
        prog=pg.evaluate("()=>{const a=[...document.querySelectorAll('[aria-current=step],.on')].map(e=>e.textContent.trim().slice(0,20)); return a.slice(0,3)}")
    pg.wait_for_timeout(800); pg.screenshot(path='v7_sc2.png')
    print('blocking now:', blocking(pg))
    b.close()
