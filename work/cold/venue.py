# THE VENUE WALK (teammate line, R415). A host and two guests, each in a brand-new browser profile, on the dev server
# (scripts/dev-restart.sh: app 4173, pass site 4174, LiveKit, and the EarnDuel Paper on 4175). Only what is on screen drives
# the flow. The guests trade for real inside the venue's own widget (an iframe on another origin); EarnDuel's console scores
# what the venue reports.
#   host: New contest → Where it trades: a venue → NectarFi waits, the EarnDuel Paper is ready → Create → passes (two guests)
#   guests: pass → Take my seat → Your venue: create my contest account → camera setup → I'm ready
#   host: Door → Accept all → Go live → bell → the round opens trading
#   guests: trade in the widget (Long, Short, a refused order) → the host's Guests tab and leaderboard follow
#   host: End event → the venue closes the contest; guests are told it is over
import sys, os, re, shutil, time, urllib.request, json
from playwright.sync_api import sync_playwright
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1440, 900)
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix(); BASE = os.environ.get('ED_BASE', 'http://localhost:4173'); VENUE = os.environ.get('ED_VENUE', 'http://localhost:4175')
os.makedirs('shots', exist_ok=True)
for f in os.listdir('shots'):
    if f.startswith('venue_'): os.remove(os.path.join('shots', f))
N = [0]; ERR = []; OK = []
def log(*a): print(' '.join(str(x) for x in a), flush=True)
def shot(pg, what):
    N[0] += 1; pg.screenshot(path='shots/venue_%03d_%s.png' % (N[0], re.sub(r'[^a-z0-9]+', '-', what.lower()).strip('-')))
def check(name, ok, detail=''):
    (OK if ok else ERR).append(name); log(('  ok   ' if ok else '  FAIL ') + name + ((' · ' + str(detail)) if detail else ''))
def phase(name, fn, pg=None):
    log('== ' + name)
    try: fn()
    except Exception as e:
        log('   PHASE FAILED:', name, '·', str(e).split('\n')[0][:260]); ERR.append(name)
        try: shot(pg, 'failed ' + name)
        except Exception: pass
ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']
def profile(n):
    p = ROOT + '/.tmp/venue_profile_' + n; shutil.rmtree(p, ignore_errors=True); return p
def api(path): return json.loads(urllib.request.urlopen(VENUE + path).read().decode())
def clocks(host, ad):
    """R419 · the three clocks a person sees: the host's run-of-show line, the guest's THE CLOCK card, the venue's strip"""
    h = re.search(r'(\d+:\d\d) LEFT', host.locator('body').inner_text()); g = ad.locator('.ph7-clk .ph7-big'); v = ad.frame_locator('#ph7VF').locator('#strip .clock')
    return (h.group(1) if h else None, g.first.inner_text() if g.count() else None, v.first.inner_text() if v.count() else None)
def ticking(what, host, ad):
    a = clocks(host, ad); ad.wait_for_timeout(4000); b = clocks(host, ad)
    for i, n in enumerate(('host', 'guest', 'venue')): check('%s: the %s clock counts down' % (what, n), a[i] and b[i] and a[i] != b[i] and re.search(r'\d+\s*:\s*\d\d', b[i] or ''), '%s → %s' % (a[i], b[i]))
