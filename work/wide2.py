import asyncio, sys
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=390,height=844)); await pg.goto('file://'+sys.argv[1]); await pg.wait_for_timeout(500)
    print(await pg.evaluate("()=>{const n=document.querySelector('nav'); const out=[]; let e=n; while(e){const r=e.getBoundingClientRect(); out.push(e.tagName+'.'+e.className+'#'+e.id+' w='+Math.round(r.width)+' '+getComputedStyle(e).display+' ov='+getComputedStyle(e).overflowX); e=e.parentElement;} return out}"))
    print(await pg.evaluate("()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>392 && !e.closest('nav')).filter(e=>!e.closest('.tw,.flow,pre,table.map')).slice(0,6).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right)+' '+(e.textContent||'').slice(0,60))"))
    await b.close()
asyncio.run(main())
