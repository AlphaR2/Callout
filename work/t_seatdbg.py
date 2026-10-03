from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(permissions=['camera','microphone'])
    host=ctx.new_page(); logs=[]
    host.goto('file://'+S+'v7.html#producer'); host.wait_for_timeout(3000)
    seat=ctx.new_page(); seat.on('console',lambda m: logs.append('S '+m.text[:200])); seat.on('pageerror',lambda e: logs.append('SE '+str(e)[:200]))
    seat.goto('file://'+S+'v7.html#testseat=s1'); seat.wait_for_timeout(4000)
    print(seat.evaluate("""()=>{let got=0; const c=new BroadcastChannel('ed-relay'); c.onmessage=()=>got++; window._g=()=>got; return [typeof TESTSEAT, TESTSEAT.TAB, TESTSEAT.AS, localStorage.getItem('ed.relay.msg')&&localStorage.getItem('ed.relay.msg').slice(0,80), JSON.stringify(TESTSEAT._S.clock)]}"""))
    seat.wait_for_timeout(2000); print('bc msgs in 2s:', seat.evaluate("()=>window._g()"))
    print('host bc test:', host.evaluate("()=>{ try{ TESTSEAT; }catch(e){return 'no TESTSEAT'} return [window.__V7.host(), typeof DOORS7] }"))
    print(logs[:10]); b.close()
