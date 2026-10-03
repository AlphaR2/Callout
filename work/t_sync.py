import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
P=sys.argv[1] if len(sys.argv)>1 else 't_p6.html'
ST="()=>JSON.stringify({c:__T.CONTEST.name, prog:__T.EV('PROGRAM.seat?PROGRAM.seat.id:null'), kind:__T.EV('PROGRAM.kind'), air:__T.EV('Object.keys(ENGINE.air).filter(k=>ENGINE.air[k]).sort().join(\",\")'), l3:__T.EV('OV.l3?OV.l3.kind:null'), mo:__T.EV('OV.mo?OV.mo.kind:null'), src:__T.EV('document.getElementById(\"program\")?document.getElementById(\"program\").dataset.src:null'), mode:__T.EV('AUTO.mode'), t:Math.round(__T.UI.t/1000)})"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport=dict(width=1440,height=900)); errs=[]
    pr=await ctx.new_page(); pr.on('pageerror',lambda e: errs.append('P '+str(e)))
    await pr.goto('file://'+S+P); await pr.wait_for_timeout(2500)
    print('live', await pr.evaluate("()=>{ try{ __T.GL && (__T.GL.state.asked=true); }catch(e){} __T.setLive(true); return __T.UI.live }")); await pr.wait_for_timeout(6000)
    sp=await ctx.new_page(); sp.on('pageerror',lambda e: errs.append('S '+str(e)))
    await sp.goto('file://'+S+'t_s1.html'); await sp.wait_for_timeout(4000)
    same=0; n=8
    for i in range(n):
      a=json.loads(await pr.evaluate(ST)); c=json.loads(await sp.evaluate(ST))
      keys=['c','prog','kind','air','l3','mo','src']; eq=all(a.get(k)==c.get(k) for k in keys); same+=eq
      print(i,'SAME' if eq else 'DIFF', 'P',a,'\n   S',c) if not eq or i<2 else print(i,'SAME',a['prog'],a['air'],a['l3'],'t',a['t'],c['t'],'mode',c['mode'])
      await pr.wait_for_timeout(2500)
    print('agree',same,'/',n)
    await sp.screenshot(path=S+'sync_s.png'); await pr.screenshot(path=S+'sync_p.png')
    print('spectator evals', await sp.evaluate("()=>window.__evals().filter(x=>/R16[78]/.test(x.name)).map(x=>x.ok+' '+x.name+' :: '+x.detail).join('\\n')"))
    await pr.evaluate("()=>__T.setLive(false)"); await pr.wait_for_timeout(7000)
    print('after producer ends:', await sp.evaluate("()=>document.getElementById('spAirSrc') && document.getElementById('spAirSrc').textContent"), await sp.evaluate("()=>__T.EV('AUTO.mode')"))
    print('errs',errs[:4]); await b.close()
asyncio.run(main())
