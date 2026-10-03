import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  F=sys.argv[1]; out=sys.argv[2]; w=int(sys.argv[3]) if len(sys.argv)>3 else 1440; h=int(sys.argv[4]) if len(sys.argv)>4 else 900; code=sys.argv[5] if len(sys.argv)>5 else ''
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=w<700
    ctx=await b.new_context(viewport=dict(width=w,height=h), is_mobile=mob, has_touch=mob); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
    if code: print(await pg.evaluate("s=>__T.EV(s)", code)); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=S+out); print('errs',errs[:3]); await b.close()
asyncio.run(main())
