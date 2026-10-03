import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
JS='''()=>{ const el=document.querySelector('#sp .xroom .xrt i'); const b=document.querySelector('#sp .xroom .xrt b'); const out=[];
 for (const ss of document.styleSheets){ let rules; try{rules=ss.cssRules}catch(e){continue}
  const walk=rs=>{ for(const r of rs){ if(r.cssRules && !r.selectorText){ walk(r.cssRules); continue;} if(!r.selectorText) continue;
    try{ if(el.matches(r.selectorText)) out.push('I '+r.selectorText.slice(0,120)+' {'+r.style.cssText.slice(0,160)); if(b.matches(r.selectorText)) out.push('B '+r.selectorText.slice(0,120)+' {'+r.style.cssText.slice(0,160)); }catch(e){} } }; walk(rules); }
 return out.join('\\n'); }'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>__T.SPEC.setPage('rooms')"); await pg.wait_for_timeout(500)
    print(await pg.evaluate(JS)); await b.close()
asyncio.run(main())
