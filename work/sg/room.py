from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for vw in [(1600,1000),(400,860)]:
        pg=b.new_context(viewport={'width':vw[0],'height':vw[1]},permissions=['camera','microphone']).new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text and 'WebSocket' not in m.text else None)
        pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
        tag='d' if vw[0]>500 else 'm'
        pg.evaluate("()=>NEWC.open(1)"); pg.wait_for_timeout(400)
        print(tag,'open', pg.evaluate("()=>ROOM7.isOpen()"), 'gl sheet open', pg.evaluate("()=>{const s=document.getElementById('shLive'); return !!(s&&s.classList.contains('on'))}"))
        pg.click('[data-r7="create"]', force=True); print(tag,'err', pg.inner_text('#r7Sheet .rm-err'))
        pg.fill('#r7Name','Friday Night Duel'); pg.focus('[data-drum="size"]'); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(150); pg.click('[data-r7set="mode"][data-v="at"]'); pg.fill('#r7Sp','Phoenix')
        pg.screenshot(path=S+'sg/room_%s1.png'%tag)
        pg.click('[data-r7="create"]'); pg.wait_for_timeout(300)
        print(tag,'contest', pg.evaluate("()=>[__V7.contest().id, __V7.contest().name, __V7.contest().size, NEWC.created()]"))
        pg.fill('#r7PName','Maya Chen'); pg.fill('#r7PContact','maya@example.com'); pg.click('[data-r7="add"]'); pg.wait_for_timeout(200)
        pg.click('[data-r7="pick"] >> nth=0'); pg.wait_for_timeout(200)
        pg.click('[data-r7tab="guests"]'); pg.wait_for_timeout(150)  # R410: Rehearse join lives in the Guests tab
        pg.click('[data-r7="sim"] >> nth=0'); pg.wait_for_timeout(300)
        pg.click('[data-r7tab="invite"]'); pg.wait_for_timeout(150)
        pg.fill('#r7PName','Sam Ortiz'); pg.press('#r7PName','Enter'); pg.wait_for_timeout(300)
        print(tag,'full', pg.evaluate("()=>ROOM7.full(ROOM7.cur())"), 'joined', pg.evaluate("()=>ROOM7.joined(ROOM7.cur())"), 'inv form', pg.locator('#r7PName').count())
        print(tag,'invite when full →', pg.evaluate("()=>ROOM7.invite('Extra')"), ROOM7err:=pg.evaluate("()=>ROOM7._S.err"))
        pg.screenshot(path=S+'sg/room_%s2.png'%tag, full_page=False)
        pg.evaluate("()=>document.querySelector('#r7Sheet .rm-card').scrollTop=2000"); pg.wait_for_timeout(200); pg.screenshot(path=S+'sg/room_%s3.png'%tag)
        r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:120] for x in r if not x['ok']]; print(tag,'evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
        print(tag,[x['name'][:50]+' :: '+x['detail'][:60] for x in r if x['name'].startswith('R27')])
        print(tag,'gate before', pg.evaluate("()=>JSON.stringify(window.__V3.GL().gate())"))
        pg.click('[data-r7go="golive"]'); pg.wait_for_timeout(500)  # R403: Go live is step 3
        pg.click('[data-r7="live"]'); pg.wait_for_timeout(1500)
        print(tag,'after: room open', pg.evaluate("()=>ROOM7.isOpen()"), 'GL open', pg.evaluate("()=>{const s=document.getElementById('shLive'); return !!(s&&s.classList.contains('on'))}"), 'step', pg.evaluate("()=>window.__V3.GL().step"), 'sheets on', pg.evaluate("()=>[...document.querySelectorAll('.sheet.on,[role=dialog]:not([hidden])')].map(e=>e.id||e.className).slice(0,5)"))
        print(tag,'live', pg.evaluate("()=>__V7.ui().live"), 'doors', pg.evaluate("()=>DOORS7.isOpen()"), 'statuses', pg.evaluate("()=>{ROOM7.sync(); return ROOM7.cur().passes.map(p=>p.name+':'+p.status+':'+p.seat)}"))
        print(tag,'errors', errs[:5])
    b.close()
