import base64
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^MANUAL$/.test(x.textContent.trim())); b&&b.click(); }")
    for name,lab in [('ao','AO'),('yu','YU')]:
        pg.evaluate("lab=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith(lab)); if(b){ b.click(); } const t=document.getElementById('pdTake'); t && t.click(); return !!b }", lab); pg.wait_for_timeout(1500)
        print(name, pg.evaluate("()=>({split:SPLIT._S.on, pip:!!document.getElementById('v2pip') && !document.getElementById('v2pip').hidden, prog:document.getElementById('program').className})"))
        pg.screenshot(path='split_%s.png'%name)
        u=pg.evaluate("()=>window.__out()"); open('split_out_%s.png'%name,'wb').write(base64.b64decode(u.split(',')[1]))
    # turn the host camera on, then cut to You
    try:
        pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && /^Camera$/.test(x.textContent.trim())); b && b.click(); }"); pg.wait_for_timeout(2000)
        pg.evaluate("()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith('YU')); if(b){ b.click(); } const t=document.getElementById('pdTake'); t && t.click(); }"); pg.wait_for_timeout(1500)
        u=pg.evaluate("()=>window.__out()"); open('split_out_cam.png','wb').write(base64.b64decode(u.split(',')[1])); pg.screenshot(path='split_cam.png')
    except Exception as e: print('cam', e)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    print([x['name']+' :: '+x['detail'] for x in r if x['name'].startswith('R212')])
    print(errs[:3]); b.close()
