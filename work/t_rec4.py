import asyncio, base64, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 't_p6.html'
KINDS=['lineup','round','bracket','results','podium','champion']
STUB = """()=>{ const c=document.createElement('canvas'); c.width=64; c.height=36; navigator.mediaDevices.getDisplayMedia = async ()=>c.captureStream(30); window.RestrictionTarget = { fromElement: async el => ({el}) }; MediaStreamTrack.prototype.restrictTo = async function(){}; }"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500); await pg.evaluate(STUB)
    await pg.evaluate("s=>__T.EV(s)", "setLive(true); UI.t = CONTEST.startedAt + 12*60000; UI.playing = true; render(true)"); await pg.wait_for_timeout(800)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ if (REC.on) recStop(); if (typeof AUTO!=='undefined' && AUTO.setMode) AUTO.setMode('manual'); })()"); await pg.wait_for_timeout(1500)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ const b=document.createElement('button'); b.id='recGo'; b.style.cssText='position:fixed;left:0;top:0;z-index:999999;width:60px;height:40px'; b.onclick=()=>recStart(); document.body.appendChild(b); })()"); await pg.click('#recGo'); await pg.wait_for_timeout(2500)
    marks=[]
    for k in KINDS:
      t=await pg.evaluate("s=>__T.EV(s)", "(()=>{ ENGINE.air.tk = true; ENGINE.air.mo = true; OV.mo.kind = '%s'; OV.mo.at = performance.now(); render(true); return (performance.now()-REC.t0)/1000; })()" % k)
      marks.append((k,t)); await pg.wait_for_timeout(2600)
    t=await pg.evaluate("s=>__T.EV(s)", "(()=>{ ENGINE.air.mo = false; ENGINE.air.tk = true; render(true); return (performance.now()-REC.t0)/1000; })()"); marks.append(('tape',t)); await pg.wait_for_timeout(3000)
    print('source', await pg.evaluate("s=>__T.EV(s)", "REC.source"), 'snap', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify(SNAP.stats())"))
    await pg.evaluate("s=>__T.EV(s)", "recStop()"); await pg.wait_for_timeout(3000)
    for k,t in marks:
      for dt,tag in ([(2.0,'')] if k!='tape' else [(0.5,'a'),(1.5,'b')]):
        d=await pg.evaluate("""async ([t])=>{ const blob=__T.EV('REC.blob'); const v=document.createElement('video'); v.muted=true; v.src=URL.createObjectURL(blob); await new Promise(r=>{v.onloadeddata=r; setTimeout(r,3000)}); v.currentTime=t; await new Promise(r=>{v.onseeked=r; setTimeout(r,2000)}); const c=document.createElement('canvas'); c.width=960;c.height=540; c.getContext('2d').drawImage(v,0,0,960,540); return c.toDataURL('image/png').split(',')[1]; }""", [t+dt])
        open(S+'rec_%s%s.png'%(k,tag),'wb').write(base64.b64decode(d))
    print('errs',errs[:3]); await b.close()
asyncio.run(main())
