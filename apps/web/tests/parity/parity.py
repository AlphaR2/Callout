"""Parity check: the library against the prototype it was ported from.

For every surface (a screen, sheet or state reached by a short recipe) on a phone and on a desktop:
  1. open the prototype (reference/callout-v10.html) and the library (the Next app), run the same recipe in both,
  2. every control the prototype shows must exist and be visible in the library with the same tag, id, classes
     and data attributes ("missing"); every button / input / link the library shows must exist in the prototype ("extra"),
  3. the main blocks must have the same size, within 6 px or 4% ("size"); a block is found by its own
     signature under its parent's, and the first visible match is measured,
  4. photograph every inventory item in both, for the hand-over viewer.

Usage:
  npm run build && npx next start -p 3100 &
  python3 tests/parity/parity.py [--lib http://localhost:3100] [--only trade,live] [--no-shots]
Writes tests/parity/out/parity.json and tests/parity/out/shots/*.jpg. Exit code 1 if any control is missing.
"""
import asyncio, json, os, sys, argparse
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ap = argparse.ArgumentParser()
ap.add_argument('--lib', default='http://localhost:3100')
ap.add_argument('--proto', default='file://' + ROOT + '/reference/callout-v10.html')
ap.add_argument('--only', default='')
ap.add_argument('--no-shots', action='store_true')
ap.add_argument('--jobs', type=int, default=5)
A = ap.parse_args()
OUT = HERE + '/out'
os.makedirs(OUT + '/shots', exist_ok=True)
os.makedirs(OUT + '/surf', exist_ok=True)
RECIPES = json.load(open(HERE + '/recipes.json'))
INV = json.load(open(HERE + '/inventory.json'))
ALLOW = json.load(open(HERE + '/allow.json')) if os.path.exists(HERE + '/allow.json') else {}

SEED = """(()=>{let a=20261123;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()"""
TAG = """(()=>{const A=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,f,o){try{if(this instanceof Element&&/^(click|pointerdown|pointerup|touchstart|change|input|keydown)$/.test(t)){const s=new Set((this.getAttribute('data-ev')||'').split(',').filter(Boolean));s.add(t);this.setAttribute('data-ev',[...s].join(','))}}catch(e){}return A.call(this,t,f,o)}})()"""
LIB_JS = """
const STATE=/^(on|sel|open|up|dn|live|playing|off|done|me|act|cur|hot|flash|show|in|out|go|rec|busy|hold|drag|sm|P|L)$/;
const vis=e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2)return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.02&&r.bottom>-50&&r.top<innerHeight+2000};
const sig=e=>{let s=e.tagName.toLowerCase();if(e.id)s+='#'+e.id;const c=[...e.classList].filter(x=>!STATE.test(x));if(c.length)s+='.'+c.join('.');const d=[...e.attributes].filter(a=>a.name.startsWith('data-')&&a.name!=='data-ev').map(a=>a.name.slice(5));if(d.length)s+='['+d.sort().join(',')+']';return s};
const sel=g=>{const m=g.match(/^([a-z0-9]+)(#[^.\\[]+)?((?:\\.[^.\\[]+)*)(?:\\[(.*)\\])?$/);if(!m)return null;let s=m[1];if(m[2])s+='#'+CSS.escape(m[2].slice(1));if(m[3])s+=m[3].split('.').filter(Boolean).map(c=>'.'+CSS.escape(c)).join('');if(m[4])s+=m[4].split(',').map(d=>'[data-'+d+']').join('');return s};
const has=(R,g)=>{const s=sel(g);if(!s)return true;try{return [...R.querySelectorAll(s)].some(vis)||(R.matches&&R.matches(s))}catch(e){return true}};
"""
DUMP = "(a)=>{" + LIB_JS + """const R=document.querySelector(a.root);if(!R)return null;const out=[];R.querySelectorAll('*').forEach(e=>{const cl=e.tagName==='BUTTON'||e.tagName==='INPUT'||e.tagName==='TEXTAREA'||e.tagName==='SELECT'||e.tagName==='A'||e.tagName==='CANVAS'||(a.tagged&&(typeof e.onclick==='function'||e.hasAttribute('data-ev')));if(!cl||!vis(e))return;out.push(sig(e))});
 const blocks=[];const walk=(e,d,par)=>{if(d>3)return;[...e.children].forEach(c=>{if(!vis(c))return;const r=c.getBoundingClientRect();if(r.width<8||r.height<8)return;const g=sig(c),own=sel(g),path=own?(par?par+' > '+own:own):null;if((c.id||c.classList.length)&&path)blocks.push({d,sig:g,path,w:Math.round(r.width),h:Math.round(r.height)});walk(c,d+1,c.id?own:path)})};walk(R,0,'');
 return {controls:[...new Set(out)],blocks}}"""
