from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3500)
    print(pg.evaluate("""()=>{ const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); document.body.appendChild(svg); svg.style.cssText='width:1280px;height:720px;position:fixed;left:-3000px'; const f=__SG.field(); const out=[]; for (const t of [__SG.ui().t, __SG.ui().t+600000]) { const s=f[0]; __SG.ui().t=t; let v=null; try{ v=__SG.seatScreen(svg,s);}catch(e){ out.push(String(e)); } out.push([t, svg.innerHTML.length, v && v.st && [v.st.lo, v.st.hi]]); } return out; }"""))
    b.close()
