from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(2000)
    print('producer', pg.evaluate("()=>JSON.stringify({live:window.__V7.ui().live,started:window.__V7.contest().startedAt})"))
    pg.evaluate("()=>document.querySelector('#v6Face [data-f=play]').click()"); pg.wait_for_timeout(8000)
    print('play', pg.evaluate("()=>JSON.stringify({hash:location.hash,live:window.__V7.ui().live,started:window.__V7.contest().startedAt, trade:document.body.innerText.match(/BUY|SELL|LONG|SHORT/g)?.length})"))
    pg.screenshot(path='face_play.png')
    b.close()
