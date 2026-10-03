import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(800)
  print(pg.locator('#r7Sheet').aria_snapshot()[:3000])
