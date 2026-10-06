# THE PAPER WALK (teammate line, R421). The founder's Paper over LiveKit: a host and two guests, each in a brand-new browser
# profile on their own computer (desktop windows; no phones this time), on the dev server (scripts/dev-restart.sh: app
# 4173, pass site 4174, LiveKit). Only what is on screen drives the flow; bridges are read for checks.
#   host: New contest → Paper (the only Paper: no venue behind it) → Host only → Create → two passes
#   guests: pass → Take my seat → camera → I'm ready → the door
#   host: Accept all → Go live → bell
#   guests: their own Paper terminal (the founder's) → Long and Short from their own ticket → fills on their own account
#   checks: no bot trades a guest's seat; each guest receives only their own account; the stage ranks the guests;
#           the host reloads mid-round and every account and position comes back; End event
import sys, os, re, shutil, json, urllib.request
from playwright.sync_api import sync_playwright
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1440, 900)
ROOT = __import__('pathlib').Path(__file__).resolve().parents[2].as_posix(); BASE = os.environ.get('ED_BASE', 'http://localhost:4173')
os.makedirs('shots', exist_ok=True)
for f in os.listdir('shots'):
    if f.startswith('paper_'): os.remove(os.path.join('shots', f))
N = [0]; ERR = []; OK = []
def log(*a): print(' '.join(str(x) for x in a), flush=True)
def shot(pg, what):
    N[0] += 1; pg.screenshot(path='shots/paper_%03d_%s.png' % (N[0], re.sub(r'[^a-z0-9]+', '-', what.lower()).strip('-')))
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
def told(pg, pat):
    """a notification was shown (they leave after a few seconds, so the component's recent list is read)"""
    return any(re.search(pat, t, re.I) for t in pg.evaluate("(TOAST7._S.log || []).map(x => x.text)"))
def profile(n):
    p = ROOT + '/.tmp/paper_profile_' + n; shutil.rmtree(p, ignore_errors=True); return p
