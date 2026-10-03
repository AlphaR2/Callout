import sys, json, asyncio
from playwright.async_api import async_playwright
F=sys.argv[1]; FAKE=sys.argv[2]=='fake'; VP=sys.argv[3] if len(sys.argv)>3 else 'desktop'
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844)}[VP]
async def main():
  async with async_playwright() as p:
    args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] if FAKE else []
    b=await p.chromium.launch(args=args)
    ctx=await b.new_context(viewport=SZ, is_mobile=VP=='phone', has_touch=VP=='phone')
    if FAKE: await ctx.grant_permissions(['camera','microphone'])
    pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2500)
    r=await pg.evaluate('''async()=>{ const o={};
      __T.SEAT_DEFS.forEach(d=>__T.LIVEST.invited.add(d.id)); __T.setLive(true);
      await new Promise(r=>setTimeout(r,1800)); o.live=__cam();delete o.live.src;
      o.stageCam=document.getElementById('stage').classList.contains('cam');
      const d=document.querySelector('[data-door="cam"]'); o.door=d?d.getAttribute('aria-pressed'):null;
      o.tileVid=!!document.querySelector('#ar2tiles .tile.me video');
      return o;}''')
    print(json.dumps(r))
    await pg.screenshot(path=F.split('/')[-1]+'_'+('fake' if FAKE else 'none')+'_'+VP+'.png')
    ev=await pg.evaluate('()=>window.__evals()'); bad=[x for x in ev if not x['ok']]
    print('EVALS',len(ev)-len(bad),'/',len(ev)); [print('  FAIL',x['name'],x['detail'][:200]) for x in bad]
    r2=await pg.evaluate('''async()=>{ __T.setLive(false); await new Promise(r=>setTimeout(r,600)); const c=__cam(); return {on:c.on, notices:[...document.querySelectorAll('#hud, .notice, #toast')].map(e=>e.textContent.trim().slice(0,120))}; }''')
    print('after end', json.dumps(r2))
    print(errs[:5])
    await b.close()
asyncio.run(main())
