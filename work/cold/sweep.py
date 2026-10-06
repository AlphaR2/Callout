# FULL UI SWEEP (teammate line). One host, a brand-new profile, the shipped file, on-screen labels only (state is read to
# LOG what the screen shows, never to drive it). It walks the whole show and screenshots every screen on the way, so a
# person can look at each one:
#   start · quick start · new contest · passes · go live summary · seat check (each step) · doors · rail modals ·
#   director tabs · settings · paper terminal · the bell · rounds · break · result · end the show · the take ·
#   the watch page (viewer tab) · an Open Floor room · a Venues room
# Each phase is fenced: a failure is logged and the walk goes on. Pace: the Director's "Rehearsal 20×" (a person can
# press it) so a 46-minute show runs in about 3 minutes.
# Usage: python3 sweep.py W H   → shots/sweep_WxH_NNN_<what>.png, and a log of what each screen said.
import sys, os, re, shutil, time, traceback
from playwright.sync_api import sync_playwright
W, H = int(sys.argv[1]), int(sys.argv[2])
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix()
PROF = ROOT + '/.tmp/sweep_profile_%dx%d' % (W, H); shutil.rmtree(PROF, ignore_errors=True)
F = 'file://' + os.path.abspath('perch-producer-v7.html'); os.makedirs('shots', exist_ok=True)
for f in os.listdir('shots'):
    if f.startswith('sweep_%dx%d_' % (W, H)): os.remove(os.path.join('shots', f))
N = [0]; LOG = []; ERR = []
def shot(pg, what):
    N[0] += 1; p = 'shots/sweep_%dx%d_%03d_%s.png' % (W, H, N[0], re.sub(r'[^a-z0-9]+', '-', what.lower()).strip('-')); pg.screenshot(path=p); LOG.append('  [shot] ' + p)
def log(*a): s = ' '.join(str(x) for x in a); LOG.append(s); print(s, flush=True)
def phase(name, fn):
    log('== ' + name)
    try: fn()
    except Exception as e:
        tb = [l for l in traceback.format_exc().split('\n') if 'sweep.py' in l or 'waiting for' in l]
        log('   PHASE FAILED:', name, '·', str(e).split('\n')[0][:200], '·', ' / '.join(x.strip()[:160] for x in tb[-3:])); ERR.append(name); shot(pg, 'failed ' + name)
def dialogs(pg): return [d.get_attribute('aria-label') or d.inner_text()[:24].replace('\n', ' ') for d in pg.get_by_role('dialog').all() if d.is_visible()]
def rail(pg, k):
    b = pg.locator('#v7Rail').get_by_role('button', name=re.compile('^' + k)); b.first.click(timeout=4000); pg.wait_for_timeout(700)
