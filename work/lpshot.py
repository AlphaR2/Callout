import asyncio
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        await pg.goto('file://'+__import__('os').path.abspath('lp/project/Main.dc.html')); await pg.wait_for_timeout(800)
        r=await pg.evaluate('''()=>{const root=document.querySelector('x-dc > div')||document.querySelector('body > div');const out=[];for(const c of root.children){const h=c.getBoundingClientRect().height,sh=c.scrollHeight;out.push([c.id||c.textContent.trim().slice(0,30),Math.round(h),sh]);}
        // overflow check: any child whose bottom exceeds its section
        const bad=[];for(const c of root.children){const b=c.getBoundingClientRect().bottom;c.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect();if(r.height&&r.bottom>b+1)bad.push((c.id||'?')+':'+e.tagName+':'+(e.textContent||'').trim().slice(0,30));});}
        return [out,bad.slice(0,15),root.scrollHeight];}''')
        for x in r[0]: print(x)
        print('overflow',r[1],'total',r[2])
        await pg.set_viewport_size({'width':1440,'height':16366}); await pg.screenshot(path='lp_full.png',full_page=True)
        for n,(y,h) in {'hero':(0,900),'deliv':(None,0)}.items(): pass
        await b.close()
asyncio.run(m())
