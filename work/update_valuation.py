#!/usr/bin/env python3
"""Re-run the EarnDuel Build Valuation after new work ships.

Pipeline (unchanged since 2 Oct 2026):
  valuation.json  -- inputs + every derived figure (the page's `D` object)
  val.src.html    -- the page template; {{DATA}} = valuation.json, {{MARK}} = the EarnDuel
                     mark <symbol> (copied from the current published page), {{K:name}} = counts
  -> earnduel-build-valuation.html (scratchpad) and /Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-build-valuation.html

Usage
  python3 update_valuation.py ships.json      # append a batch of shipped work, recompute, render, check
  python3 update_valuation.py --render        # just re-render from valuation.json
  python3 update_valuation.py --selftest      # recompute the 2 Oct snapshot and diff it
  python3 update_valuation.py --measure       # print file sizes since the last batch (to fill ships.json)
  add --no-check to skip the Playwright check, --no-output to leave /Users/nzubechukwuezudo/Downloads/earnduel/outputs alone.

ships.json (see val_ships_2026-10-03.json):
  {"id": "2026-10-03", "as_of": "3 Oct 2026", "end": "2026-10-03", "since": "2 Oct",
   "headline": "...",
   "items": [{"id","date","title","what","rules","refs",
              "app": {"perch-producer-v7.html": bytes},   # de-duplicated authored app code added
              "pipe": bytes, "tests": n, "test_bytes": bytes, "checks": n,
              "words": n, "docs": n, "figma": n, "rules_to": 269}]}
Only app + pipe bytes move the number (COCOMO prices code; design and product follow at 1:7).
Everything else updates the inventory. A batch id already in the ledger is skipped.
"""
import json, os, re, sys, copy, datetime, glob

SP = os.path.dirname(os.path.abspath(__file__))
P = lambda f: os.path.join(SP, f)
OUT = ('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/earnduel-build-valuation.html')

# --- the method, exactly as on the page (fitted to reproduce the 2 Oct figures to the dollar) ---
CHARS, HAIRCUT = 40, 0.20
A, E = 2.94, 1.0997               # COCOMO II nominal effort
C, F = 3.67, 0.28 + 0.2 * (E - 0.91)   # schedule exponent 0.31794 (shown as 0.318)
RATIO = 7                         # 1 designer + 1 product manager per 7 engineers
SCEN = {'none': (1, 1, 1), 'tools': (1.2, 1.35, 1.10), 'native': (3, 4, 2)}  # central, low-cost, high-cost
WDM = 19                          # working days per person-month

BASE_COUNTS = {  # what the 2 Oct page hard-coded
    'checks': 563, 'tests': 174, 'rules': 231, 'words': 153560, 'docs': 28,
    'figma': 205, 'figma_pages': 10}


def rnd(x, n=0):
    """Round half up (as the 2 Oct run did), not Python's half-to-even."""
    from decimal import Decimal, ROUND_HALF_UP
    q = Decimal(1).scaleb(-n)
    v = Decimal(repr(x)).quantize(q, rounding=ROUND_HALF_UP)
    return int(v) if n == 0 else float(v)


def compute(I, markets):
    B = I['app_bytes'] + I['pipe']
    k_exact = B / CHARS / 1000 * (1 - HAIRCUT)
    pe = A * k_exact ** E
    I['ksloc_meas'] = rnd(B / CHARS / 1000, 1)
    I['ksloc'] = rnd(k_exact, 1)
    I['pm_eng'] = rnd(pe, 1)
    I['pm_des'] = I['pm_doc'] = rnd(pe / RATIO, 1)
    I['pm_total'] = rnd(I['pm_eng'] + I['pm_des'] + I['pm_doc'], 1)
    I['founder_pm'] = rnd(I['wd'] / WDM, 2)
    I['tdev_none'] = rnd(C * I['pm_total'] ** F, 1)
    for m in markets:
        lo, mid, hi = m['pm']
        for s, (f, fl, fh) in SCEN.items():
            parts = {k: rnd(I['pm_' + k] / f * mid) for k in ('eng', 'des', 'doc')}
            p = I['pm_total'] / f
            mo = C * p ** F
            m['scen'][s] = {
                'parts': parts, 'total': rnd(p * mid), 'tech': parts['eng'],
                'range': [rnd(I['pm_total'] / fl * lo), rnd(I['pm_total'] / fh * hi)],
                'tech_range': [rnd(I['pm_eng'] / fl * lo), rnd(I['pm_eng'] / fh * hi)],
                'pm': rnd(p, 1), 'months': rnd(mo, 1), 'team': rnd(p / mo, 1),
                'day': rnd(p / mo * mid / WDM), 'team_days': rnd(p * WDM)}
    sens = []
    us_mid = markets[0]['pm'][1]
    for c in (30, 40, 60):
        for h in (0, 20, 40):
            kk = B / c / 1000 * (1 - h / 100)
            pm = A * kk ** E * (RATIO + 2) / RATIO
            sens.append([c, h, rnd(kk, 1), rnd(pm), rnd(pm / 1.2 * us_mid)])
    return I, sens


