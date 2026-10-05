import os, re, sys
sys.argv=['x','2000','722']
from playwright.sync_api import sync_playwright
import golive
from lay_check import LAYOUT
W,H=2000,722
Q="""()=>{ const lc=document.querySelector('.lcol'); return { lc: [lc.clientHeight, lc.scrollHeight], kids: [...lc.children].filter(e=>e.getClientRects().length).map(e=>(e.id||e.className)+':'+Math.round(e.getBoundingClientRect().top)+'+'+Math.round(e.getBoundingClientRect().height)), mon: document.getElementById('pdMon').style.width, layout: document.body.dataset.layout } }"""
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_2000x722'), viewport={'width':W,'height':H}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=ctx.pages[0]
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
  print('open', pg.evaluate(Q))
  pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(800); pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Close').click(); pg.wait_for_timeout(1200)
  print('room', pg.evaluate(Q))
  pg.locator('[data-lay=newc]').click(); pg.wait_for_timeout(800); pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1200)
  sc=pg.get_by_role('dialog', name='Take your seat')
  if sc.is_visible(): golive.run(pg, sc, 'shots/dbg_'); sc.get_by_role('button', name='TAKE MY SEAT').click(); pg.wait_for_timeout(2000)
  hold=pg.get_by_role('button', name=re.compile('Hold to go live'))
  pg.screenshot(path='shots/dbg_golive.png'); print('hold visible', hold.count() and hold.first.is_visible())
  if hold.count() and hold.first.is_visible():
    bb=hold.first.bounding_box();
    pg.mouse.move(bb['x']+5,bb['y']+5); pg.mouse.down(); pg.wait_for_timeout(2600); pg.mouse.up(); pg.wait_for_timeout(2500)
  print('doors', pg.evaluate(Q))
  pg.locator('#v7Doors').get_by_role('button', name='Ring the bell').click(); pg.wait_for_timeout(6000)
  print('bell', pg.evaluate(Q))
  pg.set_viewport_size({'width':W,'height':H-1}); pg.wait_for_timeout(800); pg.set_viewport_size({'width':W,'height':H}); pg.wait_for_timeout(1200)
  print('after resize', pg.evaluate(Q))
