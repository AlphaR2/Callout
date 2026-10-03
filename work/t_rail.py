import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
def run(p, w, h, tag, mobile=False):
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,permissions=['camera','microphone'],device_scale_factor=1)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:160]))
    pg.goto('file://'+S+'v7.html'+('' if mobile else '#producer')); pg.wait_for_timeout(3500)
    st=lambda: pg.evaluate("()=>({open:RAIL7._S.open, scrim:document.getElementById('v7RailScrim').classList.contains('on'), rail:(()=>{const r=document.getElementById('v7Rail').getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})(), hs:document.documentElement.scrollWidth>innerWidth, labels:[...document.querySelectorAll('.r7-btn')].map(b=>b.innerText.replace(/\\s+/g,' ').trim())})")
    print(tag,'closed',json.dumps(st()))
    pg.screenshot(path=f'rail_{tag}_closed.png')
    for k in ['show','watch','seats','director']:
        if mobile and pg.evaluate("RAIL7._S.open"): pg.mouse.click(30, 120); pg.wait_for_timeout(450)
        pg.click(f'.r7-btn[data-r7="{k}"]'); pg.wait_for_timeout(650)
        info=pg.evaluate("k=>{const s=document.getElementById('r7s-'+k); const r=s.getBoundingClientRect(); const body=s.querySelector('.r7-body'); return {open:RAIL7._S.open, top:Math.round(r.top), h:Math.round(r.height), inView:r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1, kids:[...body.children].map(c=>c.id||c.className).slice(0,4)}}", k)
        print(tag,k,json.dumps(info)); pg.screenshot(path=f'rail_{tag}_{k}.png')
    # tap outside closes
    pg.mouse.click(30, 120 if mobile else 300); pg.wait_for_timeout(400); print(tag,'after tap outside', pg.evaluate("RAIL7._S.open"))
    # escape
    pg.click('.r7-btn[data-r7="watch"]'); pg.wait_for_timeout(500); pg.keyboard.press('Escape'); pg.wait_for_timeout(400); print(tag,'after Esc', pg.evaluate("RAIL7._S.open"))
    # drag the handle down
    pg.click('.r7-btn[data-r7="show"]'); pg.wait_for_timeout(600)
    g=pg.locator('#r7s-show .r7-grab').bounding_box(); x=g['x']+g['width']/2; y=g['y']+g['height']/2
    pg.mouse.move(x,y); pg.mouse.down(); 
    for i in range(12): pg.mouse.move(x, y+i*30); pg.wait_for_timeout(16)
    pg.mouse.up(); pg.wait_for_timeout(400); print(tag,'after drag', pg.evaluate("RAIL7._S.open"))
    # small drag snaps back
    pg.click('.r7-btn[data-r7="show"]'); pg.wait_for_timeout(600); g=pg.locator('#r7s-show .r7-grab').bounding_box(); x=g['x']+g['width']/2; y=g['y']+g['height']/2
    pg.mouse.move(x,y); pg.mouse.down(); pg.wait_for_timeout(300); pg.mouse.move(x,y+30); pg.wait_for_timeout(300); pg.mouse.up(); pg.wait_for_timeout(400); print(tag,'after small drag', pg.evaluate("RAIL7._S.open"), pg.evaluate("document.getElementById('r7s-show').style.transform"))
    # go live from the sheet, then ring
    pg.evaluate("()=>{localStorage.setItem('ed.onboard.v1', JSON.stringify({id:{ok:true,name:'N'},photo:'data:image/png;base64,iVBORw0KGgo=',cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:'earnduel'}})); window.__V7.setCfg({size:5}); localStorage.setItem('ed.newc.v1', JSON.stringify({id:window.__V7.ensureId(),at:Date.now(),ended:false}));}")
    pg.wait_for_timeout(600); pg.evaluate("()=>window.__V3.AIR.on()"); pg.wait_for_timeout(2500)
    print(tag,'live', pg.evaluate("()=>({live:window.__V7.ui().live, showState:document.querySelector('.r7-btn[data-r7=show]').dataset.state, st:document.querySelector('.r7-btn[data-r7=show] .r7-st').textContent, open:RAIL7._S.open, doorsIn:document.getElementById('v7Doors').closest('.r7-body')?'show sheet':'elsewhere'})"))
    pg.screenshot(path=f'rail_{tag}_live.png')
    ev=pg.evaluate("()=>window.__evals().filter(x=>/R231|R230|R215|R222|R223|R229/.test(x.name)).map(x=>(x.ok?'ok ':'FAIL ')+x.name+' :: '+x.detail)")
    print(tag,'evals'); print('\n'.join('   '+e for e in ev)); print(tag,'errors',errs[:4]); b.close()
with sync_playwright() as p:
    run(p,1600,1000,'desk'); run(p,390,844,'phone',True)
