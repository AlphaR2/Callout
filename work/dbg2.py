import asyncio, json, sys
from playwright.async_api import async_playwright
F='/Users/nzubechukwuezudo/Downloads/earnduel/work/'+(__import__('os').environ.get('TF','t_v5.html'))
JS=sys.argv[1]; VP=sys.argv[2] if len(sys.argv)>2 else 'desktop'; SHOT=sys.argv[3] if len(sys.argv)>3 else ''
SZ={'desktop':dict(width=1440,height=900),'phone':dict(width=390,height=844),'side':dict(width=844,height=390),'wide':dict(width=1920,height=1200),'laptop':dict(width=1280,height=760)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP in('phone','side')
    pg=await (await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob,device_scale_factor=2 if mob else 1)).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2000)
    for part in JS.split('|||'):
      if part.startswith('WAIT'): await pg.wait_for_timeout(int(part[4:])); continue
      r=await pg.evaluate('async()=>{'+part+'}'); 
      if r is not None: print(json.dumps(r)[:4000])
    if SHOT: await pg.screenshot(path='/Users/nzubechukwuezudo/Downloads/earnduel/work/'+SHOT+'.png')
    for e in errs[:8]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