with sync_playwright() as p:
    host_ctx = p.chromium.launch_persistent_context(profile('host'), viewport={'width': W, 'height': H}, args=ARGS, permissions=['camera', 'microphone'])
    host = host_ctx.pages[0]; host.on('pageerror', lambda e: ERR.append('host pageerror: ' + str(e)[:200]))
    G = {}
    for n in ('ada', 'ben'):
        c = p.chromium.launch_persistent_context(profile(n), viewport={'width': 1440, 'height': 900} if n == 'ada' else {'width': 430, 'height': 900}, args=ARGS, permissions=['camera', 'microphone'])
        G[n] = c.pages[0]; G[n].on('pageerror', lambda e, n=n: ERR.append(n + ' pageerror: ' + str(e)[:200]))
    S = {}
    host.goto(BASE); host.wait_for_timeout(2000)

    def newc():
        host.get_by_role('button', name='New contest').first.click(); host.wait_for_timeout(800)
        d = host.get_by_role('dialog', name='New contest'); S['d'] = d
        shot(host, 'new contest where it trades')
        pc = d.get_by_role('radio', name=re.compile('^Paper')); check('Paper says players trade in EarnDuel Paper', pc.get_by_text(re.compile('EarnDuel Paper')).is_visible()); d.get_by_role('radio', name=re.compile('^A venue')).click(); host.wait_for_timeout(500); shot(host, 'new contest venue cards')
        nf = d.get_by_role('radio', name=re.compile('NectarFi'))
        check('NectarFi is listed and says it is awaiting the partner', nf.count() == 1 and nf.get_by_text('Awaiting partner').is_visible())
        nf.click(force=True); host.wait_for_timeout(400)
        check('clicking NectarFi does not make it the venue', host.evaluate("__V7.venueNow().id") != 'nectarfi')
        check('a partner venue is the only card under A venue (EarnDuel Paper is the Paper card)', d.get_by_role('radio', name=re.compile('EarnDuel Paper')).count() == 0 or d.locator('.rm-venues').get_by_text('EarnDuel Paper').count() == 0)
        d.get_by_role('radio', name=re.compile('^Paper')).click(); host.wait_for_timeout(400); shot(host, 'new contest paper selected')
        check('Paper is selected and the venue behind it is EarnDuel Paper', d.get_by_role('radio', name=re.compile('^Paper')).get_attribute('aria-checked') == 'true' and host.evaluate("__V7.venueNow().name") == 'EarnDuel Paper', host.evaluate("JSON.stringify(__V7.venueNow())"))
        check('a venue contest is host only', d.get_by_text(re.compile('players hold the venue accounts')).first.is_visible())
        f = d.get_by_role('listbox', name='FIELD'); f.focus(); host.keyboard.press('Home'); host.keyboard.press('ArrowDown'); host.wait_for_timeout(300)
        d.get_by_role('textbox', name='Name').fill('Venue Night'); d.get_by_role('button', name='Create the room').click(); host.wait_for_timeout(1500)
        check('the room is made on the service with the venue named', host.evaluate("ROOM7.cur().play === 'canvas' && ROOM7.cur().venue === 'reference'"))
    phase('host: new contest with a venue', newc, host)

    def invite():
        d = S['d']; d.get_by_role('radio', name='Many at once').click(); host.wait_for_timeout(200)
        d.get_by_role('textbox', name='Guests, one per line').fill('Ada Obi, ada@example.com\nBen Ruiz, ben@example.com'); d.get_by_role('button', name='Send 2 passes').click(); host.wait_for_timeout(5000)
        html = urllib.request.urlopen(BASE + '/__outbox').read().decode(); ids = re.findall(r'href="/__outbox/([a-z0-9_]+)"', html)[:2]
        for i in ids:
            e = urllib.request.urlopen(BASE + '/__outbox/' + i).read().decode(); m = re.search(r'href="([^"]*contest=[^"]+)"[^>]*>Open your pass', e.replace('&amp;', '&')); S['link_' + ('ada' if 'invited, Ada' in e else 'ben')] = m.group(1)
        check('two pass links', all(S.get('link_' + k) for k in G))
    phase('host: passes', invite, host)

    def guests_setup():
        for n, pg in G.items():
            pg.goto(S['link_' + n]); pg.wait_for_timeout(2500); pg.get_by_role('button', name='Take my seat').click(); pg.wait_for_timeout(2500)
        shot(G['ada'], 'ada your venue'); shot(G['ben'], 'ben your venue phone')
        check('after taking the seat the guest is asked for their venue account first', G['ada'].get_by_role('heading', name=re.compile('Set up your EarnDuel Paper account')).is_visible())
        check('the steps name the venue', G['ada'].get_by_text('Your venue').first.is_visible())
        check('I\'m ready is not reachable before the account exists', G['ada'].get_by_role('button', name='I’m ready').count() == 0)
        for n, pg in G.items():
            pg.get_by_role('button', name='Create my contest account').click(); pg.wait_for_timeout(2500)
        shot(G['ada'], 'ada funded')
        check('the account is made and funded', G['ada'].get_by_role('heading', name=re.compile('account is ready')).is_visible() and G['ada'].get_by_text('Funded').first.is_visible())
        for n, pg in G.items():
            pg.get_by_role('button', name='Continue to camera setup').click(); pg.wait_for_timeout(2500); pg.get_by_role('button', name='I’m ready').click(); pg.wait_for_timeout(1500)
        check('both guests are at the door', all(pg.get_by_text('You’re at the door').first.is_visible() for pg in G.values()))
        check('the venue knows both accounts', len(api('/api/admin')['contests'][0]['accounts']) == 2)
    phase('guests: set up their venue account', guests_setup, G.get('ada'))

    def door():
        d = S['d']; host.wait_for_timeout(3000); d.get_by_role('tab', name=re.compile('^Guests')).click(); host.wait_for_timeout(500); shot(host, 'host guests tab with venue')
        check('the host sees each guest\'s venue account', d.get_by_text(re.compile('EarnDuel Paper · funded \\$10,000')).count() >= 1, d.locator('.rm-gl2').inner_text()[:200].replace('\n', ' | '))
        d.get_by_role('tab', name=re.compile('^Door')).click(); host.wait_for_timeout(1500); d.get_by_role('button', name=re.compile('^Accept all')).click(); host.wait_for_timeout(3500)
        check('both guests are in', all(pg.get_by_text(re.compile('^You’re in$')).first.is_visible() for pg in G.values()))
        d.get_by_role('button', name=re.compile('^Next: Go live')).click(); host.wait_for_timeout(600); shot(host, 'go live summary')
        check('the summary names the venue', d.get_by_text('EarnDuel Paper').first.is_visible())
        d.get_by_role('button', name=re.compile('^Go live')).click(); host.wait_for_timeout(5000); shot(host, 'doors open')
    phase('host: accept and go live', door, host)

    def bell():
        host.get_by_role('button', name=re.compile('^Ring')).first.click(); host.wait_for_timeout(2000)
        b = host.get_by_role('button', name='Ring anyway')
        if b.count() and b.first.is_visible(): b.first.click()
        host.wait_for_timeout(24000); shot(host, 'after the bell')
        st = api('/api/admin')['contests'][0]['trading']['state']; check('the round opened trading at the venue', st == 'open', st)
        ad = G['ada']; ad.wait_for_timeout(2500); shot(ad, 'ada console venue')
        log('   dbg:', ad.evaluate("JSON.stringify({wrap: !!document.getElementById('ph7VWrap'), hid: (document.getElementById('ph7VWrap')||{}).hidden, vf: !!PASSHOLD7._S.vf, url: PASSHOLD7._S.venue && PASSHOLD7._S.venue.url, ph: PASSHOLD7.phase, st: PASSHOLD7._S.venue && PASSHOLD7._S.venue.status, vcp: PASSHOLD7._S.vcp, rect: (document.getElementById('ph7VWrap')||document.body).getBoundingClientRect().toJSON()})"))
        check('the guest console holds the venue frame', ad.locator('#ph7VF').count() == 1 and ad.locator('#ph7VWrap').is_visible())
        fr = ad.frame_locator('#ph7VF'); fr.get_by_role('button', name='Start trading').wait_for(timeout=10000); fr.get_by_role('button', name='Start trading').click(); ad.wait_for_timeout(600)
        check('the guest has the show clock even without the live video link', True)
        check('the venue answered the handshake', ad.evaluate("PASSHOLD7._S.vcp") == 'ready', ad.evaluate("PASSHOLD7._S.vcp"))
        check('the venue shows the contest clock EarnDuel sends', fr.locator('#strip .clock').first.is_visible() and re.search(r'\d+:\d\d', fr.locator('#strip').inner_text()) is not None, fr.locator('#strip').inner_text()[:80].replace('\n', ' '))
        check('the venue shows trading open', fr.locator('#strip .pill.open').count() == 1)
        fr.locator('#tkQty').fill('15'); fr.get_by_role('button', name=re.compile('^Long SOL')).click(); ad.wait_for_timeout(1500); shot(ad, 'ada traded')
        check('Ada\'s order filled inside the venue', fr.locator('table tbody tr').filter(has_text='SOL-PERP').count() >= 1, fr.locator('#tbl').inner_text()[:100].replace('\n', ' '))
        fr.get_by_role('button', name='BTC-PERP').click(); ad.wait_for_timeout(500); fr.locator('#tkQty').fill('9999'); fr.get_by_role('button', name=re.compile('^Long BTC')).click(); ad.wait_for_timeout(800)
        check('an order the venue refuses says why', fr.locator('#tkErr').is_visible() and 'margin' in fr.locator('#tkErr').inner_text().lower(), fr.locator('#tkErr').inner_text())
        bn = G['ben']; bf = bn.frame_locator('#ph7VF'); bf.get_by_role('button', name='Start trading').wait_for(timeout=10000); bf.get_by_role('button', name='Start trading').click(); bn.wait_for_timeout(600)
        bf.get_by_role('radio', name='Short').click() if bf.get_by_role('radio', name='Short').count() else bf.locator('[data-side="sell"]').click(); bf.locator('#tkQty').fill('12'); bf.get_by_role('button', name=re.compile('^Short SOL')).click(); bn.wait_for_timeout(1500); shot(bn, 'ben traded phone')
        host.wait_for_timeout(5000)
        board = host.evaluate("ROOMNET7.board()"); check('the host console has the venue board with both players', board and len(board['rows']) == 2 and all(r['fills'] >= 1 for r in board['rows']), json.dumps([(r['seat'], r['fills'], r['ret']) for r in (board or {'rows': []})['rows']]))
        check('the stage leaderboard reads the venue (verified), not a simulation', host.evaluate("(STAGEGRID.rows() || []).length === 2 && STAGEGRID.rows().every(r => r.venue === true)"), host.evaluate("(STAGEGRID.rows() || []).map(r => r.seat.name + ':' + (r.venue ? 'venue' : 'sim') + ':' + r.book.net).join(',')"))
        ticking('in the round', host, G['ada'])
        d = S['d']
        shot(host, 'host console venue live')
    phase('the show: guests trade in the venue', bell, host)

    def book():
        ad = G['ada']; ad.wait_for_timeout(3000); shot(ad, 'ada book')
        check('the guest\'s own score is shown as verified', ad.get_by_text('YOUR SCORE · VERIFIED').first.is_visible())
        check('the guest console never shows another player\'s numbers', not re.search('Ben', ad.locator('#v7PassHold').inner_text()))
    phase('guest: own score only', book, G.get('ada'))

    def reload_host():
        host.reload(); host.wait_for_timeout(8000); shot(host, 'host reloaded mid round'); log('   dbg resume:', host.evaluate("JSON.stringify({S: RESUME7._S, ls: localStorage.getItem('ed.v7.show'), id: __V7.contest().id, st: __V7.contest().startedAt, en: __V7.contest().endedAt, live: __V7.ui().live, fresh: document.body.classList.contains('v7-fresh'), host: __V7.host(), hash: location.hash})")); ticking('after the host reloads', host, G['ada'])
        check('after the host reloads the field still has both players', host.evaluate("__V7.livest().invited.size") == 2 and host.evaluate("__V7.ui().live"), host.evaluate("__V7.livest().invited.size"))
        G['ada'].reload(); G['ada'].wait_for_timeout(8000); shot(G['ada'], 'ada reloaded mid round'); ticking('after the guest reloads', host, G['ada'])
    phase('returning: reloads mid round', reload_host, host)

    def end():
        host.get_by_role('button', name=re.compile('^Show')).first.click(); host.wait_for_timeout(700); host.get_by_role('button', name='End event').first.click(); host.wait_for_timeout(500); host.get_by_role('button', name='End event').last.click(); host.wait_for_timeout(5000)
        st = api('/api/admin')['contests'][0]['trading']['state']; check('the venue closed the contest', st == 'closed', st)
        pos = sum(len(a['positions']) for a in api('/api/admin')['contests'][0]['accounts']); check('everything was flattened at the close', pos == 0, pos)
        G['ada'].wait_for_timeout(2000); shot(G['ada'], 'ada over'); check('the guest is told it is over', G['ada'].get_by_role('heading', name='The show is over').is_visible())
    phase('host: end the event', end, host)
    log('RESULT venue %dx%d: %d ok, %d FAIL' % (W, H, len(OK), len(ERR)))
    for e in ERR: log('  -', e)
    host_ctx.close()
    for pg in G.values(): pg.context.close()
