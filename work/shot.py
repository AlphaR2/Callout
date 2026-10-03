from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,scheme in [(400,'light'),(1200,'dark')]:
        pg=b.new_page(viewport={'width':w,'height':900},color_scheme=scheme)
        pg.goto('file://'+__import__('os').path.abspath('w_council.html'))
        pg.wait_for_timeout(500)
        print(w, pg.evaluate('document.documentElement.scrollWidth'), pg.evaluate('document.body.innerText.length'))
        pg.screenshot(path=f'c_{w}.png',full_page=False)
    b.close()
