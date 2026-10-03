from playwright.sync_api import sync_playwright
import json
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
O=S+'sg/'
def run(vw,vh,tag,full):
  with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':vw,'height':vh}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>{['ed.newc.v1','ed.setup.v1','ed.invites.v1'].forEach(k=>localStorage.removeItem(k))}")
    pg.reload(); pg.wait_for_timeout(4000)
    shot=lambda n: pg.screenshot(path=O+'nc_'+tag+'_'+n+'.png')
    shot('00_console')
    key=pg.evaluate("()=>{const b=[...document.querySelectorAll('[data-lay=newc],[data-v7nav=newc]')].find(x=>x.offsetParent); return b? (b.id||b.dataset.lay||b.dataset.v7nav):null}")
    print(tag,'key',key)
    pg.evaluate("()=>{const b=[...document.querySelectorAll('[data-lay=newc],[data-v7nav=newc]')].find(x=>x.offsetParent); if(b) b.click(); else NEWC.open(1)}"); pg.wait_for_timeout(1200)
    shot('01_show')
    if full:
      body=pg.query_selector('#liveBody')
      pg.evaluate("()=>{const b=document.querySelector('#liveBody .gl-body'); if(b) b.scrollTop=b.scrollHeight}"); pg.wait_for_timeout(400)
    info=pg.evaluate("()=>({title:(document.querySelector('#liveBody .gl-title')||{}).textContent, steps:[...document.querySelectorAll('.gl-step .l')].map(x=>x.textContent), secs:[...document.querySelectorAll('#liveBody .gl-sh b, #liveBody .gl-card b')].map(x=>x.textContent).slice(0,30)})")
    print(json.dumps(info))
    # full-page of sheet body: scroll each column
    pg.evaluate("()=>{document.querySelectorAll('#liveBody .gl-col, #liveBody .gl-body').forEach(c=>c.scrollTop=c.scrollHeight)}"); pg.wait_for_timeout(300); shot('01b_show_scrolled')
    pg.evaluate("()=>{document.querySelectorAll('#liveBody .gl-col, #liveBody .gl-body').forEach(c=>c.scrollTop=0)}")
    # tap a seated tile to select (pass follows)
    pg.evaluate("()=>{const t=document.querySelectorAll('#liveBody .gl-seat[data-seat]')[1]; t&&t.click()}"); pg.wait_for_timeout(500); shot('02_seat_selected')
    # send a pass
    pg.evaluate("()=>{const t=document.querySelector('#liveBody [data-pass]'); t&&t.click()}"); pg.wait_for_timeout(600); shot('03_pass_sent')
    # seating seg: open lobby
    pg.evaluate("()=>{const b=document.querySelector('#liveBody .gl-seg[data-seg=seating] button[data-v=lobby]'); b&&b.click()}"); pg.wait_for_timeout(500); shot('04_open_lobby')
    pg.evaluate("()=>{const b=document.querySelector('#liveBody .gl-seg[data-seg=seating] button[data-v=invite]'); b&&b.click()}"); pg.wait_for_timeout(300)
    # scheduled
    pg.evaluate("()=>{const b=document.querySelector('#liveBody .gl-seg[data-seg=start] button[data-v=scheduled]'); b&&b.click()}"); pg.wait_for_timeout(400)
    pg.evaluate("()=>{const w=document.querySelector('#liveBody .gl-when'); w&&w.scrollIntoView()}"); pg.wait_for_timeout(300); shot('05_scheduled')
    pg.evaluate("()=>{const b=document.querySelector('#liveBody .gl-seg[data-seg=spons] button[data-v=free]'); b&&b.click()}"); pg.wait_for_timeout(400); shot('06_spons_free')
    for k,n in [(2,'07_partners'),(3,'08_sponsorship')]:
      pg.evaluate("k=>window.__V3.GL().go(k)",k); pg.wait_for_timeout(600); shot(n)
    pg.evaluate("()=>window.__V3.GL().go(4)"); pg.wait_for_timeout(700); shot('09_preflight_create')
    print('create btn',pg.evaluate("()=>{const b=document.getElementById('newcBtn'); return b?b.innerText.replace(/\\s+/g,' '):null}"))
    pg.evaluate("()=>{const b=document.getElementById('newcBtn'); b&&b.click()}"); pg.wait_for_timeout(1200); shot('10_created_console')
    st=pg.evaluate("""()=>({contest:(({id,name,size,play,createdAt,preshowMin,roundMin,breakMin})=>({id,name,size,play,createdAt,preshowMin,roundMin,breakMin}))(window.__V7.contest()), newc:localStorage.getItem('ed.newc.v1'), gl:(({start,spons,seating,style,color,date,doors,bell,asked,passes})=>({start,spons,seating,style,color,date,doors,bell,asked,passes}))(window.__V3.GL().state), invited:[...window.__V7.livest().invited], room:window.__V7.room(), roomSeats:Object.keys(window.__V7.room && 0||[]), inv:JSON.parse(localStorage.getItem('ed.invites.v1')||'{}'), csHas: !!ContestStore.get(window.__V7.contest().id), setupKey: !!localStorage.getItem('ed.setup.v1') })""")
    if full: open(S+'nc_state.json','w').write(json.dumps(st,indent=1))
    pg.wait_for_timeout(1500)
    print('setup saved', pg.evaluate("()=>!!localStorage.getItem('ed.setup.v1')"))
    # reopen as Edit contest
    pg.evaluate("()=>{const b=[...document.querySelectorAll('[data-lay=newc],[data-v7nav=newc]')].find(x=>x.offsetParent); if(b) b.click(); else NEWC.open(1)}"); pg.wait_for_timeout(1000); shot('11_edit_contest')
    pg.evaluate("()=>window.__V3.GL().go(4)"); pg.wait_for_timeout(600); shot('12_preflight_after_create')
    print('errs',errs[:5])
    b.close()
run(1600,1000,'d',True)
run(400,860,'p',False)
