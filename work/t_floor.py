import asyncio, json, sys
from playwright.async_api import async_playwright
D='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
VP=sys.argv[1] if len(sys.argv)>1 else 'desktop'
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--enable-usermedia-screen-capturing'])
    mob=VP=='phone'; ctx=await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob,device_scale_factor=2 if mob else 1)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+D+'t_v3.html'); await pg.wait_for_timeout(2500)
    # reveal refuses a screen
    r=await pg.evaluate("async()=>{const T=__T; const ok=await T.SCREEN.toggle(); return {revealScreen:ok}}"); print(r)
    # choose open floor in the Go-live sheet by clicking
    r=await pg.evaluate("()=>{const T=__T; document.querySelector('.cr-stop[data-door=live]').click(); const b=[...document.querySelectorAll('.fmtpick button')].find(x=>x.dataset.play==='floor'); b.click(); return {play:T.CONTEST.play, verifiedOnly:T.SP.RULES.verifiedOnly, pressed:[...document.querySelectorAll('.fmtpick button')].map(x=>x.dataset.play+':'+x.getAttribute('aria-pressed'))}}"); print('pick',r)
    await pg.wait_for_timeout(600); await pg.screenshot(path=D+'fl_sheet_'+VP+'.png')
    r=await pg.evaluate("()=>{const T=__T; T.SEATS.slice(0,5).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true); const again=T.FLOOR.setPlay(T.CONTEST,'reveal'); return {live:T.UI.live, changeAfterStart:again, play:T.CONTEST.play}}"); print('live',r)
    await pg.wait_for_timeout(15000)
    r=await pg.evaluate("()=>{const T=__T; return {deck:Object.keys(T.DECK).length, windows:T.SEAL.openCalls().length, picks:Object.keys(T.RIDERS.picks).length}}"); print('deck',r)
    # trade from the Trade key
    r=await pg.evaluate("()=>{const T=__T; document.querySelector('#ar2rail [data-door=trade], .cr-stop[data-door=trade]').click(); const on=document.getElementById('shTrade').classList.contains('on'); document.querySelector('#tradeBody [data-side=LONG]').click(); const c=T.PAY.c; T.PAY.amt=600; T.consent(); const e=T.ME.entries.filter(x=>x.call===c).pop(); return {sheet:on, own:c&&c.own, entry:e&&{kind:e.kind, amt:e.amt, verified:e.fills&&e.fills[0].verified, px:e.fills&&e.fills[0].px}}}"); print('trade',r)
    # screen share
    r=await pg.evaluate("async()=>{const T=__T; const ok=await T.SCREEN.toggle(); return {ok, surface:T.SCREEN.surface(), why:T.SCREEN.why, scr:document.getElementById('stage').classList.contains('scr')}}"); print('screen',r)
    await pg.wait_for_timeout(8000)
    r=await pg.evaluate("()=>{const T=__T,vt=T.FLOOR.viewT(); const fresh=T.FEED.filter(f=>!f.me && f.e.t>vt).length; return {delayMin:T.FLOOR.delayTape()/60000, fresh, feed:T.FEED.length}}"); print('delay',r)
    await pg.screenshot(path=D+'fl_live_'+VP+'.png')
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res))
    for x in res:
      if any(k in x['name'] for k in ['R59','R60','R61','R62','R63']): print('  ','OK ' if x['ok'] else 'BAD',x['name'],'::',x['detail'][:240])
    for x in bad: print('  FAIL',x['name'],'::',x['detail'][:300])
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
