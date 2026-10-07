# THE INVITE WALK (teammate line, R408). A real host and two real guests, each in a brand-new browser profile, on a
# dev server with a local LiveKit (node scripts/dev.mjs 4173 --test-build --pass-port=4174 --lk-dev). Only what is on
# screen drives the flow (roles, labels, button names); state is read to LOG, never to drive.
#   host: New contest (Host only, Paper, field of 2) → passes: paste two guests → the emails (dev outbox)
#   guests: open the pass from the email → Take my seat → camera check → I'm ready → at the door
#   host: the Door tab shows their cameras → Accept all → Go live → bell
#   guests: in the show, with the round's clock
# Usage: python3 invite.py [W H]   → shots/invite_NNN_*.png and a log
import sys, os, re, shutil, time, traceback, urllib.request
from playwright.sync_api import sync_playwright
LATE = 'late' in sys.argv; ARGV = [a for a in sys.argv[1:] if a != 'late']
W, H = (int(ARGV[0]), int(ARGV[1])) if len(ARGV) > 1 else (1440, 900)
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix(); BASE = os.environ.get('ED_BASE', 'http://localhost:4173')
os.makedirs('shots', exist_ok=True)
for f in os.listdir('shots'):
    if f.startswith('invite_'): os.remove(os.path.join('shots', f))
N = [0]; ERR = []; OK = []
def log(*a): print(' '.join(str(x) for x in a), flush=True)
def shot(pg, what):
    N[0] += 1; pg.screenshot(path='shots/invite_%03d_%s.png' % (N[0], re.sub(r'[^a-z0-9]+', '-', what.lower()).strip('-')))
def check(name, ok, detail=''):
    (OK if ok else ERR).append(name); log(('  ok   ' if ok else '  FAIL ') + name + ((' · ' + str(detail)) if detail else ''))
def phase(name, fn, pg=None):
    log('== ' + name)
    try: fn()
    except Exception as e:
        log('   PHASE FAILED:', name, '·', str(e).split('\n')[0][:240]); ERR.append(name)
        try: shot(pg, 'failed ' + name)
        except Exception: pass
ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']
def profile(n):
    p = ROOT + '/.tmp/invite_profile_' + n; shutil.rmtree(p, ignore_errors=True); return p
