import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
Q="()=>JSON.stringify({id:__T.CONTEST.id,name:__T.CONTEST.name,created:__T.CONTEST.createdAt,all:__T.ALL.map(s=>s.id).join(','),inv:[...__T.LIVEST.invited].join(','),t0:__T.EV('M.t0'),calls:__T.EV('CALLS.length+\":\"+(CALLS[3]&&CALLS[3].id)'),size:__T.CONTEST.size,ls:Object.keys(localStorage).filter(k=>/contest|perch/.test(k)).join(',')})"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context()
    a=await ctx.new_page(); await a.goto('file://'+S+'t_p6.html'); await a.wait_for_timeout(2500); print('P1',await a.evaluate(Q))
    c=await ctx.new_page(); await c.goto('file://'+S+'t_p5.html'); await c.wait_for_timeout(2500); print('P2',await c.evaluate(Q))
    ctx2=await b.new_context(); d=await ctx2.new_page(); await d.goto('file://'+S+'t_p6.html'); await d.wait_for_timeout(2500); print('P3 fresh ctx',await d.evaluate(Q))
    await b.close()
asyncio.run(main())
