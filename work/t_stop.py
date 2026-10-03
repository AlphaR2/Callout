import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
STUB = """()=>{ const c=document.createElement('canvas'); c.width=640; c.height=360; const x=c.getContext('2d'); let n=0; setInterval(()=>{ n++; x.fillStyle='hsl('+(n*7%360)+',80%,50%)'; x.fillRect(0,0,640,360); }, 33);
  navigator.mediaDevices.getDisplayMedia = async ()=>{ const st=c.captureStream(30); window.__tabTrack = st.getVideoTracks()[0]; return st; }; window.RestrictionTarget = { fromElement: async el => ({el}) }; MediaStreamTrack.prototype.restrictTo = async function(){}; }"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+'t_p6.html'); await pg.wait_for_timeout(2500); await pg.evaluate(STUB)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ const b=document.createElement('button'); b.id='g'; b.style.cssText='position:fixed;left:0;top:0;z-index:999999;width:60px;height:40px'; b.onclick=()=>{ GL.go(1); let n=0; while(document.querySelector('[data-pass]') && n<10){ document.querySelector('[data-pass]').click(); n++; } GL.go(4); setLive(true); }; document.body.appendChild(b); })()")
    await pg.click('#g'); await pg.wait_for_timeout(3000)
    print('before', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({live: UI.live, rec: REC.on, src: REC.source})"))
    # the user presses Chrome's Stop sharing on the tab capture
    await pg.evaluate("()=>{ const t=window.__tabTrack; t.stop(); t.dispatchEvent(new Event('ended')); }"); await pg.wait_for_timeout(3000)
    print('after ', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({live: UI.live, rec: REC.on, src: REC.source, co: REC.co, el: REC.el, chunks: REC.chunks.length})"))
    await pg.evaluate("s=>__T.EV(s)", "setLive(false)"); await pg.wait_for_timeout(2500)
    print('ended ', await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({live: UI.live, rec: REC.on, blob: REC.blob && REC.blob.size})"))
    print('errs', errs[:3]); await b.close()
asyncio.run(main())