CHECK = "(a)=>{" + LIB_JS + """const R=document.querySelector(a.root);if(!R)return {noRoot:true,missing:a.sigs,size:[]};const missing=a.sigs.filter(g=>!has(R,g));const size=[];const seen=new Set();
 a.blocks.forEach(b=>{if(seen.has(b.path))return;seen.add(b.path);let e=null;try{e=[...R.querySelectorAll(b.path)].find(vis)}catch(x){}if(!e)return;const r=e.getBoundingClientRect();const w=Math.round(r.width),h=Math.round(r.height);
   const bad=(x,y)=>Math.abs(x-y)>Math.max(6,y*0.04);if(bad(w,b.w)||bad(h,b.h))size.push({sig:b.path,proto:[b.w,b.h],lib:[w,h]})});
 return {missing,size}}"""
BOX = "(sels)=>{" + LIB_JS + """for(const s of sels){let e=null;try{e=[...document.querySelectorAll(s)].find(vis)}catch(x){}if(e){const r=e.getBoundingClientRect();return {sel:s,x:r.x,y:r.y,w:r.width,h:r.height}}}return null}"""

MODES = [('phone', (390, 844)), ('desktop', (1440, 900))]


def items_for(surface, mode):
    out = []
    for it in INV:
        if it['shows'] not in ('both', mode):
            continue
        first = next((s for s in it['surfaces'] if s in RECIPES and mode in RECIPES[s]['root']), None)
        if first == surface:
            out.append(it)
    return out


async def visit(browser, kind, mode, vp, name, rec):
    ph = mode == 'phone'
    ctx = await browser.new_context(viewport={'width': vp[0], 'height': vp[1]}, is_mobile=ph, has_touch=ph, device_scale_factor=2)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script(SEED)
    if kind == 'proto':
        await pg.add_init_script(TAG)
        await pg.goto(A.proto)
        await pg.wait_for_timeout(1800)
        js = rec['recipe']
    else:
        if A.lib.startswith('file:'):  # self-test: the prototype against itself
            await pg.add_init_script('window.CO=window')
        await pg.goto(A.lib)
        try:
            await pg.wait_for_function("window.CO && document.querySelector('#app')", timeout=15000)
        except Exception as e:
            errs.append('library did not start: ' + str(e)[:120])
        await pg.wait_for_timeout(1800)
        js = "(function(){with(window.CO){" + rec['recipe'] + "}})()"
    err = None
    try:
        await pg.evaluate(js)
    except Exception as e:
        err = str(e)[:300]
    await pg.wait_for_timeout(rec['wait'])
    root = rec['root'][mode]
    dump = await pg.evaluate(DUMP, {'root': root, 'tagged': kind == 'proto'})
    shots = {}
    if not A.no_shots:
        await pg.screenshot(path=f'{OUT}/surf/{name}.{mode}.{kind}.jpg', type='jpeg', quality=82)
        for it in items_for(name, mode):
            b = await pg.evaluate(BOX, it['selectors'])
            if not b:
                shots[it['id']] = None
                continue
            pad = 10 if max(b['w'], b['h']) > 60 else 28
            x = max(0, b['x'] - pad); y = max(0, b['y'] - pad)
            w = min(vp[0] - x, b['w'] + 2 * pad); h = min(vp[1] - y, b['h'] + 2 * pad)
            if w < 4 or h < 4:
                shots[it['id']] = None
                continue
            f = f"{it['id']}.{mode}.{kind}.jpg"
            await pg.screenshot(path=f'{OUT}/shots/{f}', type='jpeg', quality=86, clip={'x': x, 'y': y, 'width': w, 'height': h})
            shots[it['id']] = {'file': f, 'sel': b['sel'], 'w': round(b['w']), 'h': round(b['h'])}
    return pg, ctx, {'err': err, 'errors': errs[:3], 'dump': dump, 'shots': shots, 'root': root}


