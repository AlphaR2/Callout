import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page()
    await pg.set_content('<body><canvas id=c width=400 height=200></canvas></body>')
    r=await pg.evaluate("""async()=>{ const svg='<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="font:30px sans-serif;color:red;background:#222">Hello <b>FO</b></div></foreignObject></svg>'; const img=new Image(); img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg); await img.decode(); const c=document.getElementById('c'), x=c.getContext('2d'); x.drawImage(img,0,0); try{ const d=c.toDataURL(); const px=x.getImageData(20,20,1,1).data; return 'ok '+d.length+' px '+Array.from(px)} catch(e){ return 'tainted '+e.message } }""")
    print(r); await b.close()
asyncio.run(main())
