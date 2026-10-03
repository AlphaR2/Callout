import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(headless=False, args=['--use-fake-ui-for-media-stream','--auto-accept-this-tab-capture','--auto-select-tab-capture-source-by-title=PERCH','--enable-features=ElementCapture'])
    pg=await b.new_page(); await pg.goto('file://'+S+'t_p5.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate("()=>{ const b=document.createElement('button'); b.id='g'; b.style.cssText='position:fixed;left:0;top:0;z-index:999999;width:60px;height:40px'; b.onclick=async()=>{ try{ const d=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false,preferCurrentTab:true,selfBrowserSurface:'include'}); window.__g='ok '+d.getVideoTracks()[0].label; }catch(e){ window.__g='err '+e.name+' '+e.message; } }; document.body.appendChild(b); }")
    await pg.click('#g'); await pg.wait_for_timeout(3000); print(await pg.evaluate("()=>window.__g")); await b.close()
asyncio.run(main())
