from playwright.sync_api import sync_playwright
import pathlib
p=pathlib.Path('/Users/nzubechukwuezudo/Downloads/earnduel/work/earnduel-build-valuation.html').as_uri()
with sync_playwright() as pw:
  b=pw.chromium.launch()
  for name,w,cs in [('d',1280,'dark'),('l',1280,'light'),('m',390,'dark')]:
    pg=b.new_page(viewport={'width':w,'height':900},color_scheme=cs)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(p);pg.wait_for_timeout(800)
    print(name,errs,pg.evaluate('document.documentElement.scrollWidth'),pg.evaluate('document.body.scrollHeight'))
    pg.screenshot(path=f'val_{name}.png',full_page=True)
  b.close()
