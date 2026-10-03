import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE=open(S+'t_all5.py').read().split('LIVE="')[1].split('"\nasync')[0]
async def run(b, F, w, h, tag):
    ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console '+m.text) if m.type=='error' else None)
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2000)
    print(tag, 'set', await pg.evaluate("()=>__T.EV(\"FLOOR.setPlay(CONTEST,'canvas') && (render && render(true), CONTEST.play)\")"))
    await pg.wait_for_timeout(3500)
    print(tag, 'ready', await pg.evaluate("()=>__T.EV('JSON.stringify(CANVAS.ready)+\" inline=\"+CANVAS.state.inline+\" mode=\"+CANVAS.state.mode')"))
    print(tag, 'live', await pg.evaluate(LIVE))
    await pg.evaluate("()=>{ const T=__T; const r=T.EV('contestState(UI.t, FIELD(), (x, tt) => SP.seatBook(M, x, tt))'); }")
    # move into round 1
    print(tag, await pg.evaluate("()=>__T.EV(\"(function(){ const sc = TIME.now(); return JSON.stringify({txt: sc.txt, kind: sc.kind}); })()\")"))
    print(tag, 'round', await pg.evaluate("()=>{const T=__T; const sc=T.EV('contestSchedule(CONTEST)'); const r=sc.segs.find(s=>s.kind==='round'); T.UI.t=r.from+Math.round((r.to-r.from)*0.35); T.UI.playing=true; return new Date(T.UI.t).toISOString()}"))
    await pg.wait_for_timeout(3000)
    if 'v5' in tag:
      fr=[f for f in pg.frames if f!=pg.main_frame]
      print(tag,'frames',len(fr))
      if fr:
        f=fr[0]
        try:
          await f.click('.seg button.s', timeout=3000); await f.click('#go', timeout=3000); await pg.wait_for_timeout(2500)
          print(tag,'order msg', await f.inner_text('#msg'))
        except Exception as e: print(tag,'click fail',str(e)[:200])
      print(tag,'me', await pg.evaluate("()=>__T.EV('JSON.stringify(ME.entries.filter(e=>e.kind===\\'back\\').map(e=>[e.call.instrument,e.call.side,e.amt,e.fills&&e.fills[0].verified,e.fills&&e.fills[0].source]))')"))
      print(tag,'intent', await pg.evaluate("()=>__T.EV('JSON.stringify(INTENT.by[ME.id]&&INTENT.by[ME.id].kind)')"))
    else:
      print(tag,'tiles', await pg.evaluate("()=>{ const t=document.querySelector('#pdTiles'); const k=[...t.querySelectorAll('*')].filter(e=>e.children.length&&e.parentNode===t||e.parentNode&&e.parentNode.parentNode===t).slice(0,3).map(e=>e.tagName+'.'+e.className+' '+JSON.stringify(e.dataset)); const c=t.children[0]&&t.children[0].children[1]||t.children[1]; c&&c.click(); return k; }")); await pg.click('#pdTake'); await pg.wait_for_timeout(1500)
      print(tag,'cut', await pg.evaluate("()=>__T.EV('PROGRAM.seat && PROGRAM.seat.name')"), await pg.evaluate("()=>__T.EV('CANVAS.state.subjectKey')"))
    await pg.wait_for_timeout(4000)
    r=await pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+x['detail'][:220] for x in r if not x['ok']]
    vc=[x['name']+' :: '+x['detail'][:200] for x in r if x['name'].startswith('VC')]
    print(tag,'evals',len(r)-len(bad),'/',len(r))
    for x in bad: print('  FAIL',x)
    for x in vc: print('  ',x)
    pr=await pg.evaluate("()=>__T.EV('CANVAS.probe()')")
    for x in pr: print('  PROBE', x['ok'], x['name'], '::', x['detail'])
    await pg.screenshot(path=S+'vc_'+tag+'.png')
    for e in errs[:6]: print('  ERR', e[:300])
    return pg, ctx
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in sys.argv[1:]:
      pg,ctx=await run(b, F, 390, 844, F.split('.')[0]+'_ph'); await ctx.close()
    await b.close()
asyncio.run(main())
