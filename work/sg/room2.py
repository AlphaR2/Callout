from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for vw,tag in [((1600,1000),'d'),((400,860),'m')]:
        ctx=b.new_context(viewport={'width':vw[0],'height':vw[1]},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
        pg.click('[data-h7="new"]'); pg.wait_for_timeout(400)
        pg.fill('#r7Name','Saturday Session')
        # spin the drum: format → Paper, round → 20m, break → 3m
        pg.click('[data-drum="turn"] [data-i]:has-text("Paper")'); pg.wait_for_timeout(200)
        pg.focus('[data-drum="round"]'); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(150)
        pg.focus('[data-drum="break"]'); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(150)
        print(tag,'drum', pg.evaluate("()=>[...document.querySelectorAll('#rmDrum .gl-drum-col')].map(c=>c.dataset.drum+':'+(c.querySelector('[aria-selected=true]')||{}).textContent).join(' ')"), 'contest', pg.evaluate("()=>[__V7.contest().play,__V7.contest().roundMin,__V7.contest().breakMin,__V7.contest().name]"))
        pg.screenshot(path=S+'sg/room2_%s1.png'%tag, full_page=False)
        pg.click('[data-r7="create"]'); pg.wait_for_timeout(500)
        pg.fill('#r7PName','Maya Ch'); pg.wait_for_timeout(200); pg.type('#r7PName','en'); pg.wait_for_timeout(300)
        pg.click('[data-r7="pvtoggle"]'); pg.wait_for_timeout(300)  # R416: the preview is a dropdown, closed until asked
        print(tag,'pass preview has name', pg.evaluate("()=>/Maya Chen/.test(document.querySelector('#rmPass').innerHTML)"))
        pg.screenshot(path=S+'sg/room2_%s2.png'%tag)
        pg.click('[data-r7pv="wallet"]'); pg.wait_for_timeout(200); pg.screenshot(path=S+'sg/room2_%s3.png'%tag)
        pg.click('[data-r7pv="pass"]'); pg.click('[data-r7="add"]'); pg.wait_for_timeout(300)
        pg.fill('#r7PName','Tunde Bello'); pg.press('#r7PName','Enter'); pg.wait_for_timeout(400)
        pg.click('[data-r7go="edit"]'); pg.wait_for_timeout(400)  # R403: the drum lives in step 1 (the room's settings)
        print(tag,'passes', pg.evaluate("()=>ROOM7.cur().passes.map(p=>p.name)"), 'size locked', pg.evaluate("()=>document.querySelector('#rmDrum [data-drum=size]').classList.contains('locked')"))
        pg.click('[data-r7go="passes"]'); pg.wait_for_timeout(400)
        pg.evaluate("()=>document.querySelector('#r7Sheet .rm-card').scrollTop=0"); pg.screenshot(path=S+'sg/room2_%s4.png'%tag)
        pg.evaluate("()=>document.querySelector('#r7Sheet .rm-card').scrollTop=99999"); pg.wait_for_timeout(200); pg.screenshot(path=S+'sg/room2_%s5.png'%tag)
        r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print(tag,'evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
        print(tag,'errors', errs[:4]); ctx.close()
    b.close()
