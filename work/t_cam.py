import asyncio, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
async def main():
  F=sys.argv[1]; out=sys.argv[2]; w=int(sys.argv[3]); h=int(sys.argv[4]); code=sys.argv[5] if len(sys.argv)>5 else '1'; live=len(sys.argv)<=6 or sys.argv[6]!='0'
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    mob=w<700; ctx=await b.new_context(viewport=dict(width=w,height=h),is_mobile=mob,has_touch=mob,permissions=['camera','microphone']); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+S+F); await pg.wait_for_timeout(2500)
    if len(sys.argv)>6 and sys.argv[6]=='force':
      print('live', await pg.evaluate("()=>{ try{ __T.GL && (__T.GL.state.asked=true); }catch(e){} __T.setLive(true); return __T.UI.live }")); await pg.wait_for_timeout(int(sys.argv[7]) if len(sys.argv)>7 else 6000)
    elif live:
      LIVE=open(S+'t_all5.py').read().split('LIVE="',1)[1].split('"\nasync')[0]
      print('live', await pg.evaluate(LIVE)); await pg.wait_for_timeout(5000)
    print(await pg.evaluate("s=>__T.EV(s)", code)); await pg.wait_for_timeout(800)
    await pg.screenshot(path=S+out); print('errs',errs[:3]); await b.close()
asyncio.run(main())
