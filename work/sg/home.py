from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for vw,tag in [((2000,766),'w'),((1440,900),'d'),((400,860),'m')]:
        ctx=b.new_context(viewport={'width':vw[0],'height':vw[1]},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
        pg.evaluate("()=>__V7.setPlay('paper')"); pg.reload(); pg.wait_for_timeout(4000)   # the founder's case: last session was Paper
        pg.screenshot(path=S+'sg/home_%s.png'%tag)
        print(tag,'fresh',pg.evaluate("()=>HOME7.fresh()"),'play',pg.evaluate("()=>__V7.contest().play"),'desk visible',pg.evaluate("()=>{const d=document.querySelector('.ppv7-desk'); return !!(d&&d.offsetParent)}"))
        pg.click('#v7Home .h7-link summary'); pg.fill('#h7Link','hello'); pg.click('#v7Home .h7-join button'); print(tag,'bad link →', pg.inner_text('#h7Err'))
        pg.click('[data-h7="new"]'); pg.wait_for_timeout(300); print(tag,'room sheet', pg.evaluate("()=>ROOM7.isOpen()"))
        pg.fill('#r7Name','Saturday Session'); pg.focus('[data-drum="size"]'); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(150); pg.click('[data-r7="create"]'); pg.wait_for_timeout(300)
        pg.click('[data-r7="close"]'); pg.wait_for_timeout(600)
        print(tag,'after create fresh',pg.evaluate("()=>HOME7.fresh()"), pg.evaluate("()=>[__V7.contest().name,__V7.contest().size]"))
        pg.screenshot(path=S+'sg/home_%s_after.png'%tag)
        pg.reload(); pg.wait_for_timeout(4000)
        print(tag,'after reload', pg.evaluate("()=>[HOME7.fresh(), __V7.contest().name, __V7.contest().size, __V7.contest().play]"))
        r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print(tag,'evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
        print(tag,[x['name'][:40]+'::'+x['detail'][:70] for x in r if 'R278' in x['name'] or 'R70' in x['name'] or 'R74' in x['name']])
        print(tag,'errors', errs[:4]); ctx.close()
    b.close()
