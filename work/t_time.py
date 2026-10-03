import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1]; pre=sys.argv[2]; VP=sys.argv[3] if len(sys.argv)>3 else 'desktop'
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP=='phone'; pg=await (await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob)).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
    print('live', await pg.evaluate("()=>{const T=__T; try{T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.render(); if (window.__V3 && window.__V3.AIR) window.__V3.AIR.on(); else T.setLive(true); return T.UI.live}catch(e){ try{ T.setLive(true); return 'setLive '+T.UI.live }catch(x){ return String(e) } }}"))
    await pg.wait_for_timeout(1500)
    await pg.evaluate("()=>__T.EV('UI.speed = 0.05; 0')"); await pg.wait_for_timeout(2500)
    for off,nm in [(20*60,'calm'),(35*60-50,'last'),(35*60-10,'amber'),(35*60-5,'red')]:
      await pg.evaluate("(o)=>__T.EV('UI.t = CONTEST.startedAt + '+o+'*1000; render(true); 0')", off)
      await pg.wait_for_timeout(1300)
      print(nm, await pg.evaluate("()=>__T.EV(\"JSON.stringify({f:[TIME.now().txt,TIME.now().tone,TIME.now().kind,Math.round(TIME.pace)], led:(document.querySelector('#hBig,#edLed')||{}).innerHTML?.match(/led7[^\\\"]*/)?.[0], tl:(document.getElementById('pdTlClk')||document.getElementById('edTlClk')||{}).textContent, tone:(document.querySelector('#pdTl,#edTl')||{dataset:{}}).dataset.tone})\")"))
      await pg.screenshot(path=S+pre+'_'+nm+'_'+VP+'.png')
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res))
    for x in bad: print('  FAIL',x['name'],'::',x['detail'][:300])
    for x in res:
      if x['name'].startswith('TP'): print('  ok' if x['ok'] else '  BAD', x['name'],'::',x['detail'][:160])
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