def recompute(D):
    I, sens = compute(D['inputs'], D['markets'])
    D['sens'] = sens
    D['founder_multiple'] = rnd(I['pm_total'] / I['founder_pm'], 1)
    D['founder_multiple_eng'] = rnd(I['pm_eng'] / I['founder_pm'], 1)
    return D


def snapshot(D):
    I = D['inputs']
    return {'as_of': D.get('as_of', '2 Oct 2026'), 'app_bytes': I['app_bytes'], 'pipe': I['pipe'],
            'ksloc': I['ksloc'], 'pm_total': I['pm_total'], 'cal': I['cal'], 'wd': I['wd'],
            'totals': {m['k']: {s: m['scen'][s]['total'] for s in SCEN} for m in D['markets']},
            'months': {s: D['markets'][0]['scen'][s]['months'] for s in SCEN},
            'counts': dict(D.get('counts', BASE_COUNTS))}


def bootstrap(D):
    """Bring a 2 Oct-style valuation.json up to the ledger format (idempotent)."""
    D.setdefault('as_of', '2 Oct 2026')
    D.setdefault('window', {'start': '2026-08-11', 'end': '2026-10-02'})
    D.setdefault('counts', dict(BASE_COUNTS))
    D.setdefault('ledger', [])
    D.setdefault('history', [])
    return D


def busdays(a, b):  # inclusive
    d, n = a, 0
    while d <= b:
        n += d.weekday() < 5
        d += datetime.timedelta(1)
    return n


def apply_batch(D, S):
    if any(b['id'] == S['id'] for b in D['ledger']):
        print('batch', S['id'], 'already in the ledger; re-rendering only')
        return D
    before = snapshot(D)
    old = copy.deepcopy(D)
    I, cnt = D['inputs'], D['counts']
    for it in S['items']:
        for app, b in (it.get('app') or {}).items():
            I['per'][app] = I['per'].get(app, 0) + b
            I['app_bytes'] += b
        I['pipe'] += it.get('pipe', 0)
        I['tests'] += it.get('test_bytes', 0)
        for k in ('checks', 'tests', 'words', 'docs', 'figma'):
            cnt[k] += it.get(k, 0)
        if it.get('rules_to'):
            cnt['rules'] = max(cnt['rules'], it['rules_to'])
    s0 = datetime.date.fromisoformat(D['window']['start'])
    e1 = datetime.date.fromisoformat(S['end'])
    D['window']['end'] = S['end']
    I['cal'] = (e1 - s0).days + 1
    I['wd'] = busdays(s0, e1)
    D['as_of'] = S['as_of']
    recompute(D)
    # value each item: the batch's change in every market and scenario, shared by valued bytes
    vb = [sum((it.get('app') or {}).values()) + it.get('pipe', 0) for it in S['items']]
    tot = sum(vb) or 1
    for it, b in zip(S['items'], vb):
        it['valued_bytes'] = b
        it['value'] = {m['k']: {s: rnd((m['scen'][s]['total'] - o['scen'][s]['total']) * b / tot)
                                for s in SCEN} for m, o in zip(D['markets'], old['markets'])}
    big = max(range(len(vb)), key=lambda i: vb[i])  # rounding remainder goes to the largest item
    for m, o in zip(D['markets'], old['markets']):
        for s in SCEN:
            d = m['scen'][s]['total'] - o['scen'][s]['total']
            S['items'][big]['value'][m['k']][s] += d - sum(it['value'][m['k']][s] for it in S['items'])
    if not D['history']:
        D['history'].append(before)
    D['history'].append(snapshot(D))
    batch = {k: S[k] for k in ('id', 'as_of', 'since', 'headline') if k in S}
    batch['items'] = S['items']
    D['ledger'].append(batch)
    return D


def fmt_month(d):
    return f"{d.day} {d.strftime('%B')} {d.year}"