async def surface(browser, sem, mode, vp, name, rec, res):
    async with sem:
        pp, pc, P = await visit(browser, 'proto', mode, vp, name, rec)
        lp, lc, L = await visit(browser, 'lib', mode, vp, name, rec)
        out = {'root': P['root'], 'proto': {'err': P['err'], 'errors': P['errors'], 'controls': len((P['dump'] or {}).get('controls', []))},
               'lib': {'err': L['err'], 'errors': L['errors'], 'controls': len((L['dump'] or {}).get('controls', []))},
               'shots': {'proto': P['shots'], 'lib': L['shots']}}
        if P['dump'] is None:
            out['skip'] = 'root not in prototype'
        else:
            chk = await lp.evaluate(CHECK, {'root': P['root'], 'sigs': P['dump']['controls'], 'blocks': [b for b in P['dump']['blocks'] if b['d'] <= 2]})
            rev = await pp.evaluate(CHECK, {'root': P['root'], 'sigs': (L['dump'] or {}).get('controls', []), 'blocks': []})
            allow = set(ALLOW.get(name, {}).get(mode, []) + ALLOW.get(name, {}).get('both', []) + ALLOW.get('*', {}).get('both', []))
            out['missing'] = [m for m in chk['missing'] if m not in allow]
            out['allowed'] = [m for m in chk['missing'] if m in allow]
            out['extra'] = [m for m in rev['missing'] if m not in allow]
            out['size'] = chk['size']
            out['noRoot'] = chk.get('noRoot', False)
        res.setdefault(name, {'section': rec['section'], 'recipe': rec['recipe']})[mode] = out
        print(f"{mode:8s}{name:28s} controls {out['proto']['controls']:3d}/{out['lib']['controls']:3d}  missing {len(out.get('missing', [])):2d}  extra {len(out.get('extra', [])):2d}  size {len(out.get('size', [])):2d}  {out['lib']['err'] or ''} {out['lib']['errors'][:1] or ''}", flush=True)
        await pc.close(); await lc.close()


async def main():
    res = {}
    only = [x for x in A.only.split(',') if x]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        sem = asyncio.Semaphore(A.jobs)
        jobs = []
        for mode, vp in MODES:
            for name, rec in RECIPES.items():
                if only and not any(name == o or name.startswith(o + '.') for o in only):
                    continue
                if mode not in rec['root']:
                    continue
                jobs.append(surface(b, sem, mode, vp, name, rec, res))
        await asyncio.gather(*jobs)
        await b.close()
    tot = {'surfaces': 0, 'missing': 0, 'extra': 0, 'size': 0, 'errors': 0, 'controls': 0}
    for n, r in res.items():
        for m in ('phone', 'desktop'):
            if m in r:
                tot['surfaces'] += 1; tot['missing'] += len(r[m].get('missing', [])); tot['extra'] += len(r[m].get('extra', []))
                tot['size'] += len(r[m].get('size', [])); tot['errors'] += len(r[m]['lib']['errors']) + (1 if r[m]['lib']['err'] else 0); tot['controls'] += r[m]['proto']['controls']
    json.dump({'totals': tot, 'surfaces': res}, open(OUT + '/parity.json', 'w'), indent=1)
    print(tot)
    sys.exit(1 if tot['missing'] or tot['errors'] else 0)

asyncio.run(main())
