# FIRST-TIME WALKTHROUGH (R287–R289). A person who has never seen the console: a brand-new browser profile, the downloaded
# file, and only what is on screen (headings, labels, button names). No bridges, no stored state, no shortcuts.
# Reads state only to CHECK what the screen shows; never to drive it.
import re, sys, os, shutil, json, re
from playwright.sync_api import sync_playwright, expect
W, H = int(sys.argv[1]), int(sys.argv[2]); RUN = sys.argv[3] if len(sys.argv) > 3 else 'new'
PROF = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/first_profile_%dx%d') % (W, H); F = 'file://' + os.path.abspath('perch-producer-v7.html')
if RUN == 'new': shutil.rmtree(PROF, ignore_errors=True)
OUT = 'shots/%dx%d_%s_' % (W, H, RUN); os.makedirs('shots', exist_ok=True)
fails = []; notes = []
def check(ok, what): (notes if ok else fails).append(('ok   ' if ok else 'FAIL ') + what)
LAYOUT = """()=>{ const vis = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0;
  const R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const named = { bell: '#v7Doors', desk: '#ppDesk', timeline: '#pdTl .track', bottombar: '#pdDock', stage: '#hotzone', rail: '#v7Rail', take: '#v7Session' };
  const got = {}; for (const k in named) { const e = document.querySelector(named[k]); if (vis(e)) got[k] = R(e); }
  const hit = (a, b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1, over = [];
  const ks = Object.keys(got); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = ks[i], b = ks[j]; if ((a === 'take' || b === 'take') && (a === 'rail' || b === 'rail')) continue; if (hit(got[a], got[b])) over.push(a + '×' + b); }
  const off = ks.filter(k => got[k].b > innerHeight + 1 || got[k].r > innerWidth + 1 || got[k].x < -1);
  let centre = null; const row = document.getElementById('pdRow'); if (got.stage && vis(row)) { const rr = R(row), pl = parseFloat(getComputedStyle(row).paddingLeft), pr = parseFloat(getComputedStyle(row).paddingRight); centre = Math.round((got.stage.x - rr.x - pl) - (rr.r - pr - got.stage.r)); }
  return { got, over, off, centre, scrollX: document.documentElement.scrollWidth > innerWidth + 1 }; }"""
