from playwright.sync_api import sync_playwright
import os
D=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b=p.chromium.launch()
    for src,out,n,omit in [('_t.svg','earnduel-mark-transparent-1024.png',1024,True),('_p.svg','earnduel-profile-1080.png',1080,False)]:
        pg=b.new_page(viewport={'width':n,'height':n}); pg.goto('file://'+os.path.join(D,src)); pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(D,out), omit_background=omit, clip={'x':0,'y':0,'width':n,'height':n}); pg.close()
    b.close()
