import asyncio
from playwright.async_api import async_playwright
F='/Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-leaderboard-identity-api.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for name,w,h,cs in [('d_dark',1280,900,'dark'),('d_light',1280,900,'light'),('d_phone',390,844,'dark')]:
      ctx=await b.new_context(viewport=dict(width=w,height=h),color_scheme=cs); pg=await ctx.new_page()
      await pg.goto('file://'+F); await pg.wait_for_timeout(800)
      sw=await pg.evaluate("()=>[document.documentElement.scrollWidth, innerWidth]")
      el=await pg.query_selector('#arch'); await el.scroll_into_view_if_needed(); await pg.evaluate("()=>scrollBy(0,-20)")
      await pg.screenshot(path='%s.png'%name); print(name, sw)
      await ctx.close()
    await b.close()
asyncio.run(main())
