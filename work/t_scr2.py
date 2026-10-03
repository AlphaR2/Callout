import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 't_p6.html'
STUB = """()=>{ const c=document.createElement('canvas'); c.width=1280; c.height=720; const x=c.getContext('2d'); let n=0; setInterval(()=>{ n++; x.fillStyle='#1d4ed8'; x.fillRect(0,0,1280,720); x.fillStyle='#fff'; x.font='80px sans-serif'; x.fillText('MY TRADING WINDOW '+n,80,360); }, 50);
  window.__disp = 0; const dead=document.createElement('canvas'); dead.width=64; dead.height=36; window.RestrictionTarget = { fromElement: async el => ({el}) }; MediaStreamTrack.prototype.restrictTo = async function(){}; navigator.mediaDevices.getDisplayMedia = async (o)=>{ window.__disp++; if (o && o.preferCurrentTab) return dead.captureStream(30); window.__dispOpts = (window.__dispOpts||[]).concat([JSON.stringify(o)]); const st=c.captureStream(30); try { const t=st.getVideoTracks()[0]; t.getSettings = () => ({ displaySurface: 'window', width:1280, height:720 }); } catch(e){} return st; }; }"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500); await pg.evaluate(STUB)
    await pg.evaluate("s=>__T.EV(s)", "FLOOR.setPlay(CONTEST,'floor'); render(true)"); await pg.wait_for_timeout(500)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){ document.querySelector('[data-pass]').click(); n++; } GL.go(4); setLive(true); render(true); })()"); await pg.wait_for_timeout(1500)
    # press the Producer's Screen key (layer dock)
    btn = await pg.query_selector('#pdDock [data-k="screen"], #pdDock button:has-text("Screen")')
    print('screen btn', bool(btn))
    if btn: await btn.click()
    await pg.wait_for_timeout(1500)
    samples=[]
    for i in range(12):
      samples.append(await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({pgm: PROGRAM.seat ? PROGRAM.seat.id : 'stage', kind: PROGRAM.kind, scr: !!SCREEN.stream, feed: !!FeedTransport.subscribe(ME.id,'screen'), stageVid: (()=>{const v=$('stageVid'); return v && v.srcObject ? (v.srcObject===SCREEN.stream?'SCREEN':v.srcObject===camStream?'cam':'other') : 'none'})(), progKind: ($('progKind')||{}).textContent, disp: window.__disp})"))
      await pg.wait_for_timeout(700)
    for s_ in samples[-2:]: print(s_)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ ENGINE.air.mo=false; render(true); })()")
    await pg.wait_for_timeout(2500)
    print('rec', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({on: REC.on, src: REC.source})"))
    await pg.evaluate("s=>__T.EV(s)", "recStop()"); await pg.wait_for_timeout(3000)
    import base64
    for t in [1.0, 6.0, 12.0]:
      d=await pg.evaluate("""async ([t])=>{ const blob=__T.EV('REC.blob'); if(!blob) return null; const v=document.createElement('video'); v.muted=true; v.src=URL.createObjectURL(blob); await new Promise(r=>{v.onloadeddata=r; setTimeout(r,3000)}); v.currentTime=t; await new Promise(r=>{v.onseeked=r; setTimeout(r,2000)}); const c=document.createElement('canvas'); c.width=960;c.height=540; const x=c.getContext('2d'); x.drawImage(v,0,0,960,540); const p=x.getImageData(480,270,1,1).data; window.__px=Array.from(p); return c.toDataURL('image/png').split(',')[1]; }""", [t])
      if d: open(S+'scr_rec_%d.png'%int(t),'wb').write(base64.b64decode(d)); print('frame',t, await pg.evaluate('()=>window.__px'))
    await pg.screenshot(path=S+'scr_prod.png')
    print('opts', await pg.evaluate("()=>window.__dispOpts"))
    print('errs', errs[:3]); await b.close()
asyncio.run(main())
