import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def evals(pg):
    r=await pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+x['detail'][:170] for x in r if not x['ok']]; return len(r)-len(bad),len(r),bad
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F,tag in [('t_v5.html','arena'),('t_p5.html','producer'),('t_s1.html','spectator')]:
      ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(3000)
      ok,n,bad=await evals(pg); print(tag,'standard',ok,'/',n); [print('  FAIL',x) for x in bad]
      if tag=='producer':
        j=await pg.evaluate("""async()=>{ const P=__T.PED, rs=[]; const a=document.getElementById('v3air'); for(let i=0;i<12;i++){ const r=a.getBoundingClientRect(); rs.push([Math.round(r.x),Math.round(r.width), document.getElementById('pdMon').style.width]); await new Promise(z=>setTimeout(z,250)); } return JSON.stringify({rects:[...new Set(rs.map(x=>x.join(',')))]}); }""")
        print(' go-live stability', j)
      for venue,skin in [('jupiter','native'),('roots','native'),('meteora','earnduel')]:
        r=await pg.evaluate("()=>__T.EV(\"(function(){ const st=CONTEST.startedAt; CONTEST.startedAt=null; FLOOR.setPlay(CONTEST,'canvas'); CANVAS.setVenue('%s'); const s=CANVAS.setSkin('%s'); CONTEST.startedAt=st; CANVAS.linkAll(); render(true); return JSON.stringify({skin:CANVAS.skin(), ok:s.ok, why:s.why||''}); })()\")"%(venue,skin))
        await pg.wait_for_timeout(3500)
        ok,n,bad=await evals(pg); print(tag,venue,skin,r,'evals',ok,'/',n); [print('  FAIL',x) for x in bad]
        fr=[f for f in pg.frames if f!=pg.main_frame]
        if fr:
          try: print('   widget', await fr[-1].evaluate("()=>JSON.stringify({skin:document.querySelector('.w').dataset.skin, led:!!document.querySelector('.led'), ann:!!document.querySelector('.ann'), lbc:!!document.querySelector('.lbc'), ink:getComputedStyle(document.querySelector('.w')).backgroundColor})"))
          except Exception as e: print('   widget eval fail',str(e)[:100])
        await pg.screenshot(path=S+'r125_%s_%s.png'%(tag,venue))
      for e in errs[:4]: print(' ERR',e[:200])
      await ctx.close()
    await b.close()
asyncio.run(main())
