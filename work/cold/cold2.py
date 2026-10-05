# A returning host: one browser profile kept between two opens of the file. Only clicks and keys a person would use.
import sys, shutil, os
from playwright.sync_api import sync_playwright
W,H = int(sys.argv[1]), int(sys.argv[2]); PROF=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/cold_profile'); shutil.rmtree(PROF, ignore_errors=True)
F='file://'+os.path.abspath('perch-producer-v7.html')
ST="""()=>({ home: !!document.querySelector('#v7Home:not([hidden])'), cls: document.body.className.includes('v7-fresh'),
  name: window.__V7.contest().name, play: window.__V7.contest().play, size: window.__V7.contest().size, id: window.__V7.contest().id,
  key: (document.querySelector('[data-lay=newc] span')||{}).textContent, newc: localStorage.getItem('ed.newc.v1') })"""
def run(n, act):
  with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(PROF, viewport={'width':W,'height':H}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    pg=ctx.pages[0] if ctx.pages else ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(F); 
    for t in [500,1500,4000]:
      pg.wait_for_timeout(t if t==500 else 1000 if t==1500 else 2500); print(n, t, pg.evaluate(ST))
    pg.screenshot(path=f'c2_{n}_open.png'); act(pg); print(n,'errors',errs[:5]); ctx.close()
def first(pg):
  pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(600)
  pg.fill('#r7Name', 'Thursday Open'); pg.wait_for_timeout(300)
  pg.focus('[data-drum=turn]'); 
  for i in range(3):
    if pg.evaluate("()=>window.__V7.contest().play")=='paper': break
    pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300)
  print('format picked', pg.evaluate("()=>window.__V7.contest().play"))
  pg.screenshot(path='c2_1_sheet.png')
  pg.click('[data-r7="create"]'); pg.wait_for_timeout(1000); pg.screenshot(path='c2_1_created.png')
  print('after create', pg.evaluate(ST))
run(1, first)
run(2, lambda pg: None)
