# R300 · PASSES TRAVEL (Live Rooms P1). Two people, two brand-new browser profiles, over http with the room API:
# the host makes a room and sends a pass; the guest opens the pass link in their own browser, sees the real room and
# takes the seat; the host's console shows the pass Joined without anyone touching it.
# Starts its own server (scripts/dev.mjs) unless ED_BASE points at one, e.g. a preview deploy:  python travel.py [W H]
# Only on-screen labels drive the flow; bridges only read.
import sys, os, shutil, re
from playwright.sync_api import sync_playwright
import subprocess, socket, time, atexit
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix()
if os.environ.get('ED_BASE'):
    BASE = os.environ['ED_BASE']
    if os.environ.get('ED_PASS'): PASS = os.environ['ED_PASS']
else:  # the test runs its own private server (the release-shaped dev server, test build) and stops it at the end
    def free():
        s = socket.socket(); s.bind(('127.0.0.1', 0)); n = s.getsockname()[1]; s.close(); return n
    PORT, PPORT = free(), free()
    SRV = subprocess.Popen(['node', ROOT + '/scripts/dev.mjs', str(PORT), '--test-build', '--pass-port=%d' % PPORT, '--protect'], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    atexit.register(SRV.terminate); BASE = 'http://127.0.0.1:%d' % PORT; PASS = 'http://127.0.0.1:%d' % PPORT
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
        except OSError: time.sleep(0.2)
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1440, 900)
TMP = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/'
OUT = 'shots/travel_%dx%d_' % (W, H); os.makedirs('shots', exist_ok=True)
fails, notes = [], []
def check(ok, what): (notes if ok else fails).append(('ok   ' if ok else 'FAIL ') + what)
with sync_playwright() as p:
    args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
    for d in ('travel_host', 'travel_guest'): shutil.rmtree(TMP + d, ignore_errors=True)
    hctx = p.chromium.launch_persistent_context(TMP + 'travel_host', viewport={'width': W, 'height': H}, args=args)
    gctx = p.chromium.launch_persistent_context(TMP + 'travel_guest', viewport={'width': 390, 'height': 844}, args=args)
    hp = hctx.pages[0]; gp = gctx.pages[0]; errs = []
    for pg, who in ((hp, 'host'), (gp, 'guest')): pg.on('pageerror', lambda e, who=who: errs.append(who + ': ' + str(e)[:160]))
    if os.environ.get('ED_BYPASS'):  # a real protected preview: sign in once by cookie, as the founder is; the app's own requests then rely on that cookie alone
        hp.goto(BASE + '/?x-vercel-protection-bypass=' + os.environ['ED_BYPASS'] + '&x-vercel-set-bypass-cookie=true'); hp.wait_for_timeout(1500)
    elif 'PASS' in globals(): hp.goto(BASE + '/__login')  # the console sits behind sign-in, like the Vercel preview (R302)
    hp.goto(BASE + '/'); hp.wait_for_timeout(2500)
    hp.get_by_role('button', name='New contest').first.click(); hp.wait_for_timeout(800)
    dlg = hp.get_by_role('dialog', name='New contest')
    dlg.get_by_role('textbox', name='Name').fill('Saturday Session'); dlg.get_by_role('option', name='Paper').click()
    dlg.get_by_role('listbox', name='FIELD').get_by_role('option', name='4').click(); hp.wait_for_timeout(300)
    dlg.get_by_role('button', name='Create the room').click(); hp.wait_for_timeout(4000)
    st = hp.evaluate("()=>({ s: ROOMNET7.state, last: ROOMNET7.last, net: (ROOM7.cur()||{}).net ? 1 : 0 })"); print('   room service:', st)
    check(st['net'] == 1, 'the room reaches the room service within 4 s of Create the room')
    dlg.get_by_role('textbox', name='Invitee name (required)').fill('Maya Chen'); hp.wait_for_timeout(500)
    dlg.get_by_role('button', name='Send pass').click(); hp.wait_for_timeout(4000)
    cp = dlg.get_by_role('button', name='Copy pass link').first; link = cp.get_attribute('data-u') or ''
    print('   pass link:', re.sub(r'pass=[^&]+', 'pass=…', link))
    check(re.search(r'#contest=rm_[0-9a-z]+&role=seat&pass=[A-Za-z0-9_-]{32}$', link) is not None, 'the pass link carries the service’s room id and token')
    if 'PASS' in globals(): check(link.startswith(PASS + '/#'), 'the pass link opens on the public pass site, not the host’s console (R301)')
    hp.screenshot(path=OUT + '01_host_sent.png')
    if 'PASS' in globals():
        gp.goto(PASS + '/'); gp.wait_for_timeout(2500); gp.screenshot(path=OUT + '01b_pass_site_home.png'); th = gp.locator('#v7PassHold').inner_text() if gp.locator('#v7PassHold').count() else ''
        check('This address opens boarding passes' in th and not gp.get_by_role('button', name='New contest').is_visible(), 'the pass site without a pass shows only that it opens passes, no console (R301)')
    gp.goto(link); gp.wait_for_timeout(3500); gp.screenshot(path=OUT + '02_guest_pass.png')
    t = gp.locator('#v7PassHold').inner_text() if gp.locator('#v7PassHold').count() else ''
    check('You’re invited to Saturday Session' in t, 'the guest’s own browser shows the real room: “You’re invited to Saturday Session”')
    check('Paper · 4 traders' in t and 'Thursday Open' not in t, 'it shows the room’s format and size, nothing invented')
    gp.get_by_role('button', name='Take my seat').click(); gp.wait_for_timeout(2500); gp.screenshot(path=OUT + '03_guest_seated.png')
    t = gp.locator('#v7PassHold').inner_text()
    check(re.search(r'You’re in · seat C-0\d', t) is not None, 'Take my seat seats the guest: “You’re in · seat C-0n”')
    gp.reload(); gp.wait_for_timeout(3500); t = gp.locator('#v7PassHold').inner_text()
    check(re.search(r'You’re in · seat C-0\d', t) is not None, 'after a reload the guest is still seated (the service remembers)')
    hp.wait_for_timeout(4000); hp.screenshot(path=OUT + '04_host_joined.png')
    row = dlg.inner_text()
    status = hp.evaluate("()=>{ const r = ROOM7.cur(); return r.passes.map(p => p.name + ':' + p.status + ':' + (p.history[p.history.length-1].sim ? 'sim' : 'real')); }"); print('   host sees:', status)
    check(any(s.startswith('Maya Chen:joined:real') for s in status), 'the host’s console shows Maya Chen Joined, from the other browser, not simulated')
    check('JOINED 2 OF 4' in row.upper() or 'JOINED 2 / 4' in row.upper() or '2 OF 4' in row.upper(), 'the room reads joined 2 of 4 (the host and Maya)')
    check(not errs, 'no page errors ' + (str(errs[:3]) if errs else ''))
    hctx.close(); gctx.close()
print('\n'.join(notes + fails)); print('RESULT travel %dx%d: %d ok, %d FAIL' % (W, H, len(notes), len(fails)))
