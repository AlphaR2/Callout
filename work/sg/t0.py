from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000})
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    names=['UI','CONTEST','FIELD','OV','ENGINE','PROGRAM','standingsLive','ovCs','ovRoundLabel','fmtLeft','contestSchedule','SP','M','camStream','compDraw','HOSTPLAY','DOORS7','GL','YOU','ME','ovLower','COMP','REC','SEATS','rows']
    print(pg.evaluate("(ns)=>ns.map(n=>{ try { return n+':'+ (typeof eval(n)); } catch(e){ return n+':ERR '+e.message.slice(0,40);} })", names))
    print(pg.evaluate("()=>Object.keys(window.__V7||{})"))
    print(pg.evaluate("()=>Object.keys((window.__V7||{}).hp||{})"))
    print(pg.evaluate("()=>Object.keys(window.__V3||{})"))
    b.close()
