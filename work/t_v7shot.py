from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1920,'height':1080}); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(2500); pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(8500)
    pg.screenshot(path='v7_s_pre.png')
    pg.click('#ppStage [data-c=bots]'); pg.click('#ppStage [data-dur="5"]'); pg.click('#ppStage [data-c=start]'); pg.wait_for_timeout(25000)
    pg.screenshot(path='v7_s_live.png'); 
    pg.set_viewport_size({'width':1280,'height':800}); pg.wait_for_timeout(1200); pg.screenshot(path='v7_s_laptop.png')
    print('desk open?', pg.evaluate("()=>document.querySelector('.ppv7-desk').dataset.open"), errs[:3])
    b.close()
