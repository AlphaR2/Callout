import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=sys.argv[1]; pre=sys.argv[2]
SZ={'laptop':(1280,720),'mac':(1440,780),'tablet':(820,1180),'side':(844,390),'small':(1024,640),'wide':(1920,1080)}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k,(w,h) in SZ.items():
      mob=k in('side',)
      ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=mob,has_touch=mob); pg=await ctx.new_page()
      await pg.goto('file://'+S+F); await pg.wait_for_timeout(2200)
      info=await pg.evaluate("""()=>{const q=s=>{const e=document.querySelector(s); if(!e) return 'none'; const r=e.getBoundingClientRect(); return [r.x|0,r.y|0,r.width|0,r.height|0, getComputedStyle(e).display]}; return {dock:q(document.getElementById('pdDock')?'#pdDock':'#edDock'), tab:q(document.getElementById('pdTabbar')?'#pdTabbar':'#edTabs'), mon:q('#pdMon'), docH:document.documentElement.scrollHeight, vh:innerHeight, bodyOv:getComputedStyle(document.body).overflow}}""")
      print(k,info)
      await pg.screenshot(path=S+'%s_%s.png'%(pre,k)); await ctx.close()
    await b.close()
asyncio.run(main())
