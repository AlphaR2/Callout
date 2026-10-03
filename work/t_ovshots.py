import asyncio, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
# (id, phase, js that puts it on air)
L4=['soon','versus','threeway','battle','lineup','round','countdown','h2h','race','results','bracket','tor','clip','breakcard','recap','podium','champion']
L3=['host','trader','trade','caller','stat','market','proof','copy','racebar','poll','upnext']
L5=[('lead','Ada takes #1','+$612','up'),('fill','Dara · short ESZ6 closed','+$310','up'),('stop','Ben · stopped out SOL-PERP','−$250','dn'),('combo','Ada · three in a row','+$96','up'),('out','Eli is tapped out','−$1,500','dn'),('time','Round 1 is over','00:00','volt'),('torn','ESZ6 · LONG','the room splits 5–3','sg')]
L12=[('bug',{'bug':1}),('sb',{'bug':1,'sb':1}),('tk',{'bug':1,'sb':1,'tk':1}),('pt',{'bug':1,'pt':1}),('ms',{'bug':1,'ms':1}),('ps',{'bug':1,'ps':1}),('lb',{'bug':1,'sb':1,'lb':1}),('sh',{'bug':1,'sb':1,'sh':1}),('rg',{'bug':1,'sb':1,'rg':1}),('xp',{'bug':1,'sb':1,'xp':1}),('xc',{'bug':1,'sb':1,'xc':1}),('xr',{'bug':1,'sb':1,'xr':1})]
RESET="""(()=>{ try{ AUTO.kill(true); }catch(e){} Object.keys(ENGINE.air).forEach(k=>ENGINE.air[k]=false); ENGINE.air.pip=false; OV.l3.kind=null; OV.l3.seat=null; OV.alert=null; OV.mo.kind=null; OV.scene=null; OV.bug=null; try{ setProgram(null,'stage'); }catch(e){} render(true); return 1; })()"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport=dict(width=1920,height=1200),device_scale_factor=1.5); pg=await ctx.new_page()
    await pg.goto('file://'+S+'t_p6.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{ try{ __T.GL && (__T.GL.state.asked=true); }catch(e){} __T.setLive(true); }"); await pg.wait_for_timeout(4000)
    await pg.evaluate("s=>__T.EV(s)", "try{ONBOARD.close()}catch(e){}; const st=document.createElement('style'); st.textContent='#pdPgmTag{display:none!important}'; document.head.appendChild(st); 1")
    out={}
    async def shot(name, js, t=None, wait=1700):
      if t: await pg.evaluate("s=>__T.EV(s)", t)
      await pg.evaluate("s=>__T.EV(s)", RESET)
      r=await pg.evaluate("s=>__T.EV(s)", js); await pg.wait_for_timeout(wait)
      el=await pg.query_selector('#hotzone'); await el.screenshot(path=S+'ovshots/'+name+'.png'); out[name]=r
    mid="(()=>{ const sc=contestSchedule(CONTEST), r=sc.segs.find(s=>s.kind==='round'); UI.t=r.from+(r.to-r.from)*0.55; UI.playing=false; render(true); return 1; })()"
    after1="(()=>{ const sc=contestSchedule(CONTEST), r=sc.segs.find(s=>s.kind==='break'); UI.t=r.from+20000; UI.playing=false; render(true); return 1; })()"
    end="(()=>{ const sc=contestSchedule(CONTEST), r=sc.segs[sc.segs.length-1]; UI.t=r.from+20000; UI.playing=false; render(true); return 1; })()"
    await pg.evaluate("s=>__T.EV(s)", mid); await pg.wait_for_timeout(800)
    for n,air in L12:
      await shot('L12_'+n, "(()=>{ Object.assign(ENGINE.air,%s); render(true); return Object.keys(ENGINE.air).filter(k=>ENGINE.air[k]).join(','); })()" % json.dumps({k:True for k in air}))
    for k in L3:
      await shot('L3_'+k, "(()=>{ ENGINE.air.bug=true; ENGINE.air.sb=true; const s=FIELD().find(x=>!x.human)||ME; OV.l3.kind='%s'; OV.l3.seat=s; takeAir('l3',true); render(true); return OV.l3.kind; })()" % k)
    for k,h,v,tn in L5:
      await shot('L5_'+k, "(()=>{ ENGINE.air.bug=true; ENGINE.air.sb=true; PED.push('%s','shot-%s',%s,%s,'%s',{pri:1,auto:true}); const a=PED.state.alerts.find(x=>x.id==='shot-%s'); if(a){a.status='air'; a.upAt=performance.now(); OV.alert=a;} takeAir('al',true); render(true); return !!a; })()" % (k,k,json.dumps(h),json.dumps(v),tn,k))
    for k in L4:
      t = after1 if k in ('results','bracket','tor','clip','breakcard','recap') else end if k in ('podium','champion') else mid
      await shot('L4_'+k, "(()=>{ ENGINE.air.bug=true; OV.mo.kind='%s'; OV.mo.at=performance.now(); takeAir('mo',true); render(true); return OV.mo.kind+'|'+ENGINE.air.mo; })()" % k, t=t, wait=2600)
    print(json.dumps(out)); await b.close()
asyncio.run(main())
