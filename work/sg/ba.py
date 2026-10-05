import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
def run(V, out):
  with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); pg=ctx.new_page()
    pg.goto('file://'+S+V+'#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Thursday Open', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for pid in pg.evaluate("()=>(window.__V7.directory()||[]).map(d=>d.id).filter(Boolean).slice(0,3)"): pg.evaluate("id=>window.__V7.seat(id)", pid)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(2500); pg.evaluate("()=>DOORS7.ring(true)"); pg.wait_for_timeout(16500)
    pg.evaluate("()=>{ const u=window.__V7.ui(); const r=window.__V7.schedule().segs.find(s=>s.kind==='round'); u.t = r.from + 6*60000; }"); pg.wait_for_timeout(9000)
    pg.query_selector('#hotzone').screenshot(path=S+'sg/'+out)
    b.close()
run('v7old.html','before.png'); run('v7.html','after.png')
from PIL import Image, ImageDraw
a=Image.open(S+'sg/before.png').convert('RGB'); c=Image.open(S+'sg/after.png').convert('RGB'); w=1200
a=a.resize((w,int(a.size[1]*w/a.size[0]))); c=c.resize((w,int(c.size[1]*w/c.size[0])))
s=Image.new('RGB',(w,a.size[1]+c.size[1]+60),(11,12,14)); d=ImageDraw.Draw(s)
d.text((12,6),'BEFORE · V7 classic stage',fill=(240,174,60)); s.paste(a,(0,26)); d.text((12,a.size[1]+34),'AFTER · V7 stage grid',fill=(215,240,74)); s.paste(c,(0,a.size[1]+56))
s.save(S+'sg/before_after.png'); print(a.size, c.size)
