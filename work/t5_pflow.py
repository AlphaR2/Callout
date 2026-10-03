import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
VP=sys.argv[1] if len(sys.argv)>1 else 'desktop'; HASH=sys.argv[2] if len(sys.argv)>2 else ''
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844),'wide':dict(width=1920,height=1200)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); mob=VP=='phone'
    pg=await (await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob,device_scale_factor=2 if mob else 1)).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'+HASH); await pg.wait_for_timeout(2500)
    print('go', await pg.evaluate("()=>{const T=__T; T.GL.go(1); const b=document.querySelector('[data-pass]'); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); const g=T.GL.gate(); return {passes:n, gate:g}}"))
    await pg.wait_for_timeout(500); await pg.screenshot(path=S+'p5flow_gl4_'+VP+'.png')
    print('live', await pg.evaluate("()=>{const T=__T; T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.state.fund.offers[3].stage=5; T.GL.render(); const g=T.GL.gate(); window.__V3.AIR.on(); return {gate:g, live:T.UI.live}}"))
    await pg.wait_for_timeout(25000)
    print('alerts', await pg.evaluate("()=>{const P=__T.PED; P.fireNext(true); return {n:P.state.alerts.length, air:document.querySelectorAll('#hotzone .ovz.on').length}}"))
    await pg.wait_for_timeout(1500); await pg.screenshot(path=S+'p5flow_live_'+VP+'.png')
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res))
    for x in bad: print('  FAIL',x['name'],'::',x['detail'][:300])
    for x in res:
      if x['name'].startswith('V5'): print('  ok' if x['ok'] else '  BAD', x['name'])
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
