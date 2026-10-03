import asyncio, json, sys
from playwright.async_api import async_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F=S+(sys.argv[2] if len(sys.argv)>2 else 't_v5.html')
VP=sys.argv[1] if len(sys.argv)>1 else 'desktop'
SZ={'desktop':dict(width=1440,height=900),'laptop':dict(width=1280,height=720),'phone':dict(width=390,height=844),'side':dict(width=844,height=390)}[VP]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); mob=VP in('phone','side')
    ctx=await b.new_context(viewport=SZ,is_mobile=mob,has_touch=mob)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+F); await pg.wait_for_timeout(2500)
    # how does a user open it? list candidate openers
    print('openers', await pg.evaluate("""()=>[...document.querySelectorAll('button,[role=button]')].filter(b=>/go live|set ?up|contest/i.test(b.textContent+' '+(b.getAttribute('aria-label')||''))).slice(0,12).map(b=>({id:b.id,cls:b.className.slice(0,40),t:(b.textContent||'').trim().slice(0,30),vis:!!b.offsetParent}))"""))
    SP=sys.argv[3] if len(sys.argv)>3 else None
    await pg.evaluate("()=>{ const b=[...document.querySelectorAll('.tbi')].find(x=>x.offsetParent && /Contest/.test(x.textContent)) || document.querySelector('#v3stream'); if(b.id==='v3stream'){ b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); b.click(); } else b.click(); }"); await pg.wait_for_timeout(500)
    if SP:
      await pg.evaluate("(v)=>{const b=document.querySelector('#liveBody .gl-seg[data-seg=spons] button[data-v='+v+']'); if(b) b.click(); else console.log('no spons seg')}", SP); await pg.wait_for_timeout(300)
      print('spons now', await pg.evaluate("()=>__T.GL.state.spons"))
    for i in range(8):
      st=await pg.evaluate("""()=>{const h=document.getElementById('liveBody'); const f=h.querySelector('.gl-foot2'), n=f&&f.querySelector('.next'); const r=f?f.getBoundingClientRect():null; const hb=h.querySelector('#goBtn'); const hr=hb?hb.getBoundingClientRect():null;
        const top = n ? document.elementFromPoint(n.getBoundingClientRect().x+5, n.getBoundingClientRect().y+5) : null;
        return {step:__T.GL.step, foot:r&&{y:Math.round(r.y),h:Math.round(r.height),vh:innerHeight}, next:n&&n.dataset.step, nextHit: n? (top===n||n.contains(top)) : null, topEl: top&&(top.className||top.tagName), hold:hr&&{y:Math.round(hr.y),h:Math.round(hr.height),off:hb.classList.contains('off'),why:hb.textContent.slice(0,90)}, body:h.querySelector('.gl-body')&&{sh:h.querySelector('.gl-body').scrollHeight,ch:h.querySelector('.gl-body').clientHeight}}}""")
      print(json.dumps(st))
      await pg.screenshot(path=S+'glnav_%s_%s_%d.png'%(VP,SP,i))
      if not st['next']: break
      nb=pg.locator('#liveBody .gl-foot2 .next')
      try: await nb.click(timeout=2000)
      except Exception as e: print('CLICK FAIL',str(e)[:200]); break
      await pg.wait_for_timeout(300)
    # now try to hold
    for k in range(4):
      fx=pg.locator('#liveBody .gl-fix.under .gl-btn.prim')
      if not await fx.count(): break
      t=await fx.first.text_content(); await fx.first.scroll_into_view_if_needed(); await fx.first.click(); await pg.wait_for_timeout(300); print('fixed:',t)
    await pg.screenshot(path=S+'glnav_%s_%s_%s_fixed.png'%(F[-9:-5],VP,SP))
    hb=pg.locator('#liveBody #goBtn')
    if await hb.count():
      await hb.scroll_into_view_if_needed(); bb=await hb.bounding_box(); print('holdbox',bb)
      await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(1300); await pg.mouse.up(); await pg.wait_for_timeout(600)
      print('live?', await pg.evaluate("()=>({live:!!__T.UI.live, started:__T.CONTEST.startedAt})"))
    await pg.screenshot(path=S+'glnav_%s_end.png'%VP)
    for e in errs[:6]: print('ERR',e[:300])
    await b.close()
asyncio.run(main())
