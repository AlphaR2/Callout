import asyncio, json, sys
from playwright.async_api import async_playwright
SP='/Users/nzubechukwuezudo/Downloads/earnduel/work'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--enable-usermedia-screen-capturing','--auto-accept-this-tab-capture'])
    ctx=await b.new_context(viewport={'width':1400,'height':900})
    pg=await ctx.new_page()
    logs=[]
    pg.on('console', lambda m: logs.append(m.type+': '+m.text[:200]))
    await pg.goto('file://'+SP+'/v7.html#producer'); await pg.wait_for_timeout(4500)
    ks=await pg.evaluate("Object.keys(localStorage).map(k=>k+' '+localStorage.getItem(k).length)")
    print('LS at boot',ks)
    print(await pg.evaluate("JSON.stringify({live:__V7.ui().live, c:(({name,startedAt,endedAt,createdAt,id})=>({name,startedAt,endedAt,createdAt,id}))(__V7.contest())})"))
    r=await pg.evaluate("(()=>{try{return 'newc '+NEWC.create()}catch(e){return String(e)}})()")
    print(r)
    r=await pg.evaluate("(()=>{try{return 'golive '+__V3.AIR.on()}catch(e){return String(e)}})()")
    print(r); await pg.wait_for_timeout(1500)
    print(await pg.evaluate("JSON.stringify({live:__V7.ui().live, st:__V7.contest().startedAt, toast:(document.getElementById('toast')||{}).textContent})"))
    if not await pg.evaluate("__V7.ui().live"):
      await pg.evaluate("__V7.setLive(true)"); await pg.wait_for_timeout(1500)
      print('forced', await pg.evaluate("JSON.stringify({live:__V7.ui().live, st:__V7.contest().startedAt, toast:(document.getElementById('toast')||{}).textContent})"))
    await pg.wait_for_timeout(5000)
    await pg.screenshot(path=SP+'/a_live.png')
    mode=sys.argv[1] if len(sys.argv)>1 else 'air'
    if mode=='air': await pg.evaluate("__V3.AIR.off()")
    elif mode=='doors': await pg.evaluate("DOORS7.close()")
    elif mode=='rec': await pg.evaluate("__V7.recStop()")
    await pg.wait_for_timeout(3000)
    info=await pg.evaluate("""(()=>{const s=document.getElementById('shTake');const cs=s&&getComputedStyle(s);let anc=s,hid=[];while(anc){const c=getComputedStyle(anc);if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0)hid.push(anc.id||anc.className);anc=anc.parentElement}
     const r=s&&s.getBoundingClientRect();return JSON.stringify({cls:s&&s.className,disp:cs&&cs.display,z:cs&&cs.zIndex,rect:r&&[r.x,r.y,r.width,r.height],hidden:hid,body:(document.getElementById('takeBody')||{}).innerText.slice(0,300),live:__V7.ui().live,c:__V7.contest().name+' st='+__V7.contest().startedAt,toast:(document.getElementById('toast')||{}).textContent, bodycls:document.body.className})})()""")
    print('AFTER',mode,info)
    await pg.screenshot(path=SP+'/a_after_'+mode+'.png')
    ks=await pg.evaluate("Object.keys(localStorage)")
    print('LS after',ks)
    await pg.reload(); await pg.wait_for_timeout(4500)
    print('reload', await pg.evaluate("JSON.stringify({live:__V7.ui().live, c:(({name,startedAt,endedAt,createdAt,id})=>({name,startedAt,endedAt,createdAt,id}))(__V7.contest())})"))
    await pg.screenshot(path=SP+'/a_reload_'+mode+'.png')
    print('\n'.join([l for l in logs if l.startswith('error')][:15]))
    await b.close()
asyncio.run(main())
