import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
LIVE="()=>{const T=__T; T.GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){document.querySelector('[data-pass]').click(); n++;} T.GL.go(4); T.GL.state.fund.offers.forEach(o=>{ if(o.stage===4) o.stage=5; }); T.GL.state.fund.offers[3].stage=5; T.GL.render(); window.__V3.AIR.on(); document.querySelectorAll('.sheet.on').forEach(s=>s.classList.remove('on')); T.UI.speed=1; return T.UI.live}"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('c:'+m.text) if m.type=='error' else None)
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    print(await pg.evaluate(LIVE)); await pg.wait_for_timeout(3000)
    print(await pg.evaluate("()=>{const T=__T; const sc=T.EV('contestSchedule(CONTEST)'); const r=sc.segs.find(s=>s.kind==='round'); T.UI.t=r.from+Math.round((r.to-r.from)*0.55); T.UI.playing=true; return new Date(T.UI.t).toISOString()}"))
    await pg.wait_for_timeout(20000)
    print(await pg.evaluate("()=>{const P=__T.PED; return {clips:P.state.clips.length, mom:P.state.clips.filter(c=>c.moment).map(c=>c.moment.archetype+':'+c.moment.event).slice(0,8)}}"))
    await pg.evaluate("()=>{document.querySelector('#pdTabs [data-tab=clips]').click()}"); await pg.wait_for_timeout(600)
    await pg.screenshot(path=S+'clip_panel.png')
    r=await pg.evaluate("()=>{const b=document.querySelector('#pdPanel .clipr'); if(!b) return 'no rows'; b.click(); return document.getElementById('clipSheet').classList.contains('on')}")
    print('open',r); await pg.wait_for_timeout(1800); await pg.screenshot(path=S+'clip_sheet.png')
    for f in ['9:16','1:1']:
      await pg.evaluate("f=>{document.querySelector('#clipSheet [data-c=fmt][data-v=\"'+f+'\"]').click()}", f); await pg.wait_for_timeout(1500); await pg.screenshot(path=S+'clip_sheet_%s.png'%f.replace(':','x'))
    await pg.evaluate("()=>{CLIPS_T=1}")
    await pg.evaluate("()=>{const s=__T.EV('CLIPS').state; s.playing=false; s.t=8.6;}"); await pg.wait_for_timeout(500); await pg.screenshot(path=S+'clip_sheet_moment.png')
    await pg.evaluate("()=>{const s=__T.EV('CLIPS').state; s.t=13.2;}"); await pg.wait_for_timeout(500); await pg.screenshot(path=S+'clip_sheet_end.png')
    await pg.evaluate("()=>{document.querySelector('#clipSheet [data-c=air]').click(); document.querySelector('#clipSheet [data-c=close]').click()}"); await pg.wait_for_timeout(1600)
    await pg.screenshot(path=S+'clip_air.png')
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]
    print('EVALS',len(res)-len(bad),'/',len(res))
    for x in bad: print('  FAIL',x['name'],'::',x['detail'][:260])
    for x in res:
      if x['name'].startswith('CLIPS'): print('  ',x['name'][:90],'::',x['detail'][:160])
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
