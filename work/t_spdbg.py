import asyncio
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
JS = r"""() => __T.EV("JSON.stringify([CANVAS.apply({ id: 'pz1', name: 'P', kind: 'amm', key: 'k', code: 'C', markets: ['JUP/USDC'], brand: { color: '#8FB8C9', letter: 'Q' } }), Object.keys(SP.INSTRUMENTS), CONTEST.startedAt])")"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport=dict(width=1440,height=900))
    await pg.goto('file://'+S+'t_s1.html'); await pg.wait_for_timeout(3000)
    print(await pg.evaluate(JS))
    await b.close()
asyncio.run(main())
