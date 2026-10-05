import os, re
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_2000x722'), viewport={'width':2000,'height':722}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=ctx.pages[0]
  errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(1000)
  pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1200)
  sc=pg.get_by_role('dialog', name='Take your seat')
  e=sc.get_by_role('button', name=re.compile('^Email'))
  if e.count() and e.first.is_visible(): e.first.click(); pg.wait_for_timeout(900)
  for i in range(12):
    if not sc.is_visible(): print('seat check closed'); break
    body=sc.inner_text().split('Ready',1)[-1][:260].replace('\n',' | ')
    labels=[]; 
    for b in sc.get_by_role('button').all():
      try:
        if b.is_visible(): labels.append(b.inner_text(timeout=500).replace('\n',' ').strip()[:40])
      except Exception: pass
    print(i, body); print('   buttons:', labels[9:])
    pg.screenshot(path=f'shots/seat_{i}.png')
    nxt=[l for l in labels if re.match(r'(NEXT|DONE|I’M READY|I.M READY|TAKE MY SEAT|READY|GO LIVE|OPEN THE DOORS|CONTINUE|AGREE|I AGREE)', l.upper())]
    if not nxt: print('   (no forward button)'); break
    print('   click', nxt[-1]); sc.get_by_role('button', name=nxt[-1], exact=True).last.click(); pg.wait_for_timeout(1300)
  pg.wait_for_timeout(1500); pg.screenshot(path='shots/seat_after.png'); print('errors', errs)