GACC = "(() => { const m = PAPERLK7._GS.seat && PAPERLK7._GS.seat.model; return m ? { me: m.me, ids: Object.keys(m.accounts), acct: m.accounts[m.me] || null, bout: m.bout.state, standings: (m.standings || []).length } : null; })()"
HACC = "(() => { const h = PAPERV7.host(); if (!h) return null; return Object.values(h.E.accounts).map(a => ({ seat: a.seat, name: a.name, kind: a.kind, fills: a.fills, pos: Object.keys(a.positions).filter(s => a.positions[s].qty).length, eq: Math.round((a.realized - a.fees) * 100) / 100 })).concat([{ bots: h.E.bots.map(b => b.id) }]); })()"
with sync_playwright() as p:
    host_ctx = p.chromium.launch_persistent_context(profile('host'), viewport={'width': W, 'height': H}, args=ARGS, permissions=['camera', 'microphone'])
    host = host_ctx.pages[0]; host.on('pageerror', lambda e: ERR.append('host pageerror: ' + str(e)[:200]))
    G = {}
    for n in ('ada', 'ben'):
        c = p.chromium.launch_persistent_context(profile(n), viewport={'width': 1440, 'height': 900} if n == 'ada' else {'width': 1280, 'height': 800}, args=ARGS, permissions=['camera', 'microphone'])
        G[n] = c.pages[0]; G[n].on('pageerror', lambda e, n=n: ERR.append(n + ' pageerror: ' + str(e)[:200]))
    S = {}
    host.goto(BASE); host.wait_for_timeout(2500)

    def newc():
        host.get_by_role('button', name='New contest').first.click(); host.wait_for_timeout(800)
        d = host.get_by_role('dialog', name='New contest'); S['d'] = d
        txt = d.inner_text(); check('New contest never names a paper app or venue: just Paper', 'EarnDuel Paper' not in txt, '')
        pc = d.get_by_role('radio', name=re.compile('^Paper')); pc.click(); host.wait_for_timeout(400)
        check('Paper says everyone trades on the Paper terminal from their own computer', pc.get_by_text(re.compile('from their own computer')).is_visible(), pc.inner_text().replace('\n', ' '))
        d.get_by_role('radio', name=re.compile('^A venue')).click(); host.wait_for_timeout(400); check('A venue lists partners only (no paper venue)', 'EarnDuel Paper' not in d.inner_text())
        pc.click(); host.wait_for_timeout(300); shot(host, 'new contest paper')
        f = d.get_by_role('listbox', name='FIELD'); f.focus(); host.keyboard.press('Home'); host.keyboard.press('ArrowDown'); host.wait_for_timeout(300)
        d.get_by_role('textbox', name='Name').fill('Paper Night'); d.get_by_role('radio', name=re.compile('^Host only')).click(); host.wait_for_timeout(200)
        check('Host only is selected', d.get_by_role('radio', name=re.compile('^Host only')).get_attribute('aria-checked') == 'true')
        d.get_by_role('button', name='Create the room').click(); host.wait_for_timeout(1500)
        check('the room is host-only (the host has no seat)', host.evaluate("ROOM7.cur().role") == 'host', host.evaluate("ROOM7.cur().role"))
        check('the room is Paper on the service (no venue)', host.evaluate("ROOM7.cur().play === 'paper' && !ROOM7.cur().venue"), host.evaluate("JSON.stringify({play: ROOM7.cur().play, venue: ROOM7.cur().venue || null})"))
    phase('host: new contest, Paper', newc, host)

    def invite():
        d = S['d']; d.get_by_role('radio', name='Many at once').click(); host.wait_for_timeout(200)
        d.get_by_role('textbox', name='Guests, one per line').fill('Ada Obi, ada@example.com\nBen Ruiz, ben@example.com'); d.get_by_role('button', name='Send 2 passes').click(); host.wait_for_timeout(5000)
        html = urllib.request.urlopen(BASE + '/__outbox').read().decode(); ids = re.findall(r'href="/__outbox/([a-z0-9_]+)"', html)[:2]
        for i in ids:
            e = urllib.request.urlopen(BASE + '/__outbox/' + i).read().decode(); m = re.search(r'href="([^"]*contest=[^"]+)"[^>]*>Open your pass', e.replace('&amp;', '&')); S['link_' + ('ada' if 'invited, Ada' in e else 'ben')] = m.group(1)
            check('the pass email says Paper', 'Paper' in e and 'EarnDuel Paper' not in e)
        check('two pass links', all(S.get('link_' + k) for k in G))
    phase('host: passes', invite, host)

    def guests():
        for n, pg in G.items():
            pg.goto(S['link_' + n]); pg.get_by_role('button', name='Take my seat').wait_for(timeout=15000); pg.get_by_role('button', name='Take my seat').click(); pg.wait_for_timeout(2500)
        check('a Paper guest goes straight to the camera step (no account to make)', G['ada'].get_by_role('button', name='I’m ready').is_visible())
        for n, pg in G.items(): pg.get_by_role('button', name='I’m ready').click(); pg.wait_for_timeout(1500)
        shot(G['ada'], 'ada at the door')
        check('the guest console says the terminal opens when let in', G['ada'].get_by_text('Your Paper terminal opens when the host lets you in').is_visible())
    phase('guests: seat, camera, ready', guests, G.get('ada'))

    def door():
        d = S['d']; host.wait_for_timeout(3000); d.get_by_role('tab', name=re.compile('^Door')).click(); host.wait_for_timeout(1500); d.get_by_role('button', name=re.compile('^Accept all')).click(); host.wait_for_timeout(3500)
        check('both guests are in', all(pg.get_by_text(re.compile('^You’re in$')).first.is_visible() for pg in G.values()))
        d.get_by_role('button', name=re.compile('^Next: Go live')).click(); host.wait_for_timeout(600); shot(host, 'go live summary')
        check('the summary says every player trades on their own Paper terminal', d.get_by_text(re.compile('own Paper terminal')).first.is_visible())
        d.get_by_role('button', name='Rules').click(); host.wait_for_timeout(500); rd = host.get_by_role('dialog', name='How this contest works'); shot(host, 'host rules')
        rt = rd.inner_text(); check('the host\'s Rules: realised profit, the final of 2, 30 minutes, $10,000, the 15% limit, nothing about SIMULATED', all(x in rt for x in ['realised profit', 'the final, 30 minutes, 2 players', '$10,000', '15%']) and 'SIMULATED' not in rt, rt[:160].replace('\n', ' | '))
        rd.get_by_role('button', name='Got it').click(); host.wait_for_timeout(300)
        d.get_by_role('button', name=re.compile('^Go live')).click(); host.wait_for_timeout(6000); shot(host, 'doors open')
        for n, pg in G.items(): pg.wait_for_timeout(500)
        ad = G['ada']; ad.wait_for_timeout(4000); shot(ad, 'ada terminal before the bell')
        ad.get_by_role('button', name='Rules').click(); ad.wait_for_timeout(500); gd = ad.get_by_role('dialog', name='How this contest works'); shot(ad, 'ada rules')
        check('the guest\'s Rules match the host\'s (same room, same text)', gd.is_visible() and 'realised profit' in gd.inner_text() and 'the final, 30 minutes, 2 players' in gd.inner_text() and 'Paper Night' in gd.inner_text())
        ad.keyboard.press('Escape'); ad.wait_for_timeout(300); check('Escape closes the Rules', gd.count() == 0)
        a = ad.evaluate(GACC); check('the guest has their own Paper terminal, fed by the host', ad.locator('#ph7PSlot .pk-ticket').count() == 1 and a and a['me'], json.dumps(a))
        check('the guest receives only their own account', a and a['ids'] == [a['me']], json.dumps(a and a['ids']))
        hs = host.evaluate(HACC); check('the engine has both guests as people, and no bot on their seats', hs and sum(1 for x in hs if x.get('kind') == 'human') == 2 and not hs[-1]['bots'], json.dumps(hs))
    phase('host: accept, go live', door, host)

    def bell():
        host.get_by_role('button', name=re.compile('^Ring')).first.click(); host.wait_for_timeout(1500)
        b = host.get_by_role('button', name='Ring anyway')
        if b.count() and b.first.is_visible(): b.first.click()
        host.wait_for_timeout(22000); shot(host, 'after the bell')
        ad, bn = G['ada'], G['ben']
        check('the round is live on the guest\'s terminal', (ad.evaluate(GACC) or {}).get('bout') == 'live', json.dumps(ad.evaluate(GACC)))
        ad.locator('#ph7PSlot [data-stop="0"]').click(); ad.locator('#ph7PSlot [data-tp="0"]').click(); ad.locator('#ph7PSlot .pk-seg [data-side="buy"]').click(); ad.wait_for_timeout(200); ad.locator('#ph7PSlot .pk-go').click(); ad.wait_for_timeout(2500); shot(ad, 'ada longed')
        bn.locator('#ph7PSlot [data-stop="0"]').click(); bn.locator('#ph7PSlot [data-tp="0"]').click(); bn.locator('#ph7PSlot .pk-seg [data-side="sell"]').click(); bn.wait_for_timeout(200); bn.locator('#ph7PSlot .pk-go').click(); bn.wait_for_timeout(2500); shot(bn, 'ben shorted')
        a, b2 = ad.evaluate(GACC), bn.evaluate(GACC)
        check('Ada\'s own order filled on her own account', a and a['acct'] and a['acct']['fills'] >= 1 and len(a['acct']['positions']) >= 1, json.dumps(a and a['acct'] and {k: a['acct'][k] for k in ('fills', 'equity')}))
        check('Ben\'s own order filled on his own account', b2 and b2['acct'] and b2['acct']['fills'] >= 1 and b2['acct']['positions'][0]['qty'] < 0, json.dumps(b2 and b2['acct'] and b2['acct']['positions']))
        check('each guest still sees only their own account', a['ids'] == [a['me']] and b2['ids'] == [b2['me']] and a['me'] != b2['me'])
        f = host.evaluate("PAPERV7.host().snapshot(false).feed"); check('Paper trades on live Phoenix prices (not rehearsal prices)', f['source'] == 'phoenix' and f['books'] > 0, json.dumps({k: f[k] for k in ('source', 'label', 'books', 'fellBack')}))
        check('the terminal says PAPER MONEY, never SIMULATED', 'SIMULATED' not in ad.locator('#ph7PSlot').inner_text() and 'PAPER MONEY' in ad.locator('#ph7PSlot').inner_text())
        st = host.evaluate("PAPERV7.host().E.standings().map(r => ({ n: r.name, pnl: r.pnl, open: r.open, rank: r.rank }))"); check('the rank is realised profit (ordered by closed-trade profit)', all(st[i]['pnl'] >= st[i + 1]['pnl'] for i in range(len(st) - 1)) and all('pnl' in r for r in st), json.dumps(st))
        hs = host.evaluate(HACC); check('the host engine holds both guests\' fills (people, not bots)', all(x['fills'] >= 1 for x in hs if x.get('kind') == 'human') and not hs[-1]['bots'], json.dumps(hs))
        host.wait_for_timeout(2000); rows = host.evaluate("(STAGEGRID.rows() || []).map(r => ({ n: r.seat.name, t: r.book.trades, paper: !!r.paper }))")
        check('the stage ranks the two guests from the Paper engine', len(rows) == 2 and all(r['paper'] and r['t'] >= 1 for r in rows), json.dumps(rows))
        shot(host, 'host stage with guests trading')
    phase('the round: guests trade', bell, host)

    def spectator():
        host.get_by_role('button', name=re.compile('^Watch')).first.click(); host.wait_for_timeout(800)
        url = host.locator('.w7-url').first.input_value(); shot(host, 'host watch card'); check('the watch link names the room on the service', 'rm=rm_' in url, url[:140])
        check('the Watch card says the picture goes over the video link', host.get_by_text(re.compile('over EarnDuel’s video link')).first.is_visible())
        host.keyboard.press('Escape'); host.wait_for_timeout(300)
        sc = p.chromium.launch_persistent_context(profile('spec'), viewport={'width': 1280, 'height': 720}, args=ARGS); S['spec'] = sc; sp = sc.pages[0]; sp.on('pageerror', lambda e: ERR.append('spectator pageerror: ' + str(e)[:200]))
        sp.goto(url.replace('http://localhost:4173', BASE).replace('http://127.0.0.1:4173', BASE)); sp.wait_for_timeout(12000); shot(sp, 'spectator watching')
        st = sp.locator('[data-k="state"]').inner_text(); check('the spectator sees the show is live', st == 'LIVE', st)
        vid = sp.evaluate("(() => { const v = document.getElementById('w7Vid'); return v ? { hidden: v.hidden, w: v.videoWidth, h: v.videoHeight, t: v.currentTime } : null; })()")
        check('the spectator plays the program picture on another browser', vid and not vid['hidden'] and vid['w'] >= 320, json.dumps(vid))
        sp.wait_for_timeout(2500); v2 = sp.evaluate("document.getElementById('w7Vid').currentTime"); check('the picture keeps playing', vid and v2 > vid['t'], '%s → %s' % (vid and vid['t'], v2))
        bd = sp.locator('[data-k="board"]').inner_text(); check('the spectator sees the standings with both players', 'Ada' in bd and 'Ben' in bd, bd.replace('\n', ' | '))
        sp.get_by_role('button', name='Rules').click(); sp.wait_for_timeout(800); shot(sp, 'spectator rules'); sdl = sp.get_by_role('dialog', name='How this contest works'); check('a spectator can read the Rules', sdl.count() == 1 and 'realised profit' in sdl.inner_text(), sp.evaluate("typeof RULES7 + ' ' + !!document.querySelector('.ru7')")); sp.keyboard.press('Escape')
        sw = sc.new_page(); sw.goto(url.replace('http://localhost:4173', BASE).replace(BASE + '/#', BASE + '/watch#')); sw.wait_for_timeout(12000); shot(sw, 'spectator on the standalone watch page')
        vw = sw.evaluate("(() => { const v = document.getElementById('w7Vid'); return v ? { hidden: v.hidden, w: v.videoWidth } : null; })()"); check('the published watch page (/watch) plays the program too', vw and not vw['hidden'] and vw['w'] >= 320, json.dumps(vw))
        tr = sp.evaluate("(() => { try { const r = WATCH7 && null; } catch (e) {} const v = document.getElementById('w7Vid'); return v && v.srcObject ? v.srcObject.getTracks().map(t => t.kind) : []; })()")
        check('the spectator receives only the program (one video, its sound), no player camera', tr.count('video') == 1, json.dumps(tr))
    phase('a spectator on the watch link', spectator, host)

    def reload():
        before = {x['seat']: (x['fills'], x['pos']) for x in host.evaluate(HACC) if x.get('seat')}
        log('   dbg ls:', host.evaluate("JSON.stringify(Object.keys(localStorage).map(k => [k, (localStorage.getItem(k) || '').length]).sort((a, b) => b[1] - a[1]).slice(0, 8))"), host.evaluate("location.hash"))
        host.wait_for_timeout(2500); host.reload(); host.wait_for_timeout(9000); shot(host, 'host reloaded')
        log('   dbg:', host.evaluate("JSON.stringify({R: RESUME7._S.did, pend: RESUME7.pending(), HS: {restored: PAPERLK7._HS.restored}, key: (localStorage.getItem('ed.v7.paper') || '').slice(0, 160), id: __V7.contest().id, st: __V7.contest().startedAt, play: __V7.contest().play, rs: PAPERV7.RS.round, bout: PAPERV7.host() && PAPERV7.host().E.bout})"))
        after = {x['seat']: (x['fills'], x['pos']) for x in (host.evaluate(HACC) or []) if x.get('seat')}
        check('after the host reloads every account, fill and position is back', before and all(after.get(k, (0, 0))[0] >= v[0] and after.get(k, (0, 0))[1] == v[1] for k, v in before.items()), json.dumps({'before': before, 'after': after}))
        ad = G['ada']; ad.wait_for_timeout(3000); a = ad.evaluate(GACC)
        check('the guest\'s terminal is fed again with their positions', a and a['acct'] and len(a['acct']['positions']) >= 1 and a['bout'] == 'live', json.dumps(a and a['acct'] and len(a['acct']['positions'])))
        ad.reload(); ad.wait_for_timeout(9000); a = ad.evaluate(GACC); shot(ad, 'ada reloaded')
        check('after the guest reloads their terminal and positions come back', a and a['acct'] and len(a['acct']['positions']) >= 1, json.dumps(a and a['me']))
        ad.locator('#ph7PSlot .pk-seg [data-side="buy"]').click(); ad.locator('#ph7PSlot .pk-go').click(); ad.wait_for_timeout(2500)
        a2 = ad.evaluate(GACC); check('the guest can trade again after both reloads', a2 and a2['acct']['fills'] > a['acct']['fills'], '%s → %s' % (a['acct']['fills'], a2 and a2['acct']['fills']))
    phase('returning: reloads mid round', reload, host)

    def drop_and_leave():
        bn = G['ben']; S['ben_ctx'] = bn.context
        ctx = bn.context; bn.close(); host.wait_for_timeout(14000); shot(host, 'host after ben closed his tab')
        check('the host is told a guest lost their connection (closed tab)', told(host, 'Ben Ruiz.*lost their connection'), host.evaluate("(TOAST7._S.log || []).slice(-3).map(x => x.text)"))
        bn = ctx.new_page(); G['ben'] = bn; bn.goto(S['link_ben']); bn.wait_for_timeout(15000); shot(bn, 'ben reopened his pass')
        check('reopening the pass link puts the guest back in the show with their terminal', bn.locator('#ph7PSlot .pk-ticket').count() == 1, bn.locator('h1').first.inner_text() if bn.locator('h1').count() else '')
        check('the host is told the guest is back', told(host, 'Ben Ruiz.*is back'))
        bn.locator('#ph7PSlot [data-stop="0"]').click(); bn.locator('#ph7PSlot .pk-seg [data-side="sell"]').click(); bn.locator('#ph7PSlot .pk-go').click(); bn.wait_for_timeout(2500)
        before = [x for x in host.evaluate(HACC) if x.get('name') == 'Ben Ruiz'][0]; check('Ben holds an open position before leaving', before['pos'] >= 1, json.dumps(before))
        bn.get_by_role('button', name='Leave room').first.click(); bn.wait_for_timeout(400); bn.get_by_role('button', name='Leave room').last.click(); host.wait_for_timeout(9000); shot(host, 'host after ben left')
        check('the host is told a guest left the room', told(host, 'Ben Ruiz.*left the room'))
        after = [x for x in host.evaluate(HACC) if x.get('name') == 'Ben Ruiz'][0]; acct = host.evaluate("Object.values(PAPERV7.host().E.accounts).find(a => a.name === 'Ben Ruiz')")
        check('the leaver\'s positions are closed and the account is out', after['pos'] == 0 and acct['locked'] and acct['lockWhy'] == 'LEFT THE ROOM', json.dumps({'pos': after['pos'], 'locked': acct['locked'], 'why': acct['lockWhy']}))
        d = S['d'] if S['d'].is_visible() else None
        host.get_by_role('button', name=re.compile('^Seats')).first.click(); host.wait_for_timeout(800); shot(host, 'seats after leave')
    phase('a guest drops, comes back, then leaves', drop_and_leave, host)

    def end():
        host.get_by_role('button', name=re.compile('^Show')).first.click(); host.wait_for_timeout(700); host.get_by_role('button', name='End event').first.click(); host.wait_for_timeout(500); host.get_by_role('button', name='End event').last.click(); host.wait_for_timeout(3000)
        G['ada'].wait_for_timeout(2500); shot(G['ada'], 'ada over'); check('the guest is told it is over', G['ada'].get_by_role('heading', name='The show is over').is_visible())
    phase('host: end the event', end, host)
    log('RESULT paper %dx%d: %d ok, %d FAIL' % (W, H, len(OK), len(ERR)))
    for e in ERR: log('  -', e)
    host_ctx.close()
    for pg in G.values(): pg.context.close()
    if S.get('spec'): S['spec'].close()
