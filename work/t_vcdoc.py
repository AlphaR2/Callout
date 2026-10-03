import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h,tag in [(1280,900,'d'),(390,844,'m')]:
      pg=await b.new_page(viewport=dict(width=w,height=h)); await pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/outputs/venue-canvas-guide.html'); await pg.wait_for_timeout(800)
      print(tag, await pg.evaluate("()=>({sw:document.documentElement.scrollWidth, w:innerWidth, h:document.body.scrollHeight, over:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(); return r.right>innerWidth+1 && !e.closest('.tw,pre,.flowsvg')}).slice(0,5).map(e=>e.tagName+'.'+e.className)})"))
      await pg.screenshot(path=f'vcdoc_{tag}.png')
      for sel,name in [('#v5','arch'),('#v6','pipe')]:
        el=await pg.query_selector(sel); await el.screenshot(path=f'vcdoc_{tag}_{name}.png') if tag=='d' else None
    await b.close()
asyncio.run(main())
