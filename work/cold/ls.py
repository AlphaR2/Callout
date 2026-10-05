import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/cold_profile'), viewport={'width':1600,'height':900}); pg=ctx.pages[0]
  pg.goto('file://'+os.path.abspath('cold/perch-producer-v7.html')); pg.wait_for_timeout(2500)
  print(pg.evaluate("()=>{ const o={}; for (const k of Object.keys(localStorage)) o[k]=localStorage.getItem(k).slice(0,300); return o }"))
  print(pg.evaluate("()=>document.getElementById('pdPgmH').outerHTML.slice(0,600)"), pg.evaluate("()=>getComputedStyle(document.getElementById('pdPgmH')).display"))
  ctx.close()
