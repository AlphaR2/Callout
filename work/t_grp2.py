import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for F in sys.argv[1:]:
      pg=await b.new_page(viewport=dict(width=1440,height=900)); await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
      print(F, await pg.evaluate("s=>__T.EV(s)", """(()=>{ const out={}; for (const [k,f] of [['CANVAS2',()=>{ try { return CANVAS.evals(); } catch(e) { const m=(e.stack||'').match(/:(\\d+):(\\d+)/); const L=m? document.documentElement.outerHTML:''; throw e; } }],['GL',()=>GL.evals()],['TIME',()=>TIME.evals()],['WAVE',()=>WAVE.evals()],['ED',()=>ED.evals()],['designED',()=>designEvals('#ed')],['CANVAS',()=>CANVAS.evals()],['ovStage',()=>ovStageEvals()],['newshow',()=>edNewShowEvals()],['ONBOARD',()=>ONBOARD.evals()],['BX2',()=>BX2.evals()],['KIT',()=>KIT.evals()],['CLIPS',()=>CLIPS.evals()],['SEAT',()=>SEAT.evals()]]) { try { const r=f(); out[k]=r.length+' fail:'+r.filter(x=>!x.ok).map(x=>x.name).join('|'); } catch(e){ out[k]='THROW '+e.message+' @ '+(e.stack||'').split('\\n').slice(0,6).join(' ').replace(/file:[^ )]*t_p6.html/g,''); } } return JSON.stringify(out,null,1); })()"""))
      await pg.close()
    await b.close()
asyncio.run(main())
