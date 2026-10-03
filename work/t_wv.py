import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_v5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.t = CONTEST.startedAt + 14*60000; UI.playing = true; render(true)"); await pg.wait_for_timeout(2500)
    info=await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({deck: Object.keys(DECK).length, cards: document.querySelectorAll('.card').length, memos:[...document.querySelectorAll('.cmemo')].map(m=>[m.offsetWidth, getComputedStyle(m).display]).slice(0,6), ticket: !!document.querySelector('#edTicket .cmemo')})")
    print(info)
    # play the first visible memo
    ok=await pg.evaluate("s=>__T.EV(s)", "(()=>{ let m=[...document.querySelectorAll('.cmemo')].find(x=>x.offsetWidth>0); if(!m){ const d=Object.values(DECK)[0]; if(!d) return 'nodeck'; try { reveal(d.c); } catch(e) {} const mm = d.memo || { spoken: 'Price has accepted above the value area, and the shelf is thin. So, phoenix six proposes: long at one eighty two. Target two R. Stop forty points below.', clauses: ['Price has accepted above value.', 'The shelf is thin.', 'Long at 182.24.'] }; d.memo = mm; const host=document.createElement('div'); host.id='wvTest'; host.style.cssText='position:fixed;left:40px;top:40px;width:340px;z-index:99999;background:#121316;padding:14px;border-radius:14px'; host.innerHTML='<div class=card>'+cardHTML(d.c, d.memo)+'</div>'; document.body.appendChild(host); m=host.querySelector('.cmemo'); m.style.display='flex'; m.addEventListener('click',()=>speak(host.querySelector('.card'), d.memo.spoken)); } m.click(); return 'clicked '+m.offsetWidth })()")
    print(ok); await pg.wait_for_timeout(2600)
    m=await pg.query_selector('.cmemo.playing')
    print('playing', bool(m))
    if m:
      h=await pg.query_selector('#wvTest'); await h.screenshot(path=S+'wv_memo.png')
    # mic check
    await pg.evaluate("s=>__T.EV(s)", "ONBOARD.open('mic')"); await pg.wait_for_timeout(800)
    print(await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({step: document.querySelector('.ob-body h2') && document.querySelector('.ob-body h2').textContent, wave: !!document.getElementById('obMicWave')})"))
    b2=await pg.query_selector('[data-ob=\"mic\"]')
    if b2: await b2.click(); await pg.wait_for_timeout(1500)
    sheet=await pg.query_selector('.ob-body')
    if sheet: await sheet.screenshot(path=S+'wv_mic.png')
    print('errs',errs[:3])
    await pg.close()
    pg=await b.new_page(viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
    await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("s=>__T.EV(s)", "SPEC.setPage('copy'); WATCH.demo('memo')"); await pg.wait_for_timeout(1000)
    el=await pg.query_selector('#wxSec'); await el.screenshot(path=S+'wx_phone.png')
    print(await pg.evaluate("()=>document.documentElement.scrollWidth+' '+innerWidth"))
    await b.close()
asyncio.run(main())
