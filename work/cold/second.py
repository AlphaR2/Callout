# SECOND BROWSER (handoff item 2): the host sends a boarding pass; an invitee opens the pass link in a different browser
# profile on the same machine (the best case: the file exists here). Only what is on screen drives the flow; state is
# read only to find the link the host would copy and to check what each side shows.
import sys, os, shutil, json
from playwright.sync_api import sync_playwright
W, H = int(sys.argv[1]) if len(sys.argv) > 1 else 2000, int(sys.argv[2]) if len(sys.argv) > 2 else 722
T = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/')
PA, PB = T + 'second_host', T + 'second_guest'
for p in (PA, PB): shutil.rmtree(p, ignore_errors=True)
F = 'file://' + os.path.abspath('perch-producer-v7.html'); OUT = 'shots/second_'; os.makedirs('shots', exist_ok=True)
fails, notes, gaps = [], [], []
def check(ok, what): (notes if ok else fails).append(('ok   ' if ok else 'FAIL ') + what)
def gap(ok, what): (notes if ok else gaps).append(('ok   ' if ok else 'OPEN ') + what + ('' if ok else ' (needs the Live Rooms server)'))
ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
with sync_playwright() as p:
    A = p.chromium.launch_persistent_context(PA, viewport={'width': W, 'height': H}, args=ARGS)
    pa = A.pages[0] if A.pages else A.new_page(); ea = []; pa.on('pageerror', lambda e: ea.append(str(e)[:200]))
    pa.goto(F); pa.wait_for_timeout(1500)
    pa.get_by_role('button', name='New contest').first.click(); pa.wait_for_timeout(800)
    dlg = pa.get_by_role('dialog', name='New contest')
    dlg.get_by_role('textbox', name='Name').fill('Saturday Session'); dlg.get_by_role('option', name='Paper').click(); pa.wait_for_timeout(300)
    dlg.get_by_role('listbox', name='FIELD').get_by_role('option', name='4').click(); pa.wait_for_timeout(300)
    dlg.get_by_role('button', name='Create the room').click(); pa.wait_for_timeout(1200)
    dlg.get_by_role('textbox', name='Invitee name (required)').fill('Maya Chen'); pa.wait_for_timeout(600)
    dlg.get_by_role('button', name='Send pass').click(); pa.wait_for_timeout(1500)
    pa.screenshot(path=OUT + '01_host_sent.png')
    room = pa.evaluate("()=>{ const db = JSON.parse(localStorage.getItem('ed.rooms.v1')||'{}'); const rs = Object.values(db.rooms || db); const r = rs.find(x => x && x.passes && x.passes.length) || null; return r }")
    ps = room['passes'] if room else []
    link = (F + '#contest=' + room['id'] + '&role=seat&pass=' + ps[0]['token']) if ps else None
    print('   pass link:', link); check(bool(link), 'the host has a pass link to send')
    check(dlg.get_by_role('button', name='Copy pass link').count() >= 1, 'the host has a Copy pass link button for the pass')
    gap('file://' not in (link or ''), 'the pass link is an address another device can open (not a file on this computer)')
    # the invitee, in another browser profile
    B = p.chromium.launch_persistent_context(PB, viewport={'width': 390, 'height': 844}, args=ARGS)
    pb = B.pages[0] if B.pages else B.new_page(); eb = []; pb.on('pageerror', lambda e: eb.append(str(e)[:200]))
    pb.goto(link); pb.wait_for_timeout(2000); pb.screenshot(path=OUT + '02_guest_open.png')
    pb.wait_for_timeout(5000); pb.screenshot(path=OUT + '03_guest_6s.png')
    txt = pb.evaluate("()=>document.body.innerText"); vis = [l.strip() for l in txt.split('\n') if l.strip()][:40]
    print('   guest sees:', ' | '.join(vis)[:900])
    check('This pass opens on the host' in txt, 'R296 · a pass for a room this browser does not have shows the holding screen')
    check(link.split('pass=')[1] in txt and room['id'] in txt, 'the holding screen shows only what the link carries: the contest id and the pass code')
    check(not any(k in txt for k in ['Thursday Open', 'COPYING YOU', 'BALANCE', '$10,000']), 'no invented contest, seat or numbers are visible')
    ev = pb.evaluate("()=>window.__evals ? window.__evals().filter(x=>/^R296/.test(x.name)).map(x=>(x.ok?'ok ':'FAIL ')+x.name+' :: '+x.detail) : []"); print('   in-page R296:', ev)
    check(ev and all(e.startswith('ok') for e in ev), 'the in-page R296 checks pass in the guest')
    pb.get_by_role('button', name='Copy pass details for the host').click(); pb.wait_for_timeout(500)
    st0 = pb.locator('.ph7-st').inner_text(); check(room['id'] in st0 or 'Copied' in st0, 'Copy pass details answers on screen: ' + st0[:80])
    check(not any(k in txt for k in ['Start a contest', 'New contest']) , 'the invitee is not shown the host’s start screen')
    pa.wait_for_timeout(3000)
    st = pa.evaluate("()=>{ const db = JSON.parse(localStorage.getItem('ed.rooms.v1')||'{}'); const rs = Object.values(db.rooms || db); const r = rs.find(x => x && x.passes && x.passes.length); return r ? r.passes.map(q => q.name + ':' + q.status) : [] }")
    print('   host pass status after the guest opened it:', st); pa.screenshot(path=OUT + '04_host_after.png')
    gap(any(':opened' in s or ':accepted' in s or ':joined' in s for s in st), 'the host sees the pass move to opened')
    check(not eb, 'no page errors in the guest ' + str(eb[:2])); check(not ea, 'no page errors in the host ' + str(ea[:2]))
    B.close(); A.close()
print('\n'.join(notes + gaps + fails)); print('RESULT second %dx%d: %d ok, %d FAIL, %d open (Live Rooms)' % (W, H, len(notes), len(fails), len(gaps)))
