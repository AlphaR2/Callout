from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1440,'height':860},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append('host: '+str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.wait_for_timeout(9000)
    sp=ctx.new_page(); sp.on('pageerror',lambda e: errs.append('seat: '+str(e)[:200])); sp.goto('file://'+S+'v7.html#play'); sp.wait_for_timeout(5000)
    sp.fill('#ppTerm .ppc-in','Nzube'); sp.click('#ppTerm .ppv7-join .go'); sp.wait_for_timeout(1500)
    pg.evaluate("()=>PAPERV7._S.H.start(10*60000)"); pg.wait_for_timeout(15000)
    sp.screenshot(path=S+'sg/skin1.png')
    # rulers: margin to ~2500, leverage to max
    sp.evaluate("()=>{ const r=document.querySelectorAll('#ppTerm .pk-ruler input'); r[0].value=2500; r[0].dispatchEvent(new Event('input',{bubbles:true})); r[1].value=r[1].max; r[1].dispatchEvent(new Event('input',{bubbles:true})); }"); sp.wait_for_timeout(400)
    print('ticket', sp.evaluate("()=>document.querySelector('#ppTerm .pk-ticket').innerText.replace(/\\s+/g,' ').slice(0,300)"))
    print('go', sp.evaluate("()=>{ const g=document.querySelector('#ppTerm .pk-go'); return [g.disabled, g.innerText, document.querySelector('#ppTerm [data-k=tstate]').innerText] }")); sp.click('#ppTerm .pk-go'); sp.wait_for_timeout(700); print('toast now', sp.evaluate("()=>document.querySelector('#ppTerm .pk-toast').textContent")); sp.wait_for_timeout(1800)
    print('toast', sp.evaluate("()=>document.querySelector('#ppTerm .pk-toast').innerText"), '| pos', sp.evaluate("()=>document.querySelector('#ppTerm [data-k=pos]').innerText"))
    sp.wait_for_timeout(2000); sp.screenshot(path=S+'sg/skin2.png')
    sp.click('#ppTerm [data-pick=open]'); sp.wait_for_timeout(500); sp.screenshot(path=S+'sg/skin3.png')
    sp.set_viewport_size({'width':400,'height':860}); sp.keyboard.press('Escape'); sp.click('#ppTerm [data-pick=close]'); sp.wait_for_timeout(600); sp.screenshot(path=S+'sg/skin_phone.png', full_page=False)
    print('phone overflow', sp.evaluate("()=>document.getElementById('ppTerm').scrollWidth"))
    print('errors', errs[:5]); b.close()
