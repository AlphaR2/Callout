from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
  b=pw.chromium.launch(); pg=b.new_page(viewport={'width':1100,'height':900}); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
  pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-overlay-sequencing.html'); pg.wait_for_timeout(1200)
  pg.evaluate("document.querySelectorAll('#msStudies details').forEach(d=>d.open=true)"); pg.wait_for_timeout(600)
  pl=pg.query_selector_all('#msStudies .ms-player'); print('players',len(pl))
  times={0:[0.3,0.9,1.5],1:[0.5,0.8,1.6],2:[0.5,1.3,3.3,4.15],3:[0.4,0.8,1.3],4:[0.5,1.0,1.6,3.5],5:[0.5,0.72,1.2]}
  for i,p in enumerate(pl):
    for t in times[i]:
      pg.evaluate(f"(()=>{{const r=document.querySelectorAll('#msStudies .ms-player input')[{i}]; r.value={t}; r.dispatchEvent(new Event('input'));}})()")
      pg.wait_for_timeout(60); p.screenshot(path=f'p{i}_{t}.png')
  pg.evaluate("document.getElementById('motion').scrollIntoView()"); pg.wait_for_timeout(200)
  pg.screenshot(path='sec_top.png')
  el=pg.query_selector('#msBoard'); el.scroll_into_view_if_needed(); pg.wait_for_timeout(100); pg.screenshot(path='board.png')
  # phone width
  pg.set_viewport_size({'width':400,'height':800}); pg.wait_for_timeout(300)
  over=pg.evaluate("document.documentElement.scrollWidth"); print('scrollWidth@400',over)
  pg.query_selector_all('#msStudies .ms-player')[0].screenshot(path='phone_p0.png')
  print('errs',errs); b.close()
