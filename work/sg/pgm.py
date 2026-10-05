from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000}); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    print(pg.evaluate("()=>{ const els=[...document.querySelectorAll('body *')].filter(e=>/^PGM/.test((e.textContent||'').trim()) && e.children.length<4); return els.slice(0,3).map(e=>e.tagName+'#'+e.id+'.'+e.className+' z='+getComputedStyle(e).zIndex+' parent='+e.parentElement.id) }"))
    b.close()
