from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
for vw,vh,tag in [(1600,1000,'d'),(400,860,'p')]:
  with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    pg=b.new_page(viewport={'width':vw,'height':vh}); pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>{NEWC.open(1)}"); pg.wait_for_timeout(800); pg.evaluate("()=>window.__V3.GL().go(4)"); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const b=document.getElementById('newcBtn'); b&&b.click()}"); pg.wait_for_timeout(1500)
    for lab,n in [('Watch','13_watch_link'),('Seats','14_seats_panel')]:
      ok=pg.evaluate("l=>{const b=[...document.querySelectorAll('button,a,[role=button]')].filter(x=>x.offsetParent&&x.innerText.trim().split('\\n')[0]===l)[0]; if(b){b.click();return true} return false}",lab)
      pg.wait_for_timeout(900); print(tag,lab,ok); pg.screenshot(path=S+'sg/nc_'+tag+'_'+n+'.png')
      pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    b.close()
