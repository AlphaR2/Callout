import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(); pg=b.new_page(viewport={'width':2000,'height':722})
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(2000)
  print(pg.evaluate("""()=>{ const s=document.getElementById('shContests'), p=s.querySelector('.pane'), r=p.getBoundingClientRect(), cs=getComputedStyle(s), cp=getComputedStyle(p); return { cls: s.className, sheetVis: cs.visibility, sheetDisp: cs.display, sheetOp: cs.opacity, inert: s.inert, ariaHidden: s.getAttribute('aria-hidden'), rect: [r.x, r.y, r.width, r.height], tf: cp.transform, pe: cs.pointerEvents } }"""))
  print(pg.evaluate("""()=>[...document.querySelectorAll('.sheet')].map(s=>{ const r=s.querySelector('.pane')&&s.querySelector('.pane').getBoundingClientRect(); return s.id+' '+getComputedStyle(s).visibility+' '+(r?Math.round(r.y)+'/'+Math.round(r.height):'') })"""))
