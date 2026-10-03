import asyncio
from playwright.async_api import async_playwright
F='/Users/nzubechukwuezudo/Downloads/earnduel/work/t_v3.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport=dict(width=1440,height=900))).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{const T=__T; T.SEATS.slice(0,5).forEach(s=>T.LIVEST.invited.add(s.id)); T.setLive(true);}")
    await pg.wait_for_timeout(210000)
    print(await pg.evaluate("()=>{const T=__T,rs=Object.values(T.SEAL.results); return {flips:rs.length, void:rs.filter(r=>r.void).length, backs:rs.reduce((a,r)=>a+r.tally.back,0), log:T.SEAL.log.reduce((a,l)=>(a[l.kind]=(a[l.kind]||0)+1,a),{})}}"))
    res=await pg.evaluate('()=>window.__evals()'); bad=[x for x in res if not x['ok']]; print('EVALS',len(res)-len(bad),'/',len(res)); [print(' FAIL',x['name'],x['detail'][:200]) for x in bad]
    [print('ERR',e[:200]) for e in errs[:5]]
    await b.close()
asyncio.run(main())
