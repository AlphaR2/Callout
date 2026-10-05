import os, re
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_2000x722'), viewport={'width':2000,'height':722}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=ctx.pages[0]
  errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(1000)
  pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1200)
  sc=pg.get_by_role('dialog', name='Take your seat')
  def step(n): sc.get_by_role('navigation').get_by_role('button', name=re.compile(n)).click(); pg.wait_for_timeout(700)
  def say(t): print(t, '::', sc.inner_text().split('Ready',1)[-1][:230].replace('\n',' | '))
  step('Photo')
  with pg.expect_file_chooser() as fc: sc.get_by_role('button', name=re.compile('UPLOAD A PHOTO', re.I)).click()
  fc.value.set_files('face.png'); pg.wait_for_timeout(2500); say('photo'); pg.screenshot(path='shots/s_photo.png')
  step('Camera'); sc.get_by_role('button', name=re.compile('TEST MY CAMERA', re.I)).click(); pg.wait_for_timeout(5000); say('camera'); pg.screenshot(path='shots/s_cam.png')
  step('Microphone'); sc.get_by_role('button', name=re.compile('TEST MY MIC', re.I)).click(); pg.wait_for_timeout(7000); say('mic'); pg.screenshot(path='shots/s_mic.png')
  step('Rules'); boxes=sc.get_by_role('checkbox').all(); print('rules checkboxes', len(boxes))
  for b in boxes:
    if not b.is_checked(): b.check()
  sc.get_by_role('button', name=re.compile('^I AGREE', re.I)).click(); pg.wait_for_timeout(800); say('rules'); pg.screenshot(path='shots/s_rules.png')
  step('Account'); a=sc.get_by_role('button', name=re.compile('OPEN MY CONTEST ACCOUNT', re.I))
  if a.count(): a.click(); pg.wait_for_timeout(2000)
  say('account'); pg.screenshot(path='shots/s_acct.png')
  step('Ready'); say('ready'); pg.screenshot(path='shots/s_ready.png')
  labels=[b.inner_text().strip()[:40] for b in sc.get_by_role('button').all() if b.is_visible()]; print('buttons', labels[9:])
  go=[l for l in labels if re.search('SEAT|READY|GO LIVE|DOORS', l.upper()) and not l.endswith('→ ') ]
  print('forward', go)
  if go: sc.get_by_role('button', name=go[-1], exact=True).last.click(); pg.wait_for_timeout(2500)
  pg.screenshot(path='shots/s_after_ready.png')
  vis=[d.get_attribute('aria-label') or d.inner_text()[:40] for d in pg.get_by_role('dialog').all() if d.is_visible()]; print('dialogs open', vis)
  bell=pg.locator('#v7Doors'); print('bell bar:', bell.inner_text().replace('\n',' | ')[:300] if bell.is_visible() else 'hidden')
  print('errors', errs)
