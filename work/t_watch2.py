from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
import time
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    t=int(time.time()*1000)+2*3600*1000
    pg.goto('file://'+S+'earnduel-watch.html#watch=c-demo01&n=Lagos+Late+Session&f=floor&s=8&t=%d&d=%d&r=110'%(t,t-1800000)); pg.wait_for_timeout(2500)
    pg.screenshot(path='watch_standalone.png'); print(pg.evaluate("()=>document.body.innerText.slice(0,200)"))
    pg.goto('file://'+S+'earnduel-watch.html'); pg.wait_for_timeout(1000); print(pg.evaluate("()=>document.body.innerText.slice(0,120)"))
    print(errs); b.close()
