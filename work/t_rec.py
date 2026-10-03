import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
FLAGS=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--auto-accept-this-tab-capture','--autoplay-policy=no-user-gesture-required']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=FLAGS, headless=('--headed' not in sys.argv))
    pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') else None)
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    print(await pg.evaluate("()=>JSON.stringify({ua:navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0], rt: typeof RestrictionTarget, gdm: !!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)})"))
    await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.playing = true; render(true)"); await pg.wait_for_timeout(1500)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ const b=document.createElement('button'); b.id='recGo'; b.textContent='REC'; b.style.cssText='position:fixed;left:0;top:0;z-index:999999;width:60px;height:40px'; b.onclick=()=>recStart(); document.body.appendChild(b); })()"); await pg.click('#recGo'); await pg.wait_for_timeout(6000)
    print(await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({on:REC.on, video:REC.video, source:REC.source, ext:REC.ext, chunks:REC.chunks.length})"))
    await pg.evaluate("s=>__T.EV(s)", "recStop()"); await pg.wait_for_timeout(2500)
    r=await pg.evaluate("""async s=>{ const blob = __T.EV('REC.blob'); if(!blob) return 'no blob';
      const v=document.createElement('video'); v.muted=true; v.src=URL.createObjectURL(blob); await new Promise(r=>{v.onloadeddata=r; v.onerror=r; setTimeout(r,4000)});
      const out={size:blob.size,type:blob.type,w:v.videoWidth,h:v.videoHeight,dur:v.duration,err:v.error&&v.error.code,frames:[]};
      for (const t of [0.5,2,4]) { try{ v.currentTime=t; await new Promise(r=>{v.onseeked=r; setTimeout(r,1500)}); const c=document.createElement('canvas'); c.width=160;c.height=90; const x=c.getContext('2d'); x.drawImage(v,0,0,160,90); const d=x.getImageData(0,0,160,90).data; let m=0,q=0,n=0; for(let i=0;i<d.length;i+=4){const y=(d[i]+d[i+1]+d[i+2])/3; m+=y;q+=y*y;n++;} m/=n; out.frames.push([t, Math.round(m), Math.round(Math.sqrt(q/n-m*m))]); }catch(e){ out.frames.push(String(e)); } }
      return JSON.stringify(out); }""", None)
    print(r); print([e[:200] for e in errs if 'agent-proxy' not in e and 'TUNNEL' not in e][:6])
    await b.close()
asyncio.run(main())