def render(D, write_output=True):
    src = open(P('val.src.html')).read()
    # the mark symbol is not in the template; take it from the current published page
    cur = open(OUT).read() if os.path.exists(OUT) else open(P('earnduel-build-valuation.html')).read()
    mk = re.search(r'<symbol id="ed-mark".*?</symbol>', cur, re.S).group(0)
    cnt, I = D['counts'], D['inputs']
    end = datetime.date.fromisoformat(D['window']['end'])
    K = {'asof': D['as_of'], 'end_long': fmt_month(end), 'cal': I['cal'], 'wd': I['wd'],
         'tools_mo': round(D['markets'][0]['scen']['tools']['months']),
         'checks': cnt['checks'], 'tests': cnt['tests'], 'rules': cnt['rules'],
         'words': f"{cnt['words']:,}", 'docs': cnt['docs'], 'figma': cnt['figma'],
         'figma_pages': cnt['figma_pages']}
    out = src.replace('{{MARK}}', mk).replace('{{DATA}}', json.dumps(D, indent=1))
    out = re.sub(r'\{\{K:(\w+)\}\}', lambda m: str(K[m.group(1)]), out)
    assert not re.search(r'\{\{(K:|DATA|MARK)', out), 'unfilled placeholder'
    open(P('earnduel-build-valuation.html'), 'w').write(out)
    if write_output:
        open(OUT, 'w').write(out)
    print('rendered', len(out), 'bytes', '(and outputs)' if write_output else '(scratchpad only)')


def check(path):
    from playwright.sync_api import sync_playwright
    import pathlib
    ok = True
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for w, cs in [(400, 'dark'), (400, 'light'), (1100, 'dark'), (1100, 'light')]:
            pg = b.new_page(viewport={'width': w, 'height': 900}, color_scheme=cs)
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(pathlib.Path(path).as_uri())
            pg.wait_for_timeout(700)
            sw = pg.evaluate('document.documentElement.scrollWidth')
            for k in ['uk', 'ee', 'ng', 'us']:
                pg.click(f'#mkts [data-m="{k}"]')
            rows = pg.evaluate("document.querySelectorAll('#tChg tbody tr').length")
            good = not errs and sw <= w
            ok &= good
            print(f'{w}px {cs}: scrollWidth {sw}, errors {errs or 0}, change rows {rows}', 'OK' if good else 'FAIL')
            pg.screenshot(path=P(f'val_{w}_{cs}.png'), full_page=True)
        b.close()
    return ok


def measure(D):
    """Sizes a ships.json is built from: compare with the numbers recorded in the last batch."""
    v5 = P('v5')
    pipe = sum(os.path.getsize(f) for f in glob.glob(v5 + '/*.py')
               if not os.path.basename(f).startswith(('docs_patch', 't_')))
    tests = glob.glob(P('t*.py'))
    print('build pipeline (v5/*.py less docs_patch*, t_*):', pipe, ' recorded:', D['inputs']['pipe'])
    print('test scripts (t*.py):', len(tests), sum(map(os.path.getsize, tests)))
    for f in [('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/perch-producer-v7.html'), ('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/perch-arena-v5.html'),
              ('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/perch-spectator-v1.html'), ('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/earnduel-watch.html'),
              ('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/earnduel-paper-lab.html')]:
        print(os.path.basename(f), os.path.getsize(f), '(file; the valued figure is de-duplicated)')
    print('Add each new module once (an app file grows by its modules plus glue);'
          ' shared modules count once across apps.')


def selftest():
    D0 = json.load(open(P('valuation.2026-10-02.json')))
    D1 = recompute(copy.deepcopy(D0))
    bad = []

    def walk(a, b, path=''):
        if isinstance(a, dict):
            for k in a:
                walk(a[k], b[k], path + '.' + k)
        elif isinstance(a, list):
            for i, (x, y) in enumerate(zip(a, b)):
                walk(x, y, f'{path}[{i}]')
        elif a != b:
            bad.append((path, a, b))
    walk(D0, D1)
    print('selftest: 2 Oct figures reproduced', 'exactly' if not bad else f'with {len(bad)} differences')
    for x in bad[:20]:
        print('  ', x)
    return not bad


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--selftest' in args:
        sys.exit(0 if selftest() else 1)
    D = bootstrap(json.load(open(P('valuation.json'))))
    if '--measure' in args:
        measure(D); sys.exit(0)
    for a in args:
        if a.endswith('.json'):
            D = apply_batch(D, json.load(open(a if os.path.isabs(a) else P(a))))
    recompute(D)
    json.dump(D, open(P('valuation.json'), 'w'), indent=1)
    render(D, write_output='--no-output' not in args)
    if '--no-check' not in args:
        sys.exit(0 if check(P('earnduel-build-valuation.html')) else 1)
