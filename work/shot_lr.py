from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
  b=pw.chromium.launch()
  for name,w,cs in [('d',1280,'dark'),('l',1280,'light'),('m',390,'dark')]:
    pg=b.new_page(viewport={'width':w,'height':900},color_scheme=cs)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-live-rooms-build.html');pg.wait_for_timeout(700)
    print(name,errs,pg.evaluate('document.documentElement.scrollWidth'),pg.evaluate('document.body.scrollHeight'),pg.evaluate('document.getElementById("pt").value.length'))
    pg.screenshot(path=f'lr_{name}.png',full_page=True)
  pg.click('#tabShell'); print(pg.evaluate('document.getElementById("pt").value.slice(0,160)'))
  b.close()
