import sys, os
from playwright.sync_api import sync_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]); PROF=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/cold_profile')
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(PROF, viewport={'width':W,'height':H}); pg=ctx.pages[0]
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(2500)
  print(pg.evaluate("""()=>{ const c=[...document.querySelectorAll('canvas')].filter(x=>x.getClientRects().length).sort((a,b)=>b.width*b.height-a.width*a.height)[0];
   const out=[]; let e=c; while(e&&e!==document.body){ const r=e.getBoundingClientRect(), s=getComputedStyle(e); out.push((e.id?'#'+e.id:'')+'.'+[...e.classList].join('.')+' '+e.tagName+' '+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' disp='+s.display+' gtc='+s.gridTemplateColumns.slice(0,60)+' ar='+s.aspectRatio+' maxw='+s.maxWidth+' maxh='+s.maxHeight+' w='+s.width); e=e.parentElement; } return out.join('\\n') }"""))
  ctx.close()
