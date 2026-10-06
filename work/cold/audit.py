# UI AUDIT WALK (teammate line, M0). A first-time person at one window size: fresh profile, the shipped file, on-screen
# labels only. It does not judge anything: it takes a screenshot of every screen a host, an invitee and a viewer meet, so
# a person can look at each one. It stays clear of the microphone step (the mic hangs in Chromium started from some
# macOS apps). Usage: python3 audit.py W H   → shots/audit_WxH_NN_<what>.png and a list of what it saw.
import sys, os, re, shutil
from playwright.sync_api import sync_playwright
W, H = int(sys.argv[1]), int(sys.argv[2])
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix()
PROF = ROOT + '/.tmp/audit_profile_%dx%d' % (W, H); shutil.rmtree(PROF, ignore_errors=True)
F = 'file://' + os.path.abspath('perch-producer-v7.html'); os.makedirs('shots', exist_ok=True)
N = [0]; seen = []
def shot(pg, what, full=False):
    N[0] += 1; p = 'shots/audit_%dx%d_%02d_%s.png' % (W, H, N[0], what); pg.screenshot(path=p, full_page=full); seen.append(p)
def vis_dialogs(pg): return [d.get_attribute('aria-label') or '' for d in pg.get_by_role('dialog').all() if d.is_visible()]
def rail(pg, tag):
    for k in ['Show', 'Watch', 'Seats', 'Director']:
        b = pg.locator('#v7Rail').get_by_role('button', name=re.compile('^' + k))
        if not (b.count() and b.first.is_visible()): print('   rail', k, 'not visible'); continue
        try: b.first.click(timeout=3000)
        except Exception: print('   rail', k, 'cannot be clicked (covered)'); continue
        pg.wait_for_timeout(700); shot(pg, tag + '_rail_' + k.lower()); print('   rail', k, '→ dialogs', vis_dialogs(pg))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(PROF, viewport={'width': W, 'height': H}, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    pg = ctx.pages[0] if ctx.pages else ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(F); pg.wait_for_timeout(150); shot(pg, 'load_150ms'); pg.wait_for_timeout(1500); shot(pg, 'start')
    rail(pg, 'start')
    pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(800)
    dlg = pg.get_by_role('dialog', name='New contest'); shot(pg, 'new_contest')
    dlg.get_by_role('option', name='Venues').click(); pg.wait_for_timeout(600); shot(pg, 'new_contest_venues')
    dlg.get_by_role('option', name='Paper').click(); pg.wait_for_timeout(300)
    dlg.get_by_role('textbox', name='Name').fill('Audit Night'); dlg.get_by_role('listbox', name='FIELD').get_by_role('option', name='4').click()
    dlg.get_by_role('radio', name='At a time').click(); pg.wait_for_timeout(400); shot(pg, 'new_contest_at_time')
    dlg.get_by_role('radio', name='Now').click(); pg.wait_for_timeout(200)
    dlg.get_by_role('button', name='Create the room').click(); pg.wait_for_timeout(1200); shot(pg, 'passes_empty')
    dlg.get_by_role('textbox', name='Invitee name (required)').fill('Maya Chen'); dlg.get_by_role('textbox', name='Contact (optional)').fill('maya@example.com')
    for t in ['Wallet pass', 'Email']:
        tb = dlg.get_by_role('tab', name=t)
        if tb.count(): tb.click(); pg.wait_for_timeout(400); shot(pg, 'pass_preview_' + t.split()[0].lower())
    dlg.get_by_role('button', name='Send pass').click(); pg.wait_for_timeout(1200); shot(pg, 'pass_sent')
    pass_link = dlg.get_by_role('button', name='Copy pass link').first.get_attribute('data-u'); print('   pass link:', (pass_link or '')[:90])
    print('   after Send pass, does anything mention email delivery?', 'mail' in dlg.inner_text().lower())
    dlg.get_by_role('button', name='Close').click(); pg.wait_for_timeout(1500); shot(pg, 'console')
    rail(pg, 'console')
    key = pg.locator('button:visible', has_text='Edit contest').first
    key.click(); pg.wait_for_timeout(900); shot(pg, 'edit_contest'); print('   Edit contest → dialogs', vis_dialogs(pg))
    t = pg.get_by_role('dialog', name='New contest')
    print('   Edit contest shows a Name box?', t.get_by_role('textbox', name='Name').count(), '· drum?', t.get_by_role('listbox').count())
    t.get_by_role('navigation', name='Contest steps').get_by_role('button', name=re.compile('Go live')).click(); pg.wait_for_timeout(600); shot(pg, 'golive_step')  # R403
    gl = t.get_by_role('button', name='Go live · open the doors')
    if gl.count():
        gl.click(); pg.wait_for_timeout(1500); shot(pg, 'seat_check'); print('   Go live → dialogs', vis_dialogs(pg))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    for d in pg.get_by_role('dialog').all():
        if d.is_visible():
            c = d.get_by_role('button', name='Close')
            if c.count(): c.first.click(); pg.wait_for_timeout(400)
    shot(pg, 'console_after')
    for k in ['Camera', 'Screen', 'Record', 'Settings']:
        b = pg.locator('#pdDock').get_by_role('button', name=re.compile(k))
        if b.count() and b.first.is_visible(): b.first.click(); pg.wait_for_timeout(800); shot(pg, 'dock_' + k.lower()); print('   dock', k, '→ dialogs', vis_dialogs(pg)); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # the viewer: the watch link opened in another tab
    cid = re.search(r'contest=([^&]+)', pass_link or '')
    if cid:
        w = ctx.new_page(); w.goto(F + '#watch=' + cid.group(1)); w.wait_for_timeout(200); shot(w, 'watch_200ms'); w.wait_for_timeout(2500); shot(w, 'watch'); w.close()
    # the invitee: the pass link in a different browser (nothing shared with the host)
    if pass_link:
        b2 = p.chromium.launch(); g = b2.new_page(viewport={'width': W, 'height': H}); g.goto(pass_link if pass_link.startswith('file') else F + pass_link[pass_link.find('#'):])
        g.wait_for_timeout(200); shot(g, 'pass_guest_200ms'); g.wait_for_timeout(2500); shot(g, 'pass_guest'); b2.close()
    print('errors', errs); print('\n'.join(seen))
    ctx.close()
