import base64, json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FAKE=open(S+'t_split2.py').read().split('FAKE = """')[1].split('"""')[0]
MEAS="""()=>{ const vis=e=>e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().width>2; const R=e=>{const r=e.getBoundingClientRect(); return [r.left,r.top,r.width,r.height].map(Math.round)};
  const p=document.getElementById('program'), q=document.getElementById('v2pip'), vc=document.getElementById('vcHost'), pp=document.querySelector('#ppStage .ppv7-board'), vc7=document.getElementById('v7Cam');
  const kid=p&&[...p.children].find(e=>vis(e)); return {src:p&&p.dataset.src, progOn:p&&p.classList.contains('on'), content:kid?kid.tagName+' '+R(kid):null, pip:vis(q)?R(q):'hidden', venue:vis(vc)?R(vc):null, paper:vis(pp)?R(pp):null, cam7:vis(vc7)?R(vc7)+' live='+vc7.dataset.live+' '+vc7.textContent.trim().slice(0,20):null} }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for fmt in ['reveal','floor','canvas','paper']:
        ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("f=>window.__V7.setPlay(f)", fmt); pg.wait_for_timeout(2500 if fmt!='paper' else 8000)
        pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b&&b.click(); }"); pg.wait_for_timeout(1500)
        if fmt=='floor': pg.evaluate(FAKE); pg.wait_for_timeout(500)
        pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); }")
        res={}
        for lab in ['YU','AO']:
            pg.evaluate("lab=>{ const a=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith(lab)); a&&a.click(); document.getElementById('pdTake').click(); }", lab); pg.wait_for_timeout(1800)
            res[lab]=pg.evaluate(MEAS)
            pg.screenshot(path='fmt_%s_%s.png'%(fmt,lab)); u=pg.evaluate("()=>window.__out()"); open('fmt_%s_%s_out.png'%(fmt,lab),'wb').write(base64.b64decode(u.split(',')[1]))
        print(fmt, json.dumps(res), errs[:2]); ctx.close()
    b.close()
