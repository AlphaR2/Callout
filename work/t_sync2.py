import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport=dict(width=1440,height=900))
    pr=await ctx.new_page(); await pr.goto('file://'+S+'t_p6.html'); await pr.wait_for_timeout(2500)
    await pr.evaluate("()=>{ try{ __T.GL && (__T.GL.state.asked=true); }catch(e){} __T.setLive(true); }"); await pr.wait_for_timeout(4000)
    print('P', await pr.evaluate("()=>JSON.stringify({id:__T.CONTEST.id, hash:location.hash, sent:__T.EV('AIRBUS.state.sent'), keys:Object.keys(localStorage).filter(k=>/air|contest/i.test(k)).slice(0,10), rec:__T.EV('BOOT.rec?BOOT.rec.id+\" \"+BOOT.rec.phase:null'), t:__T.UI.t, started:__T.CONTEST.startedAt})"))
    sp=await ctx.new_page(); sp.on('framenavigated', lambda f: print('S nav', f.url[-60:]) if f==sp.main_frame else None)
    await sp.goto('file://'+S+'t_s1.html'); await sp.wait_for_timeout(3000)
    print('S', await sp.evaluate("()=>JSON.stringify({id:__T.CONTEST.id, hash:location.hash, role:__T.EV('SESSION.role'), st:__T.EV('JSON.stringify({got:AIRBUS.state.got,f:AIRBUS.state.following,ap:AIRBUS.state.applied})'), rec:__T.EV('BOOT.rec?BOOT.rec.id+\" \"+BOOT.rec.phase:null'), t:__T.UI.t, started:__T.CONTEST.startedAt})"))
    await b.close()
asyncio.run(main())
