import asyncio, sys, json
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
JS='''()=>{ const out={}; const sp=document.getElementById('sp'); const els=[...sp.querySelectorAll('*')];
 for (const ss of document.styleSheets){ let rules; try{rules=ss.cssRules}catch(e){continue}
  const walk=rs=>{ for(const r of rs){ if(r.cssRules && !r.selectorText){ walk(r.cssRules); continue;} if(!r.selectorText) continue; if(/#sp\\b|body\\.spx/.test(r.selectorText)) continue;
    const parts=r.selectorText.split(','); for(const p of parts){ let hit=null; try{ hit=els.find(e=>e.matches(p)); }catch(e){} if(hit){ const k=p.trim(); out[k]=(out[k]||'')+''; out[k]=r.style.cssText.slice(0,140)+' <= '+hit.className.baseVal!==undefined?hit.tagName:hit.className; } } } };
  walk(rules); }
 return out; }'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); res={}
    for (w,h) in [(1440,900),(390,844)]:
      ctx=await b.new_context(viewport=dict(width=w,height=h)); pg=await ctx.new_page()
      await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(3000)
      for page in ['watch','copy','league','rooms','hall','feed','you']:
        await pg.evaluate("p=>__T.SPEC.setPage(p)",page); await pg.wait_for_timeout(400)
        for sh in [None,'copy','basket','research']:
          if sh=='copy': await pg.evaluate("()=>{const s=__T.SPEC; const r=__T.standingsLive(__T.UI.t).find(x=>!x.out); s.openSheet({kind:'copy',sid:r.seat.id})}")
          elif sh: await pg.evaluate("k=>__T.SPEC.openSheet({kind:k})",sh)
          await pg.wait_for_timeout(300)
          r=await pg.evaluate(JS); res.update(r)
          await pg.evaluate("()=>__T.SPEC.closeSheet()")
      await ctx.close()
    await b.close()
    for k in sorted(res): print(k)
asyncio.run(main())
