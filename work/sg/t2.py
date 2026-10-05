import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
V=sys.argv[1] if len(sys.argv)>1 else 'v7.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' and 'net::' not in m.text else None)
    pg.goto('file://'+S+V+'#producer'); pg.wait_for_timeout(5000)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name'] for x in r if not x['ok']]; print(V,'evals', len(r)-len(bad),'/',len(r), bad[:5])
    print('errors', errs[:4]); b.close()