def layout(tag):
    L = pg.evaluate(LAYOUT)
    check(not L['over'], tag + ': nothing covers anything else ' + (str(L['over']) if L['over'] else ''))
    check(not L['off'], tag + ': everything on screen ' + (str(L['off']) if L['off'] else ''))
    check(not L['scrollX'], tag + ': no sideways scroll')
    if L['centre'] is not None: check(abs(L['centre']) <= 24, tag + ': the stage is centred (left gap minus right gap %d px)' % L['centre'])
    return L
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(PROF, viewport={'width': W, 'height': H}, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    pg = ctx.pages[0] if ctx.pages else ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(F)
    start = pg.get_by_role('heading', name='Start a contest')
    pg.wait_for_timeout(1000); check(start.is_visible(), 'opens on the start screen (1 s)'); pg.screenshot(path=OUT + '01_open.png')
    pg.wait_for_timeout(5000); check(start.is_visible(), 'still on the start screen after 6 s, nothing jumped'); pg.screenshot(path=OUT + '02_open6s.png')
    resume = pg.get_by_role('button', name='Resume')
    if RUN == 'new':
        check(not resume.is_visible(), 'a first visit offers no room to resume')
    else:
        check(resume.is_visible(), 'a returning visit offers the room left from before (Resume)')
        print('   card:', pg.locator('.h7-res').inner_text().replace('\n', ' | ') if resume.is_visible() else '-')
    dlg = pg.get_by_role('dialog', name='New contest')
    if RUN == 'resume':
        resume.click(); pg.wait_for_timeout(1200); check(dlg.is_visible() and 'SATURDAY SESSION' in dlg.inner_text().upper(), 'Resume opens that room at its passes'); pg.screenshot(path=OUT + '03_resumed.png')
        dlg.get_by_role('button', name='Close').click(); pg.wait_for_timeout(1500); check(not start.is_visible(), 'after Resume the console shows the room'); pg.screenshot(path=OUT + '04_console.png'); layout('console after Resume')
    else:
        pg.get_by_role('button', name='New contest').first.click(); pg.wait_for_timeout(800)
        check(dlg.is_visible(), 'New contest opens the room sheet')
        name = dlg.get_by_role('textbox', name='Name'); check(name.input_value() == '', 'the name box starts empty (a new room, not the old one): "%s"' % name.input_value())
        if RUN == 'again': check('2 OF 3' not in dlg.inner_text(), 'New contest on a return starts at step 1, not the old room')
        name.fill('Saturday Session'); dlg.get_by_role('option', name='Paper').click(); pg.wait_for_timeout(300)
        dlg.get_by_role('listbox', name='FIELD').get_by_role('option', name='4').click(); pg.wait_for_timeout(300)
        pg.screenshot(path=OUT + '03_room.png')
        dlg.get_by_role('button', name='Create the room').click(); pg.wait_for_timeout(1200)
        check('2 OF 3' in dlg.inner_text(), 'Create the room moves to the passes'); check(not start.is_visible(), 'the start screen is gone once the room exists')
        dlg.get_by_role('textbox', name='Invitee name (required)').fill('Maya Chen'); pg.wait_for_timeout(700)
        pv = dlg.get_by_role('button', name='Preview what they receive')  # R416: the preview is a dropdown, closed until asked
        if pv.count() and pv.first.get_attribute('aria-expanded') == 'false': pv.first.click(); pg.wait_for_timeout(400)
        im = dlg.get_by_role('img').first; alt = (im.get_attribute('aria-label') or im.get_attribute('alt') or im.text_content() or '')
        check('Maya Chen' in alt, 'the pass is drawn with the name typed'); check('SEMI-FINAL' in alt and 'QUARTER' not in alt, 'a field of 4 gets a semi-final seat on the pass')
        check('DOORS NOW' in alt.upper() or 'NOW' in alt, 'a room set to Now says the doors open now (not a made-up 09:30)')
        check(not any(w in alt.upper() for w in ['QLF', 'QUALIF', 'LAGOS', 'THE ARENA']) and 'INV' in alt.upper(), 'the pass reads INV, not the shelved qualifier route or a sample city (R299)')
        print('   pass reads:', alt[:260])
        pg.screenshot(path=OUT + '04_pass.png')
        dlg.get_by_role('button', name='Send pass').click(); pg.wait_for_timeout(1500); pg.screenshot(path=OUT + '05_sent.png')
        check('1 pass out' in dlg.inner_text() or '1 passes out' in dlg.inner_text() or 'Maya' in dlg.inner_text(), 'the sent pass is listed')
        for nm in ['Ada Okafor', 'Ben Ruiz']:
            b = dlg.get_by_role('button', name=nm, exact=True)
            if b.count(): b.first.click(); pg.wait_for_timeout(900)
        dlg.get_by_role('tab', name=re.compile('^Guests')).click(); pg.wait_for_timeout(400)  # R410: Rehearse join lives in the Guests tab
        rj = dlg.get_by_role('button', name='Rehearse join')
        n0 = rj.count(); print('   rehearse-join buttons:', n0)
        for i in range(min(2, n0)): dlg.get_by_role('button', name='Rehearse join').last.click(); pg.wait_for_timeout(1500)
        pg.wait_for_timeout(2500); head = dlg.inner_text().split('\n'); print('   passes:', [h for h in head if 'Joined' in h or 'passes out' in h][:2]); pg.screenshot(path=OUT + '05b_rehearsal.png')
        dlg.get_by_role('button', name='Close').click(); pg.wait_for_timeout(1500)
        pg.screenshot(path=OUT + '06_console.png'); L = layout('console with the room'); print('   layout', json.dumps({k: [round(v['x']), round(v['y']), round(v['w']), round(v['h'])] for k, v in L['got'].items()}))
        key = pg.locator('button:visible', has_text='Edit contest').first; check(key.count() == 1 and key.inner_text().strip() == 'Edit contest', 'the bottom bar key reads Edit contest once the room exists')
        if '--live' in sys.argv:
            import golive
            key.click(); pg.wait_for_timeout(900); dlg.get_by_role('navigation', name='Contest steps').get_by_role('button', name=re.compile('Go live')).click(); pg.wait_for_timeout(700)  # R403: Edit contest opens the settings; Go live is step 3
            dlg.get_by_role('button', name='Go live · open the doors').click(); pg.wait_for_timeout(1200)
            golive.run(pg, pg.get_by_role('dialog', name='Take your seat'), OUT)
            if golive.TEXTS:
                seen = '\n'.join(golive.TEXTS)
                check('REVEAL' not in seen.upper(), 'the seat check never names Reveal (shelved, R245)')
                check('paper balance' in seen and 'contest account funded' not in seen and 'Contest account' not in seen, 'in a Paper room the account step says it is a paper balance (R298)')
            golive.bell_walk(pg, OUT, check)
    check(not errs, 'no page errors ' + (str(errs[:3]) if errs else ''))
    ctx.close()
print('\n'.join(notes + fails)); print('RESULT %dx%d %s: %d ok, %d FAIL' % (W, H, RUN, len(notes), len(fails)))
