import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
VP=sys.argv[1]; SZ={'desktop':(1440,900),'phone':(390,844)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP=='phone'
    pg=await (await b.new_context(viewport=dict(width=SZ[0],height=SZ[1]),is_mobile=mob,has_touch=mob)).new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>{const T=__T; T.SEATS.slice(0,5).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true); T.UI.t+=40*60000;}"); await pg.wait_for_timeout(2500)
    if mob:
      print('tabs', await pg.evaluate("()=>[...document.querySelectorAll('.tbi')].filter(x=>x.offsetParent).map(x=>x.textContent.trim())"))
      await pg.evaluate("()=>{const b=[...document.querySelectorAll('.tbi')].find(x=>x.offsetParent&&/Board/.test(x.textContent)); if(b) b.click();}"); await pg.wait_for_timeout(600)
    ok=await pg.evaluate("()=>{const r=[...document.querySelectorAll('#edRows .srow2, #boardSheet .srow2')].filter(x=>x.offsetParent&&!x.classList.contains('me')&&!x.classList.contains('open'))[0]; if(!r) return 'no row'; r.scrollIntoView(); r.click(); return r.dataset.seat}")
    print('opened',ok); await pg.wait_for_timeout(700)
    el=pg.locator('.srw.on').first
    await pg.evaluate("()=>{const e=document.querySelector('.srw.on'); if(e) e.scrollIntoView()}"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=S+'acc_full_%s.png'%VP)
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res))
    for x in bad: print(' FAIL',x['name'],'::',x['detail'][:200])
    for e in errs[:5]: print('ERR',e[:200])
    await b.close()
asyncio.run(main())
