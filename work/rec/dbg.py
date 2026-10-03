from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
INIT=open(S+'flick/harness.py').read().split('INIT=r"""')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1920,'height':1080}); ctx.add_init_script(INIT); pg=ctx.new_page(); logs=[]
    pg.on('console', lambda m: logs.append(m.type+': '+m.text[:200])); pg.on('pageerror',lambda e: logs.append('ERR '+str(e)[:300]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(6000)
    print(pg.evaluate("()=>{const R=window.__V7.rec(); return JSON.stringify({on:R.on, src:R.source, mr:R.mr&&{state:R.mr.state, stats:R.mr.stats, fb:!!R.mr.fallback, inner:R.mr.inner&&R.mr.inner.state}, clock:[...CLOCK7.subs.keys()], w:CLOCK7.worker()})}"))
    pg.evaluate("()=>window.__V7.recStop()"); pg.wait_for_timeout(5000)
    print(pg.evaluate("()=>{const R=window.__V7.rec(); return JSON.stringify({blob:R.blob&&R.blob.size, type:R.blob&&R.blob.type, stats:R.mr&&R.mr.stats})}"))
    print([l for l in logs if 'ERR' in l or 'error' in l][:8]); b.close()
