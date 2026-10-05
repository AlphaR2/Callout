import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_390x844'), viewport={'width':390,'height':844}); pg=ctx.pages[0]
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(800); pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Close').click(); pg.wait_for_timeout(1200)
  print(pg.evaluate("""()=>{ const lc=document.querySelector('.lcol'); return { layout: document.body.dataset.layout, cls: document.body.className, kids: lc ? [...lc.children].filter(e=>e.getClientRects().length).map(e=>(e.id||e.className)+':'+Math.round(e.getBoundingClientRect().top)+'+'+Math.round(e.getBoundingClientRect().height)) : null, desk: (()=>{ const d=document.getElementById('ppDesk'); return d ? d.parentElement.id+' '+JSON.stringify(d.getBoundingClientRect()) : null })() } }"""))
  ctx.close()
