# Go live as a person: from the room sheet, through the seat check (doing each check that is not done yet), into the doors, then the bell.
import os, re, sys
from playwright.sync_api import sync_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]); PROF=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_%dx%d')%(W,H)
TEXTS = []
def run(pg, sc, tag):
  def btn(rx): b=sc.get_by_role('button', name=re.compile(rx, re.I)); return b.first if b.count() and b.first.is_visible() else None
  def step(n): sc.get_by_role('navigation').get_by_role('button', name=re.compile(n)).click(); pg.wait_for_timeout(700); TEXTS.append(sc.inner_text())
  pg.wait_for_timeout(800)
  if not sc.is_visible() or not sc.get_by_role('navigation').count():
    print('   seat check: not shown (a returning host whose checks are done)'); pg.screenshot(path=tag+'s_skip.png'); return
  b=btn('^Email');  b and (b.click(), pg.wait_for_timeout(900))
  step('Photo'); b=btn('UPLOAD A PHOTO')
  if b:
    with pg.expect_file_chooser() as fc: b.click()
    fc.value.set_files('face.png'); pg.wait_for_timeout(2500)
  step('Camera'); b=btn('TEST MY CAMERA'); b and (b.click(), pg.wait_for_timeout(5000))
  step('Microphone'); b=btn('TEST MY MIC'); b and (b.click(), pg.wait_for_timeout(7000))
  step('Rules')
  for c in sc.get_by_role('checkbox').all():
    if not c.is_checked(): c.check()
  b=btn('^I AGREE'); b and (b.click(), pg.wait_for_timeout(800))
  step('Account'); b=btn('OPEN MY (CONTEST|PAPER) ACCOUNT'); b and (b.click(), pg.wait_for_timeout(2000)); pg.screenshot(path=tag+'s_acct.png')
  step('Ready'); pg.screenshot(path=tag+'s_ready.png')
  labels=[x.inner_text().strip() for x in sc.get_by_role('button').all() if x.is_visible()]
  print('   ready screen buttons:', [l[:40] for l in labels[9:]])
  return labels
if __name__=='__main__':
  with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(PROF, viewport={'width':W,'height':H}, args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); pg=ctx.pages[0]
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='Resume').click(); pg.wait_for_timeout(1000)
    pg.get_by_role('dialog', name='New contest').get_by_role('navigation', name='Contest steps').get_by_role('button', name=re.compile('Go live')).click(); pg.wait_for_timeout(700)  # R403
    pg.get_by_role('dialog', name='New contest').get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1200)
    sc=pg.get_by_role('dialog', name='Take your seat'); run(pg, sc, 'shots/gl_')
    print('   ready text:', sc.inner_text().split('Ready',1)[-1][:500].replace('\n',' | '))
    print('errors', errs)
def bell_walk(pg, tag, check):
    from lay_check import LAYOUT
    sc=pg.get_by_role('dialog', name='Take your seat')
    if sc.is_visible(): sc.get_by_role('button', name='TAKE MY SEAT').click(); pg.wait_for_timeout(2500)
    else: print('   no seat check to finish (a returning host): straight to the doors')
    pg.screenshot(path=tag+'07a_after_seat.png')
    hold = pg.get_by_role('button', name=re.compile('Hold to go live', re.I))
    if hold.count() and hold.first.is_visible():
        print('   the setup sheet asks to hold to go live:', hold.first.inner_text().replace('\n',' ')[:80])
        check(hold.first.get_attribute('aria-disabled') != 'true' and not hold.first.is_disabled(), 'Hold to go live is available with seats still open (R290)')
        hold.first.scroll_into_view_if_needed(); pg.wait_for_timeout(400)  # on a phone it sits below the fold; a person scrolls to it
        bb = hold.first.bounding_box(); pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] + bb['height']/2); pg.mouse.down(); pg.wait_for_timeout(2600); pg.mouse.up(); pg.wait_for_timeout(2500)
    pg.screenshot(path=tag+'07_doors.png')
    vis=[d.get_attribute('aria-label') or (d.inner_text()[:30]) for d in pg.get_by_role('dialog').all() if d.is_visible()]
    check(not vis, 'after Take my seat no sheet is left open over the console ' + (str(vis) if vis else ''))
    bar=pg.locator('#v7Doors'); txt=bar.inner_text().replace('\n',' | ') if bar.is_visible() else ''
    print('   bell bar:', txt[:260]); check(bar.is_visible() and 'Ring the bell' in txt, 'the doors are open and the bell bar offers Ring the bell')
    L=pg.evaluate(LAYOUT); check(not L['over'] and not L['off'], 'doors open: nothing covers anything, all on screen ' + str(L['over'] + L['off'])); 
    if L['centre'] is not None: check(abs(L['centre'])<=24, 'doors open: stage centred (%d)'%L['centre'])
    rb=bar.get_by_role('button', name='Ring the bell')
    if 'not in yet' in txt: check(rb.get_attribute('aria-disabled')=='true' and bar.get_by_role('button', name='Ring anyway').count()==1, 'with a pass not in yet, the bell asks for Ring anyway (R292)')
    if rb.get_attribute('aria-disabled')=='true':
        f=bar.get_by_role('button', name='Ring anyway'); print('   bell not armed; the bar offers:', [x.inner_text() for x in bar.get_by_role('button').all()]); f.click() if f.count() else None
    else: rb.click()
    pg.wait_for_timeout(3000); pg.screenshot(path=tag+'08_bell.png')
    pg.wait_for_timeout(9000); pg.screenshot(path=tag+'09_bell12s.png')
    pg.wait_for_timeout(8000); pg.screenshot(path=tag+'10_round.png')
    names=pg.evaluate("()=>window.__V7.field().map(s=>s.name||'You')"); print('   seats on air:', names); check('Maya Chen' in names or 'Ben Ruiz' in names, 'a rehearsed pass is seated under the pass holder’s name (R293)'); check('Chen Wei' not in names, 'no stand-in name shows for a pass holder')
    st=pg.evaluate("()=>({ field: window.__V7.contest().size, started: window.__V7.contest().startedAt !== null, live: window.__V7.ui().live, seg: (document.getElementById('pdTlMid')||{}).textContent, st: (document.getElementById('pdTlSt')||{}).textContent })")
    print('   after bell:', st); check(st['started'] and st['live'], 'the bell starts the show on air')
    L=pg.evaluate(LAYOUT); check(not L['over'] and not L['off'], 'after the bell: nothing covers anything, all on screen ' + str(L['over'] + L['off']))
