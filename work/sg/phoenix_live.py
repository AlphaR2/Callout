# Item 2 · is Paper on the real Phoenix feed from this Mac? Reads state only.
import json, time, urllib.request
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
ws_log=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    # R297: Paper starts synthetic; live Phoenix is the host's explicit choice, remembered in the browser
    pg.add_init_script("try { localStorage.setItem('ed.paper.src', 'phoenix') } catch (e) {}")
    def on_ws(ws):
        rec={'url':ws.url,'recv':0,'sent':0,'first':None}
        ws_log.append(rec)
        ws.on('framereceived', lambda f: (rec.__setitem__('recv',rec['recv']+1), rec.__setitem__('first', rec['first'] or (f if isinstance(f,str) else str(f))[:300])))
        ws.on('framesent', lambda f: rec.__setitem__('sent',rec['sent']+1))
        ws.on('close', lambda w: rec.__setitem__('closed',True))
    pg.on('websocket', on_ws)
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('paper')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Feed probe', roundMin: 30, breakMin: 0, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for i in range(6):
        pg.wait_for_timeout(5000)
        st=pg.evaluate("()=>{ const H=PAPERV7._S.H; if(!H) return null; const s=H.snapshot(true); const f=s.feed||{}; const m=(s.markets||{})['SOL']||(s.markets||[]).find?.(x=>x.sym==='SOL'); return {source:f.source,label:f.label,state:f.state,msgs:f.msgs,books:f.books,trades:f.trades,age:f.lastAt?Date.now()-f.lastAt:null,fellBack:f.fellBack,why:f.fallbackWhy,check:f.check, keys:Object.keys(s)} }")
        print(i, json.dumps(st)[:600])
    mk=pg.evaluate("()=>{ const s=PAPERV7._S.H.snapshot(true); return JSON.stringify(s.markets).slice(0,600) }")
    print('markets:', mk)
    print('preflight:', pg.evaluate("()=>PAPERV7.preflight().tx"))
    print('ws:', json.dumps(ws_log)[:1200])
    print('errors', errs[:4]); b.close()
