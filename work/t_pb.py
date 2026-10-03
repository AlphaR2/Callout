from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); 
    for w,h,n in [(1280,900,'d'),(390,844,'m')]:
        pg=b.new_page(viewport={'width':w,'height':h}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-campaign-playbook.html'); pg.wait_for_timeout(800)
        pg.evaluate("()=>document.getElementById('receipt').scrollIntoView()"); pg.wait_for_timeout(300); pg.screenshot(path='pb_%s.png'%n)
        print(n, pg.evaluate("()=>[document.documentElement.scrollWidth>innerWidth, document.getElementById('rToday').textContent, document.getElementById('rKeep').textContent, document.getElementById('oHead').textContent]"), errs)
    b.close()