with sync_playwright() as p:
    host_ctx = p.chromium.launch_persistent_context(profile('host'), viewport={'width': W, 'height': H}, args=ARGS, permissions=['camera', 'microphone'])
    host = host_ctx.pages[0]; host.on('pageerror', lambda e: ERR.append('host pageerror: ' + str(e)[:200]))
    G = {}
    for n in ('ada', 'ben'):
        c = p.chromium.launch_persistent_context(profile(n), viewport={'width': 430, 'height': 900} if n == 'ben' else {'width': 1200, 'height': 800}, args=ARGS, permissions=['camera', 'microphone'])
        G[n] = c.pages[0]; G[n].on('pageerror', lambda e, n=n: ERR.append(n + ' pageerror: ' + str(e)[:200]))
    S = {}
    host.goto(BASE); host.wait_for_timeout(2000)

    def newc():
        host.get_by_role('button', name='New contest').first.click(); host.wait_for_timeout(800)
        d = host.get_by_role('dialog', name='New contest'); S['d'] = d
        d.get_by_role('listbox', name='FORMAT').get_by_role('option', name='Paper').click(); host.wait_for_timeout(300)
        f = d.get_by_role('listbox', name='FIELD'); f.focus(); host.keyboard.press('Home'); host.keyboard.press('ArrowDown'); host.wait_for_timeout(400)
        d.get_by_role('textbox', name='Name').fill('Invite Night'); d.get_by_role('radio', name=re.compile('^Host only')).click(); host.wait_for_timeout(200)
        d.get_by_role('button', name='Create the room').click(); host.wait_for_timeout(1200); shot(host, 'passes empty')
    phase('host: new contest', newc, host)

    def invite():
        d = S['d']
        check('the Invite tab is first when there are no passes', d.get_by_role('tab', name=re.compile('^Invite')).get_attribute('aria-selected') == 'true')
        d.get_by_role('radio', name='Many at once').click(); host.wait_for_timeout(200)
        d.get_by_role('textbox', name='Guests, one per line').fill('Ada Obi, ada@example.com\nBen Ruiz <ben@example.com>\nextra@example.com'); host.wait_for_timeout(300); shot(host, 'many at once')
        check('the preview counts only the seats left', d.get_by_text(re.compile('2 passes ready to send')).is_visible() and d.get_by_text(re.compile('left out')).is_visible())
        d.get_by_role('button', name='Send 2 passes').click(); host.wait_for_timeout(5000); shot(host, 'guests tab')
        check('after sending, the Guests tab shows both', d.get_by_role('tab', name=re.compile('^Guests')).get_attribute('aria-selected') == 'true' and d.get_by_text('Ada Obi').is_visible() and d.get_by_text('Ben Ruiz').is_visible())
        check('the pass shows its reserved seat', d.get_by_text('C-02').first.is_visible())
    phase('host: invite many', invite, host)

    def emails():
        html = urllib.request.urlopen(BASE + '/__outbox').read().decode()
        ids = re.findall(r'href="/__outbox/([a-z0-9_]+)"', html)[:2]; check('two emails in the outbox', len(ids) == 2, ids)
        for i in ids:
            e = urllib.request.urlopen(BASE + '/__outbox/' + i).read().decode(); m = re.search(r'href="([^"]*contest=[^"]+)"[^>]*>Open your pass', e.replace('&amp;', '&'))
            who = 'ada' if 'invited, Ada' in e else 'ben'; S['link_' + who] = m.group(1) if m else None
            check('email to ' + who + ' carries the pass image and the details first', 'data:image/png;base64' in e and e.index('Format') < e.index('Your boarding pass'))
        pg = host_ctx.new_page(); pg.set_viewport_size({'width': 700, 'height': 1100}); pg.goto(BASE + '/__outbox/' + ids[-1]); pg.wait_for_timeout(600); shot(pg, 'email'); pg.close()
        check('links open on the pass site', all((S.get('link_' + k) or '').startswith('http://127.0.0.1:' + str(int(BASE.rsplit(':', 1)[1]) + 1) + '/#contest=') for k in G), S.get('link_ada'))
    phase('the emails', emails, host)

    def guest_open():
        for n, pg in G.items():
            pg.goto(S['link_' + n]); pg.wait_for_timeout(2500)
            pg.get_by_role('button', name='Take my seat').wait_for(timeout=15000)
        shot(G['ada'], 'ada pass'); shot(G['ben'], 'ben pass phone')
        check('the guest sees the boarding pass drawn from the room', G['ada'].locator('.ph7-pass svg').count() == 1)
        check('the guest page says nothing invented', not re.search('Thursday Open', G['ada'].inner_text('body')))
    phase('guests: open the pass', guest_open, G.get('ada'))

    def guest_seat():
        for n, pg in G.items():
            pg.get_by_role('button', name='Take my seat').click(); pg.wait_for_timeout(2500)
        shot(G['ada'], 'ada setup'); shot(G['ben'], 'ben setup phone')
        check('after Take my seat the guest is on the setup step with a camera preview', G['ada'].get_by_role('button', name='I’m ready').is_visible() and G['ada'].evaluate("document.querySelector('#ph7Vid') && document.querySelector('#ph7Vid').videoWidth > 0"))
        host.wait_for_timeout(3500)
    phase('guests: take the seat', guest_seat, G.get('ada'))

    def guest_ready():
        for n, pg in G.items(): pg.get_by_role('button', name='I’m ready').click(); pg.wait_for_timeout(1500)
        shot(G['ada'], 'ada at the door')
        check('the guest is at the door and joined the room video', G['ada'].get_by_text('You’re at the door').first.is_visible())
        G['ada'].wait_for_timeout(3000); shot(G['ada'], 'ada at the door connected')
        check('the guest says the host can see them', G['ada'].get_by_text('The host can see and hear you').is_visible(), G['ada'].locator('.ph7-chip').inner_text())
    phase('guests: I am ready', guest_ready, G.get('ada'))

    def door():
        d = S['d']; host.wait_for_timeout(3000)
        check('the Door tab counts both waiting', d.get_by_role('tab', name=re.compile('^Door')).inner_text().strip().endswith('2'), d.get_by_role('tab', name=re.compile('^Door')).inner_text())
        d.get_by_role('tab', name=re.compile('^Door')).click(); host.wait_for_timeout(2500); shot(host, 'door tab')
        live = host.evaluate("[...document.querySelectorAll('#r7Sheet video[data-lkv]')].map(v => v.videoWidth)")
        check('the host sees both guests’ cameras', len(live) == 2 and all(w > 0 for w in live), live)
        if not LATE: d.get_by_role('button', name='Send back').first.click(); host.wait_for_timeout(300); d.get_by_role('button', name='Turn your camera on').click(); host.wait_for_timeout(1500); shot(host, 'sent back')
        if LATE: return
        shot(G['ada'] if 'Check your setup' in G['ada'].inner_text('body') else G['ben'], 'guest sent back')
        back = [n for n, pg in G.items() if pg.get_by_role('heading', name='Check your setup again').is_visible()]
        check('the guest sent back reads the reason and is back at setup', len(back) == 1 and G[back[0]].get_by_text('Turn your camera on').is_visible(), back)
        G[back[0]].get_by_role('button', name='I’m ready').click(); host.wait_for_timeout(4000)
        if LATE: log('   (late: nobody is let in before the bell)'); return
        d.get_by_role('button', name=re.compile('^Accept all')).click(); host.wait_for_timeout(3500); shot(host, 'accepted all')
        G['ada'].wait_for_timeout(1500); shot(G['ada'], 'ada in'); shot(G['ben'], 'ben in phone')
        check('both guests are in', all(pg.get_by_text(re.compile('^You’re in$')).first.is_visible() for pg in G.values()))
    phase('host: the door', door, host)

    def golive():
        d = S['d']; d.get_by_role('button', name=re.compile('^Next: Go live')).click(); host.wait_for_timeout(600); shot(host, 'go live summary')
        d.get_by_role('button', name=re.compile('^Go live')).click(); host.wait_for_timeout(5000); shot(host, 'doors open')
        txt = host.inner_text('body')
        check('the bell bar counts the admitted guests', re.search(r'\b[0-2] of 2 ready', txt) is not None, re.findall(r'\d of \d ready', txt))
        check('the guests’ page follows the doors', G['ada'].get_by_text('The doors are open').first.is_visible())
    phase('host: go live', golive, host)

    def bell():
        host.get_by_role('button', name=re.compile('^Ring')).first.click(); host.wait_for_timeout(1500)
        b = host.get_by_role('button', name='Ring anyway')
        if b.count() and b.first.is_visible(): b.first.click()
        host.wait_for_timeout(22000); shot(host, 'after the bell')
        log('   field:', host.evaluate("__V7.field().map(f => f.id + ':' + f.name).join(', ')"), '| invited:', host.evaluate("[...__V7.livest().invited].join(',')"), '| me:', host.evaluate("(__V7.hp.me() || {}).name"))
        log('   sg rows:', host.evaluate("(window.__SG.rows() || []).map(r => r.seat.id + ':' + r.seat.name + ':' + (r.seat.human ? 'H' : '') + (r.seat.me ? 'M' : '')).join(', ')"))
        G['ada'].wait_for_timeout(2000); shot(G['ada'], 'ada live'); shot(G['ben'], 'ben live phone')
        if LATE:
            check('a guest not let in before the bell is told the show started without them', all(pg.get_by_role('heading', name='The show started without you').is_visible() for pg in G.values()))
            shot(G['ada'], 'ada missed it'); return
        G['ada'].wait_for_timeout(3000)
        subs = G['ada'].evaluate("(() => { const r = PASSHOLD7._S.lk.room; let n = 0; if (r) r.remoteParticipants.forEach(p => p.trackPublications.forEach(t => { if (t.isSubscribed) n++; })); return n; })()")
        check('a guest receives nobody’s video (only their own camera is on their page)', subs == 0 and G['ada'].locator('#v7PassHold video').count() == 1, (subs, G['ada'].locator('#v7PassHold video').count()))
        G['ada'].wait_for_timeout(2500); shot(G['ada'], 'ada console live')
        try: G['ada'].locator('.ph7-pl').wait_for(timeout=8000)
        except Exception: pass
        nav = G['ada'].get_by_role('tablist', name='Your desk'); nav.get_by_role('tab', name='Seat').click(); G['ada'].wait_for_timeout(400); shot(G['ada'], 'ada seat screen')
        check('the guest desk shows their own standing; their seat is a screen on the tab bar (R431)', 'YOUR SEAT' in G['ada'].locator('#ph7Screen').inner_text().upper())
        nav.get_by_role('tab', name='Show').click(); G['ada'].wait_for_timeout(400); check('the Show screen has the status and the clock; Activity and Rules are tabs too', G['ada'].locator('#ph7Screen .ph7-clk').count() == 1 and nav.get_by_role('tab', name='Activity').count() == 1 and nav.get_by_role('tab', name='Rules').count() == 1)
        nav.get_by_role('tab', name='Terminal').click(); G['ada'].wait_for_timeout(400)
        G['ada'].get_by_role('button', name='Message the host').click(); G['ada'].get_by_role('button', name='Give me a minute').click(); host.wait_for_timeout(1200)
        check('the host sees the guest’s message as a notification', host.locator('#edToasts .edt').filter(has_text='Give me a minute').count() >= 1); shot(host, 'guest message toast')
        log('   at the timeline:', host.evaluate("document.elementsFromPoint(700, 790).slice(0, 6).map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 40)).join(' | ')"))
        t0 = host.evaluate("__V7.ui().t"); host.mouse.click(700, 790); host.wait_for_timeout(300); host.mouse.move(300, 790); host.mouse.down(); host.mouse.move(900, 790, steps=6); host.mouse.up(); host.wait_for_timeout(1500); t1 = host.evaluate("__V7.ui().t")
        log('   t before/after dragging the timeline:', t0, t1, 'playing', host.evaluate("__V7.ui().playing"))
        check('dragging the run-of-show timeline cannot rewind a show on air', t1 >= t0 and t1 - t0 < 60000, (t0, t1)); shot(host, 'after touching the slider')
        try: G['ada'].locator('.ph7-clk .ph7-big').wait_for(timeout=8000)
        except Exception: pass
        check('the guest is in the live show with the room’s clock', G['ada'].locator('.ph7-info').inner_text().strip() in ('The show is live', 'You’re on air') and (G['ada'].locator('.ph7-clk .ph7-big').count() == 1 or G['ada'].locator('#ph7PSlot .pk-clock').count() == 1), G['ada'].locator('.ph7-clk').inner_text() if G['ada'].locator('.ph7-clk').count() else 'no clock')
    phase('the bell', bell, host)
    def leave_end():
        if LATE: return
        pg = G['ben']; pg.get_by_role('button', name='Leave room').first.click(); pg.wait_for_timeout(500); shot(pg, 'ben leave modal')
        check('leaving asks first', pg.get_by_role('alertdialog', name='Leave the room?').is_visible())
        pg.get_by_role('button', name='Stay').click(); pg.wait_for_timeout(300); check('Stay keeps the guest in', pg.get_by_role('heading', name='Leave the room?').count() == 0 and pg.get_by_role('button', name='Leave room').first.is_visible())
        pg.get_by_role('button', name='Leave room').first.click(); pg.get_by_role('button', name='Leave room').last.click(); pg.wait_for_timeout(2500); shot(pg, 'ben left')
        check('after Leave room the guest is told they left', pg.get_by_role('heading', name='You left the room').is_visible())
        host.wait_for_timeout(3000)
        # the host ends the event from the bottom dock (R427), with a confirm
        shot(host, 'dock with end event'); check('End event is a key in the bottom dock, and the header no longer carries the event and recording rows', host.locator('#pdDock #v7EndKey').is_visible() and 'Recording the program' not in host.locator('#v7Session').inner_text() if host.locator('#v7Session').count() else True)
        host.locator('#v7EndKey').click(); host.wait_for_timeout(500); shot(host, 'end event modal')
        check('ending asks first', host.get_by_role('alertdialog', name='End the event for everyone?').is_visible())
        host.get_by_role('button', name='End event').last.click(); host.wait_for_timeout(4000)
        G['ada'].wait_for_timeout(1500); shot(G['ada'], 'ada event over')
        check('the guest is told the event is over', G['ada'].get_by_role('heading', name='The show is over').is_visible())
    phase('leave and end', leave_end, host)
    log('RESULT invite %dx%d: %d ok, %d FAIL' % (W, H, len(OK), len(ERR)))
    for e in ERR: log('  -', e)
    host_ctx.close()
    for pg in G.values(): pg.context.close()
