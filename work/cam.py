import sys, json, asyncio
from playwright.async_api import async_playwright
F=sys.argv[1]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=await b.new_context(viewport=dict(width=1440,height=900)); await ctx.grant_permissions(['camera','microphone'])
    pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2500)
    r=await pg.evaluate('''async()=>{ const o={};
      o.cambtn=!!document.getElementById('cambtn');
      o.camKeysVisible=[...document.querySelectorAll('[data-k="cam"],[data-u="cam"],#cambtn')].map(e=>({id:e.id,cls:e.className,vis:e.offsetParent!==null}));
      // go live with full table
      try{ __cam.SEAT_DEFS.forEach(d=>__cam.LIVEST.invited.add(d.id)); }catch(e){o.inv=String(e)}
      try{ __cam.setLive(true);}catch(e){o.live=String(e)}
      await new Promise(r=>setTimeout(r,1500));
      o.afterLive_cam=!!__cam.s;
      try{ await __cam.toggleCam(true);}catch(e){o.tc=String(e)}
      await new Promise(r=>setTimeout(r,800));
      o.afterToggle_cam=!!__cam.s; o.toast=document.getElementById('toast').textContent;
      o.stageCam=document.getElementById('stage').classList.contains('cam');
      const s=document.getElementById('stage'); const rc=s.getBoundingClientRect(); o.stageRect=[rc.width,rc.height, getComputedStyle(s).display, getComputedStyle(s).visibility, getComputedStyle(s).opacity];
      const v=document.getElementById('stageVid'); o.vid=[v.videoWidth,v.readyState,getComputedStyle(v).display,getComputedStyle(v).opacity];
      return o;}''')
    print(json.dumps(r,indent=0)); print(errs[:5])
    await pg.screenshot(path='cam_'+F.split('/')[-1]+'.png')
    await b.close()
asyncio.run(main())
