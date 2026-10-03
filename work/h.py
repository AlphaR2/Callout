import sys, json, asyncio
from playwright.async_api import async_playwright
# usage: h.py file.html name viewport(desktop|phone|side) [hash] [js-before-shot] [evals]
F, NAME, VP = sys.argv[1], sys.argv[2], sys.argv[3]
HASH = sys.argv[4] if len(sys.argv) > 4 else ''
JS = sys.argv[5] if len(sys.argv) > 5 else ''
EV = len(sys.argv) > 6 and sys.argv[6] == 'evals'
SZ = {'desktop': dict(width=1440, height=900), 'phone': dict(width=390, height=844), 'side': dict(width=844, height=390), 'laptop': dict(width=1280, height=760), 'wide': dict(width=2000, height=825)}[VP]
OUT = '/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        mobile = VP in ('phone', 'side')
        ctx = await b.new_context(viewport=SZ, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await pg.goto('file://' + F + HASH)
        await pg.wait_for_timeout(2500)
        if JS:
            r = await pg.evaluate('async () => { ' + JS + ' }')
            if r is not None: print('JS->', json.dumps(r)[:3000])
            await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT + NAME + '.png')
        for e in errs[:12]: print('ERR', e[:400])
        errs.clear()
        if EV:
            res = await pg.evaluate('() => window.__evals ? window.__evals() : []')
            bad = [r for r in res if not r['ok']]
            print('EVALS', len(res) - len(bad), '/', len(res))
            for r in bad: print('  FAIL', r['name'], '::', r['detail'][:300])
        for e in errs[:12]: print('ERR', e[:400])
        await b.close()
asyncio.run(main())
