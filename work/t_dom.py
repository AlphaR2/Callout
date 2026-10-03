from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080}); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(3000)
    print(pg.evaluate("""()=>{let e=document.getElementById('v3air'),o=[];for(let i=0;i<5&&e;i++){const r=e.getBoundingClientRect();o.push(e.tagName+'#'+e.id+'.'+[...e.classList].join('.')+' '+Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height));e=e.parentElement}return o.join('\\n')}"""))
    print(pg.evaluate("""()=>{const a=document.getElementById('v3air'); const c=a.parentElement; return [...c.children].map(x=>x.tagName+'#'+x.id+'.'+x.className.toString().slice(0,40)).join(' | ')}"""))
    b.close()
