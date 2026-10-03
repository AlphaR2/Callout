from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,scheme,name in [(1280,'dark','d'),(400,'light','m')]:
        pg=b.new_page(viewport={'width':w,'height':900},color_scheme=scheme); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('file://'+os.path.abspath('earnduel-paper-format.html')); pg.wait_for_timeout(800)
        pg.screenshot(path=f'{name}_top.png')
        pg.locator('#score').scroll_into_view_if_needed(); pg.evaluate("document.querySelector('#how').scrollIntoView()"); pg.screenshot(path=f'{name}_how.png')
        pg.evaluate("document.querySelector('#score').scrollIntoView()"); pg.screenshot(path=f'{name}_score.png')
        print(name, errs, pg.evaluate('document.documentElement.scrollWidth'))
