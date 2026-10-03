import asyncio
from playwright.async_api import async_playwright
O='/Users/nzubechukwuezudo/Downloads/earnduel/outputs/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for f in ['arena-pipeline-and-rulebook-v2.html','perch-production-handover-v2.html','auto-producer-pipeline.html','time-pipeline.html']:
      for w in [390,1440]:
        pg=await b.new_page(viewport=dict(width=w,height=900)); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto('file://'+O+f); await pg.wait_for_timeout(400)
        r=await pg.evaluate("()=>[document.documentElement.scrollWidth, innerWidth, !!document.getElementById('v2-23')||!!document.getElementById('v5-spectator')||!!document.getElementById('s18b')||!!document.getElementById('t16b')]")
        print(f,w,r,errs[:2]); await pg.close()
    await b.close()
asyncio.run(main())
