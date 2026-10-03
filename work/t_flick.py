import asyncio, base64, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1] if len(sys.argv)>1 else 't_p6.html'
# the tab capture sends a frame only when the picture changes: here, once every 1.5 s (a still program)
STUB = """()=>{ const c=document.createElement('canvas'); c.width=1280; c.height=720; const x=c.getContext('2d'); let n=0; const paint=()=>{ n++; x.fillStyle='hsl('+(n*40%360)+',70%,45%)'; x.fillRect(0,0,1280,720); }; paint(); setInterval(paint, 1500);
  navigator.mediaDevices.getDisplayMedia = async ()=>{ const st=c.captureStream(); window.__tabTrack = st.getVideoTracks()[0]; return st; }; window.RestrictionTarget = { fromElement: async el => ({el}) }; MediaStreamTrack.prototype.restrictTo = async function(){}; }"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500); await pg.evaluate(STUB)
    await pg.evaluate("s=>__T.EV(s)", "(()=>{ GL.state.asked = true; setLive(true); })()"); await pg.wait_for_timeout(9000)
    r=await pg.evaluate("s=>__T.EV(s)", "JSON.stringify({live: UI.live, rec: REC.on, src: REC.source, mode: REC.mode, el: REC.el, co: REC.co, switches: REC.switches || 0, W: COMP.W, H: COMP.H})"); print('still program:', r)
    await pg.evaluate("s=>__T.EV(s)", "setLive(false)"); await pg.wait_for_timeout(2500)
    b64=await pg.evaluate("s=>__T.EV(s)", "new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result.split(',')[1]); fr.readAsDataURL(REC.blob); })")
    open(S+'take_test.bin','wb').write(base64.b64decode(b64)); print('blob', len(b64)*3//4, 'errs', errs[:3]); await b.close()
asyncio.run(main())
