from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    pg.goto('file://'+S+'base_v6.html#producer'); pg.wait_for_timeout(3000)
    pg.evaluate("()=>{ const c=window.__t.CONTEST; c.play='floor'; c.startedAt=Date.now(); c.roundMin=5; }"); pg.wait_for_timeout(9000)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in r if not x['ok']]; print('V6 with the same shortcut:', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    b.close()
