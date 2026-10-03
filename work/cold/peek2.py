import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(600)
  d=pg.get_by_role('dialog', name='New contest')
  d.get_by_role('textbox', name='Name').fill('Saturday Session'); d.get_by_role('option', name='Paper').click(); pg.wait_for_timeout(400)
  d.get_by_role('button', name='Create the room').click(); pg.wait_for_timeout(1200)
  print(pg.locator('#r7Sheet').aria_snapshot()[:3500])
