import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_2000x722'), viewport={'width':2000,'height':722}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=ctx.pages[0]
  errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(1000)
  d=pg.get_by_role('dialog', name='New contest'); d.get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1500)
  pg.screenshot(path='shots/peek3_a.png')
  for dl in pg.get_by_role('dialog').all():
    if dl.is_visible(): print('DIALOG', dl.aria_snapshot()[:2500])
  print('errors', errs)
