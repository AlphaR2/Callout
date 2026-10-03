import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
STUB = """(mode)=>{ const c=document.createElement('canvas'); c.width=640; c.height=360; const x=c.getContext('2d'); let n=0;
  if (mode==='live') setInterval(()=>{ n++; x.fillStyle='hsl('+(n*7%360)+',80%,50%)'; x.fillRect(0,0,640,360); x.fillStyle='#fff'; x.fillRect((n*9)%600,100,40,40); }, 33);
  navigator.mediaDevices.getDisplayMedia = async ()=>{ const st=c.captureStream(30); return st; };
  window.RestrictionTarget = { fromElement: async el => ({el}) };
  MediaStreamTrack.prototype.restrictTo = async function(){ return; }; }"""
ANALYSE = """async s=>{ const blob = __T.EV('REC.blob'); if(!blob) return 'no blob';
      const v=document.createElement('video'); v.muted=true; v.src=URL.createObjectURL(blob); await new Promise(r=>{v.onloadeddata=r; v.onerror=r; setTimeout(r,4000)});
      const out={size:blob.size,type:blob.type,w:v.videoWidth,h:v.videoHeight,frames:[], src: __T.EV('REC.source'), el: __T.EV('REC.el'), co: __T.EV('REC.co')};
      for (const t of [0.5,2,4]) { v.currentTime=t; await new Promise(r=>{v.onseeked=r; setTimeout(r,1500)}); const c=document.createElement('canvas'); c.width=160;c.height=90; const x=c.getContext('2d'); x.drawImage(v,0,0,160,90); const d=x.getImageData(0,0,160,90).data; let m=0,q=0,n=0,sat=0; for(let i=0;i<d.length;i+=4){const y=(d[i]+d[i+1]+d[i+2])/3; m+=y;q+=y*y;n++; sat+=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]);} m/=n; out.frames.push([t, Math.round(m), Math.round(Math.sqrt(q/n-m*m)), Math.round(sat/n)]); }
      return JSON.stringify(out); }"""
async def run(b, mode):
    pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate(STUB, mode)
    await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.playing = true; render(true)"); await pg.wait_for_timeout(500)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ if (REC.on) recStop(); })()"); await pg.wait_for_timeout(1500)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ const b=document.createElement('button'); b.id='recGo'; b.style.cssText='position:fixed;left:0;top:0;z-index:999999;width:60px;height:40px'; b.onclick=()=>recStart(); document.body.appendChild(b); })()"); await pg.click('#recGo'); await pg.wait_for_timeout(6000)
    await pg.evaluate("s=>__T.EV(s)", "recStop()"); await pg.wait_for_timeout(2500)
    print(mode, await pg.evaluate(ANALYSE, None), errs[:2]); await pg.close()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for mode in ['live','dead']: await run(b, mode)
    await b.close()
asyncio.run(main())
