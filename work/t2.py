import asyncio, sys
from playwright.async_api import async_playwright
SP='/Users/nzubechukwuezudo/Downloads/earnduel/work'
W,H=(390,844) if sys.argv[1]=='m' else (1400,900)
mode=sys.argv[2]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=await b.new_context(viewport={'width':W,'height':H}, is_mobile=sys.argv[1]=='m', has_touch=sys.argv[1]=='m')
    pg=await ctx.new_page()
    await pg.goto('file://'+SP+'/v7.html#producer'); await pg.wait_for_timeout(4500)
    await pg.evaluate("NEWC.create()"); await pg.evaluate("__V7.setLive(true)"); await pg.wait_for_timeout(1000)
    print('ring',await pg.evaluate("JSON.stringify(DOORS7.ring(true))")); await pg.wait_for_timeout(4000)
    print(await pg.evaluate("JSON.stringify({live:__V7.ui().live, st:__V7.contest().startedAt, rec:typeof REC})"))
    if mode=='end':
      # jump the tape to the end of the contest
      print(await pg.evaluate("(()=>{const s=__V7.schedule();const u=__V7.ui();u.t=s.end||s.endAt||u.t;return JSON.stringify(Object.keys(s))})()"))
      await pg.wait_for_timeout(5000)
      print('after end', await pg.evaluate("JSON.stringify({live:__V7.ui().live, st:__V7.contest().startedAt, en:__V7.contest().endedAt, sheet:(document.querySelector('.sheet.on')||{}).id, toast:document.getElementById('toast').textContent})"))
      await pg.screenshot(path=SP+'/b_end_'+sys.argv[1]+'.png')
      await pg.evaluate("__V3.AIR.off()")
    elif mode=='air': await pg.evaluate("__V3.AIR.off()")
    await pg.wait_for_timeout(3000)
    print('AFTER', await pg.evaluate("""JSON.stringify({live:__V7.ui().live, c:__V7.contest().name, st:__V7.contest().startedAt, sheets:[...document.querySelectorAll('.sheet.on,[class*=sheet].on,[class*=open]')].map(e=>e.id||e.className).slice(0,8), toast:document.getElementById('toast').textContent, take:getComputedStyle(document.getElementById('shTake')).display, takeOn:document.getElementById('shTake').className})"""))
    el=await pg.evaluate("(()=>{const r=document.getElementById('shTake').getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e&&(e.id||e.className)+' in take? '+!!(e.closest('#shTake'))})()")
    print('topmost at take center:', el)
    await pg.screenshot(path=SP+'/b_after_'+sys.argv[1]+mode+'.png')
    await b.close()
asyncio.run(main())
