from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); pg.goto('file://'+S+'base_v6.html#producer'); pg.wait_for_timeout(3500)
    print(pg.evaluate("""()=>{ const r={}; for (const n of ['CONTEST','V6FACE','FLOOR','CANVAS','GL','UI','toast','SEAT','ED','PED','ContestStore','__V3','FIELD','TIME']) { try { r[n]=typeof eval(n); } catch(e){ r[n]='ERR '+e.message; } } r.hot=!!document.getElementById('hotzone'); r.sc=!!document.getElementById('stageCards'); r.pd=!!document.getElementById('pd'); const hz=document.getElementById('hotzone'); if(hz){const b=hz.getBoundingClientRect(); r.hz=[b.x,b.y,b.width,b.height].map(Math.round);} r.glopen=typeof GL!=='undefined'&&GL?Object.keys(GL).slice(0,12):null; return r; }"""))
    b.close()
