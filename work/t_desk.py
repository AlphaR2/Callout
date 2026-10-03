from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
Q="""()=>{ const V=window.__V7, c=V.contest(); let gl=null; try{ const g=window.__V3&&window.__V3.GL&&window.__V3.GL(); gl=g&&g.state&&{start:g.state.start,spons:g.state.spons,asked:g.state.asked,style:g.state.style}}catch(e){}
  return JSON.stringify({face:location.hash, name:c.name, play:c.play, size:c.size, round:c.roundMin, pre:c.preshowMin, cam:!!V.cam(), invited:[...V.livest().invited], gl, onboard:localStorage.getItem('ed.onboard.v1')?'saved':'none', id:c.id}) }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{ window.__V7.setPlay('floor'); window.__V7.camOn(); const g=window.__V3.GL(); g.state.asked=true; g.state.start='scheduled'; }"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>{ const i=document.querySelector('#cname'); }")
    print('console', pg.evaluate(Q))
    pg.screenshot(path='desk_before.png')
    pg.click('#v6Face [data-f="play"]'); pg.wait_for_timeout(4500)
    print('desk   ', pg.evaluate(Q))
    pg.screenshot(path='desk_after.png')
    print(errs[:3]); b.close()
