from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+__import__('os').path.abspath('handbook.html')); pg.wait_for_timeout(800)
    pg.locator('h2:has-text("$750K")').scroll_into_view_if_needed(); pg.screenshot(path='hb_ov.png')
    pg.click('#t-pitch'); pg.wait_for_timeout(300)
    pg.locator('h3:has-text("The ask")').scroll_into_view_if_needed(); pg.screenshot(path='hb_pitch.png')
    print(pg.locator('#slides .slide').count(), errs, pg.evaluate('document.documentElement.scrollWidth'))
    pg.set_viewport_size({'width':400,'height':800}); print(pg.evaluate('document.documentElement.scrollWidth'))
