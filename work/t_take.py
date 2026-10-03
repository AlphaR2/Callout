import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    # a take: the compositor records; then a fake moment inside it
    print(await pg.evaluate("async()=>{ await __T.EV('recStart()'); return __T.EV('REC.source')}"))
    await pg.wait_for_timeout(12000)
    print(await pg.evaluate("()=>{ const R=__T.EV('REC'); const m={id:'m|tk',event:'big.fill',eventId:'big|x',seat:__T.EV('FIELD()[1].id'),at:R.t0+9000,tape:__T.UI.t,score:.8,archetype:'The Number',headline:'x',number:'+$750',formats:['16:9','9:16'],data:{pnl:750}}; __T.EV('recStop()'); window.__m=m; return R.source }"))
    await pg.wait_for_timeout(1500)
    print(await pg.evaluate("()=>{ const R=__T.EV('REC'); __T.EV('CLIPS').open({at:window.__m.tape,t:'probe',moment:window.__m}); return {blob:R.blob&&R.blob.size, dur:R.dur}}"))
    await pg.wait_for_timeout(4000)
    print(await pg.evaluate("()=>{const s=__T.EV('CLIPS').state; return {take:!!s.take, vid:!!s.vid, note:s.note, src:document.querySelector('#clipSheet .src').textContent}}"))
    await pg.evaluate("()=>{const s=__T.EV('CLIPS').state; s.playing=false; s.t=5}"); await pg.wait_for_timeout(1200); await pg.screenshot(path=S+'clip_take.png')
    r=await pg.evaluate("async()=>{ const C=__T.EV('CLIPS'); const r=await C.renderVideo(window.__m,'9:16','A'); return r?{size:r.blob.size,ext:r.ext,take:r.take}:null }")
    print('render',r)
    for e in errs[:5]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
