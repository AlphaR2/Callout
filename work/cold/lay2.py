import sys, os
from playwright.sync_api import sync_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]); PROF=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/.tmp/cold_profile')
with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(PROF, viewport={'width':W,'height':H}); pg=ctx.pages[0]
  pg.goto('file://'+os.path.abspath('perch-producer-v7.html')); pg.wait_for_timeout(2500)
  print(pg.evaluate("""()=>{ const L=[]; const d=(e,depth)=>{ if(!e.getClientRects().length) return; const r=e.getBoundingClientRect(), s=getComputedStyle(e); L.push('  '.repeat(depth)+(e.id?'#'+e.id:e.tagName)+'.'+[...e.classList].slice(0,3).join('.')+' '+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+s.position); };
    const lc=document.querySelector('.lcol'); [...lc.children].forEach(c=>d(c,0));
    ['v7Doors','pdDock','v7Rail','v7Session','v7Take','pdDesk'].forEach(id=>{ const e=document.getElementById(id); if(e) d(e,0); });
    document.querySelectorAll('.ppv7-desk,[class*=take]').forEach(e=>d(e,1));
    return L.join('\\n') }"""))
  ctx.close()
