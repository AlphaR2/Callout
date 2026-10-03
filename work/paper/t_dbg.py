import os
from playwright.sync_api import sync_playwright
F='file://'+os.path.abspath('earnduel-paper-lab.html')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1360,'height':900}); pg.goto(F); pg.wait_for_timeout(9500)
    print(pg.evaluate("""(()=>{ const c=PAPERLAB.E.markets.SOL.candles; const el=document.querySelector('.pp-cv'); return {n:c.length, first:c[0], last:c[c.length-1], cvh:el.clientHeight, cvw:el.clientWidth, canv:el.querySelectorAll('canvas').length, lwc: typeof LightweightCharts} })()"""))
    pg.evaluate("window.__e=[]; const o=console.error; ")
    print(pg.evaluate("""(()=>{ try{ const ch=LightweightCharts.createChart(document.body,{width:300,height:200}); const s=ch.addCandlestickSeries(); const c=PAPERLAB.E.markets.SOL.candles; s.setData(c.map(x=>({time:Math.floor(x.t/1000),open:x.o,high:x.h,low:x.l,close:x.c}))); return 'ok '+s.data().length }catch(e){return 'ERR '+e.message} })()"""))