def esc(pg): pg.keyboard.press('Escape'); pg.wait_for_timeout(450)

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(PROF, viewport={'width': W, 'height': H}, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'], accept_downloads=True)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append('pageerror: ' + str(e)[:200]))
    pg.on('console', lambda m: ERR.append('console.error: ' + m.text[:200]) if m.type == 'error' else None)
    pg.goto(F); pg.wait_for_timeout(1800)
    S = {}

    def start():
        shot(pg, 'start'); rail(pg, 'Quick start'); shot(pg, 'quick start'); esc(pg)
        pg.get_by_text('Have a pass or watch link?').click(); pg.wait_for_timeout(300); shot(pg, 'start link fold'); pg.get_by_text('Have a pass or watch link?').click()
    phase('start screen', start)

    def newc():
        pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(800)
        d = pg.get_by_role('dialog', name='New contest'); S['d'] = d; shot(pg, 'new contest empty')
        d.get_by_role('listbox', name='FORMAT').get_by_role('option', name='Paper').click(); pg.wait_for_timeout(300)
        f = d.get_by_role('listbox', name='FIELD'); f.focus(); pg.keyboard.press('Home'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(400)
        d.get_by_role('textbox', name='Name').fill('Sweep Night'); d.get_by_role('radio', name='At a time').click(); pg.wait_for_timeout(300); shot(pg, 'new contest at a time')
        d.get_by_role('radio', name='Now').click(); d.get_by_role('textbox', name='Sponsorship').fill('Acme Exchange'); pg.wait_for_timeout(300); shot(pg, 'new contest filled')
        d.get_by_role('button', name='Create the room').click(); pg.wait_for_timeout(1000); shot(pg, 'passes empty')
    phase('new contest', newc)

    def passes():
        d = S['d']
        for nm, em in [('Maya Chen', 'maya@example.com'), ('Ben Ruiz', '')]:
            d.get_by_role('textbox', name='Invitee name (required)').fill(nm)
            if em: d.get_by_role('textbox', name='Contact (optional)').fill(em)
            d.get_by_role('button', name='Send pass').click(); pg.wait_for_timeout(900)
        shot(pg, 'passes two sent')
        for i in range(2):
            rj = d.get_by_role('button', name='Rehearse join')
            if rj.count(): rj.first.click(); pg.wait_for_timeout(1300)
        shot(pg, 'passes rehearsed'); log('   passes:', d.locator('.rm-count').inner_text().replace('\n', ' · '))
        d.get_by_role('button', name='Next: Go live →').click(); pg.wait_for_timeout(700); shot(pg, 'go live summary')
    phase('passes', passes)

    def seatcheck():
        d = S['d']; d.get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1300)
        sc = pg.get_by_role('dialog', name='Take your seat'); S['sc'] = sc; shot(pg, 'seat check sign in')
        def step(n): sc.get_by_role('navigation').get_by_role('button', name=re.compile(n)).click(); pg.wait_for_timeout(700)
        def btn(rx):
            b = sc.get_by_role('button', name=re.compile(rx, re.I)); return b.first if b.count() and b.first.is_visible() else None
        b = btn('^Email'); b and (b.click(), pg.wait_for_timeout(900)); shot(pg, 'seat check signed in')
        step('Photo'); b = btn('UPLOAD A PHOTO')
        if b:
            with pg.expect_file_chooser() as fc: b.click()
            fc.value.set_files('face.png'); pg.wait_for_timeout(2000)
        shot(pg, 'seat check photo')
        step('Camera'); b = btn('TEST MY CAMERA'); b and (b.click(), pg.wait_for_timeout(4000)); shot(pg, 'seat check camera')
        step('Microphone'); b = btn('TEST MY MIC'); b and (b.click(), pg.wait_for_timeout(6000)); shot(pg, 'seat check mic')
        step('Rules'); shot(pg, 'seat check rules')
        for c in sc.get_by_role('checkbox').all():
            if not c.is_checked(): c.check()
        b = btn('^I AGREE'); b and (b.click(), pg.wait_for_timeout(700))
        step('Account'); b = btn('OPEN MY (CONTEST|PAPER) ACCOUNT'); b and (b.click(), pg.wait_for_timeout(1800)); shot(pg, 'seat check account')
        step('Ready'); shot(pg, 'seat check ready')
        sc.get_by_role('button', name='TAKE MY SEAT').click(); pg.wait_for_timeout(2500)
        hold = pg.get_by_role('button', name=re.compile('Hold to go live', re.I))
        if hold.count() and hold.first.is_visible():
            log('   FINDING: a second go-live step (Hold to go live) after the seat check'); shot(pg, 'hold to go live')
            bb = hold.first.bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(2600); pg.mouse.up(); pg.wait_for_timeout(2500)
        shot(pg, 'doors open'); log('   dialogs after seat:', dialogs(pg), '| live:', pg.evaluate("()=>__V7.ui().live"))
        bar = pg.locator('#v7Doors'); log('   bell bar:', bar.inner_text().replace('\n', ' | ')[:240] if bar.is_visible() else 'not visible')
    phase('seat check and go live', seatcheck)

    def modals():
        for k in ['Show', 'Watch', 'Seats', 'Director']:
            rail(pg, k); shot(pg, 'doors rail ' + k); esc(pg)
        rail(pg, 'Director'); tabs = pg.locator('#pdTabs').locator('button, [role=tab], a, [data-tab]')
        names = [t.inner_text().strip() for t in tabs.all() if t.is_visible() and t.inner_text().strip()]; log('   director tabs:', names)
        for i, nm in enumerate(names):
            try: pg.locator('#pdTabs').get_by_text(nm, exact=True).first.click(timeout=3000); pg.wait_for_timeout(500); shot(pg, 'director tab ' + nm)
            except Exception as e: log('   tab', nm, 'not clickable:', str(e).split('\n')[0][:120])
        pg.locator('#pdTabs').get_by_text('Director', exact=True).first.click(); pg.wait_for_timeout(400)
        pg.get_by_role('radio', name='Rehearsal 20×').click(); pg.wait_for_timeout(500); shot(pg, 'director pace 20x'); esc(pg)
        b = pg.locator('#pdDock').get_by_role('button', name=re.compile('Settings')); b.first.click(); pg.wait_for_timeout(700); shot(pg, 'dock settings'); esc(pg)
    phase('rail modals and director', modals)

    def terminal():
        rail(pg, 'Seats'); pg.get_by_role('button', name='Open my Paper terminal').click(); pg.wait_for_timeout(2500); shot(pg, 'paper terminal before bell')
        a = pg.get_by_role('button', name=re.compile('^(← Console|Arena)$'))
        if a.count(): a.first.click(); pg.wait_for_timeout(1500)
        else: esc(pg)
        shot(pg, 'back from terminal'); log('   dialogs:', dialogs(pg))
        if dialogs(pg): log('   FINDING: a modal is still open after the terminal'); esc(pg)
    phase('paper terminal (before the bell)', terminal)

    def bell():
        if dialogs(pg): esc(pg)
        bar = pg.locator('#v7Doors'); rb = bar.get_by_role('button', name='Ring the bell')
        if rb.count() and rb.get_attribute('aria-disabled') == 'true':
            f = bar.get_by_role('button', name='Ring anyway'); f.click() if f.count() else None
        elif rb.count(): rb.click()
        else:
            rail(pg, 'Show'); pg.get_by_role('button', name='Ring the bell').first.click()
        pg.wait_for_timeout(2500); shot(pg, 'bell countdown'); pg.wait_for_timeout(14000); shot(pg, 'round one starts')
    phase('the bell', bell)

    def watch():
        cid = pg.evaluate("()=>__V7.contest().id"); w = ctx.new_page(); w.goto(F + '#watch=' + cid); w.wait_for_timeout(300); shot(w, 'watch page 300ms'); w.wait_for_timeout(3000); shot(w, 'watch page'); w.close()
    phase('watch page (viewer tab)', watch)

    def rounds():
        rail(pg, 'Seats'); pg.get_by_role('button', name='Open my Paper terminal').click(); pg.wait_for_timeout(2500); shot(pg, 'paper terminal in round')
        lg = pg.get_by_role('button', name=re.compile(r'^LONG'));
        if lg.count(): lg.first.click(); pg.wait_for_timeout(2500); shot(pg, 'paper terminal after long')
        a = pg.get_by_role('button', name=re.compile('^(← Console|Arena)$'))
        if a.count(): a.first.click(); pg.wait_for_timeout(1200)
        if dialogs(pg): esc(pg)
        t0 = time.time(); last = ''
        while time.time() - t0 < 300:
            st = pg.evaluate("()=>((document.getElementById('pdTlSt')||{}).textContent||'')+' | '+((document.getElementById('pdTlMid')||{}).textContent||'')")
            key = st.split('|')[0].strip()[:24]
            if key != last: last = key; shot(pg, 'show ' + key); log('   timeline:', st[:120])
            if pg.get_by_role('button', name='End the show').count() and pg.get_by_role('button', name='End the show').first.is_visible(): break
            pg.wait_for_timeout(6000)
        shot(pg, 'result')
    phase('rounds to the result', rounds)

    def end():
        e = pg.get_by_role('button', name='End the show')
        if not (e.count() and e.first.is_visible()):
            rail(pg, 'Show'); e = pg.get_by_role('button', name='End the show')
        e.first.click(); pg.wait_for_timeout(3000); shot(pg, 'after end the show')
        take = pg.locator('#shTake.on')
        if take.count() and take.first.is_visible():
            if take.first.get_attribute('role') != 'dialog': log('   FINDING: the take sheet is not a dialog for assistive tech (no role, no label)')
            log('   the take sheet opened by itself'); dl = pg.get_by_role('button', name=re.compile('download|save', re.I))
            log('   take sheet buttons:', [x.inner_text().strip()[:30] for x in pg.locator('button:visible').all()][:14])
            esc(pg)
            if take.first.is_visible():
                log('   FINDING: Escape does not close the take sheet')
                take.locator('[data-close]').first.click(); pg.wait_for_timeout(900)
        shot(pg, 'after the take'); log('   start screen?', pg.get_by_role('heading', name='Start a contest').is_visible())
        s2 = pg.get_by_role('button', name='Save the take')
        if s2.count() and s2.first.is_visible(): s2.first.click(); pg.wait_for_timeout(1500); shot(pg, 'save the take from start'); esc(pg)
        if pg.locator('#shTake.on').count(): pg.locator('#shTake.on [data-close]').first.click(); pg.wait_for_timeout(700)
    phase('end the show and the take', end)

    def other(fmt, label):
        nb = pg.get_by_role('button', name=re.compile('^(New contest|Start a new contest)$'))
        if nb.count() and nb.first.is_visible(): nb.first.click(); pg.wait_for_timeout(900)
        else:
            pg.locator('button:visible', has_text='Edit contest').first.click(); pg.wait_for_timeout(800); shot(pg, 'edit contest before ' + fmt)
            dd = pg.get_by_role('dialog', name='New contest'); dd.get_by_role('button', name='Start a different contest').click(); pg.wait_for_timeout(400); shot(pg, 'start a different contest armed')
            dd.get_by_role('button', name=re.compile('^Close .* and its passes')).click(); pg.wait_for_timeout(900)
        d = pg.get_by_role('dialog', name='New contest'); d.get_by_role('listbox', name='FORMAT').get_by_role('option', name=fmt).click(); pg.wait_for_timeout(500)
        d.get_by_role('textbox', name='Name').fill(label); shot(pg, 'new contest ' + fmt)
        d.get_by_role('button', name='Create the room').click(); pg.wait_for_timeout(900); d.get_by_role('button', name='Close').click(); pg.wait_for_timeout(1500); shot(pg, 'console ' + fmt)
    phase('an Open Floor room', lambda: other('Open Floor', 'Floor Check'))
    phase('a Venues room', lambda: other('Venues', 'Venue Check'))

    ctx.close()
log('\n'.join(x for x in LOG if x.startswith('  [shot]')) if False else '')
print('ERRORS', len(ERR)); [print('  ', e) for e in ERR[:40]]
open('shots/sweep_%dx%d_log.txt' % (W, H), 'w').write('\n'.join(LOG + ['ERRORS'] + ERR))
