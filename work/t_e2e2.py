"""End-to-end, through the real buttons, as a host would: open → no camera ask → Go live sheet → hold → doors → ring → round one → trade → end."""
import json, sys
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
SPY="(()=>{ window.__gum=[]; const md=navigator.mediaDevices; if(md){ const g=md.getUserMedia.bind(md); md.getUserMedia=c=>{window.__gum.push({at:Math.round(performance.now()),v:!!(c&&c.video),a:!!(c&&c.audio),stack:(new Error().stack||'').split('\\n').slice(2,5).join(' | ').slice(0,300)}); return g(c)} } })()"
FMT=sys.argv[1] if len(sys.argv)>1 else 'floor'
def vis(pg, sel): return pg.evaluate("s=>{const e=document.querySelector(s); if(!e) return false; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>2&&r.height>2&&cs.display!=='none'&&cs.visibility!=='hidden'&&!e.closest('[hidden]')}", sel)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']); ctx.add_init_script(SPY)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    # a returning host: a saved setup with the camera on, as on the user's machine
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(2500)
    pg.evaluate("()=>{ const o=JSON.parse(localStorage.getItem('ed.setup.v1')||'{}'); o.cam=true; localStorage.setItem('ed.setup.v1', JSON.stringify(o)); const k='earnduel'; localStorage.setItem('ed.onboard.v1', JSON.stringify({id:{ok:true,name:'Nzube'},photo:'data:image/png;base64,iVBORw0KGgo=',cam:{ok:true},mic:{ok:true},rules:{ok:true},acct:{ok:true,kind:k}})); }")
    pg.reload(); pg.wait_for_timeout(5000)
    print('1 open: camera asked at load?', len(pg.evaluate("()=>window.__gum")), pg.evaluate("()=>window.__gum.map(g=>g.stack).slice(0,2)"))
    print('  bell placeholder before Go live:', pg.evaluate("()=>{const d=document.getElementById('v7Doors'); return d&&!d.hidden? d.innerText.replace(/\\s+/g,' '):'none'}"))
    pg.evaluate("f=>window.__V7.setPlay(f)", FMT); pg.wait_for_timeout(800)
    # 2 · New contest: its own key in the bottom bar
    pg.evaluate("()=>localStorage.removeItem('ed.newc.v1')"); pg.wait_for_timeout(600)
    print('2 New contest key:', pg.evaluate("()=>{const b=document.querySelector('#pdDock [data-lay=newc]'); return b? b.innerText.trim()+(b.hidden?' (hidden)':''):'none'}"))
    pg.evaluate("()=>RAIL7.open('show')"); pg.wait_for_timeout(500); pg.click('#v3stream'); pg.wait_for_timeout(900)
    print('  Go live before a contest exists → opens:', pg.evaluate("()=>document.getElementById('shLive').classList.contains('on') ? (document.querySelector('#liveBody .gl-title')||{}).textContent : 'nothing'"), '| live:', pg.evaluate("()=>window.__V7.ui().live"))
    pg.evaluate("()=>document.getElementById('shLive').classList.remove('on')"); pg.wait_for_timeout(300)
    pg.click('#pdDock [data-lay=newc]'); pg.wait_for_timeout(800)
    print('  sheet title:', pg.evaluate("()=>(document.querySelector('#liveBody .gl-title')||{}).textContent"))
    pg.evaluate("()=>{ const g=window.__V3.GL(); g.go(1); }"); pg.wait_for_timeout(300); pg.evaluate("()=>{ const g=window.__V3.GL(); g.go(4); }"); pg.wait_for_timeout(500)
    for i in range(3):
        fx=pg.query_selector('#liveBody [data-fix]')
        if not fx: break
        fx.click(); pg.wait_for_timeout(500)
    print('  step 4 button:', pg.evaluate("()=>{const b=document.getElementById('newcBtn'); return b? b.innerText.replace(/\\s+/g,' '):'none'}"))
    pg.click('#newcBtn'); pg.wait_for_timeout(800)
    print('3 created:', pg.evaluate("()=>NEWC.created()"), '| sheet open:', pg.evaluate("()=>document.getElementById('shLive').classList.contains('on')"), '| key now:', pg.evaluate("()=>document.querySelector('#pdDock [data-lay=newc] span').textContent"), '| live:', pg.evaluate("()=>window.__V7.ui().live"))
    # Go live: the switch only goes live
    pg.evaluate("()=>RAIL7.open('show')"); pg.wait_for_timeout(500); pg.click('#v3stream'); pg.wait_for_timeout(1800)
    st=pg.evaluate("()=>({live:window.__V7.ui().live, started:window.__V7.contest().startedAt})"); print('  Go live tap →', st, '| key while live hidden:', pg.evaluate("()=>document.querySelector('#pdDock [data-lay=newc]').hidden"))
    if not st['live']:
        print('  blocked:', pg.evaluate("()=>window.__V3.GL().gate().why"))
    pg.evaluate("()=>{ const s=document.getElementById('shLive'); s&&s.classList.remove('on') }"); pg.wait_for_timeout(500)
    print('  camera asked after Go live:', len(pg.evaluate('()=>window.__gum')))
    print('4 doors bar visible:', vis(pg,'#v7Doors'), '| ring button visible:', vis(pg,'#v7Doors [data-v7d="ring"]') or vis(pg,'#v7Doors [data-v7d="force"]'))
    print('  doors text:', pg.evaluate("()=>{const d=document.getElementById('v7Doors'); return d? d.innerText.replace(/\\s+/g,' ').slice(0,200):'none'}"))
    pg.screenshot(path='e2e_doors_%s.png'%FMT)
    sel='#v7Doors [data-v7d="ring"]:not([aria-disabled="true"])' if vis(pg,'#v7Doors [data-v7d="ring"]:not([aria-disabled="true"])') else '#v7Doors [data-v7d="force"]'
    pg.click(sel); pg.wait_for_timeout(2000)
    print('5 rang:', pg.evaluate("()=>({cd:DOORS7.counting(), started:window.__V7.contest().startedAt!==null})"), pg.evaluate("()=>document.getElementById('v7Doors').innerText.replace(/\\s+/g,' ').slice(0,80)"))
    pg.wait_for_timeout(15000)
    print('6 round one:', pg.evaluate("()=>{const s=window.__t.state(); return s.phase+' round '+s.round}"))
    if FMT=='floor':
        pg.evaluate("()=>RAIL7.open('seats')"); pg.wait_for_timeout(500); pg.click('#v7Dock [data-hp="ticket"]'); pg.wait_for_timeout(600); pg.evaluate("()=>{ const b=[...document.querySelectorAll('#tradeBody button')].find(x=>/long/i.test(x.textContent)); b&&b.click(); }"); pg.wait_for_timeout(600)
        hb=pg.query_selector('#pHold').bounding_box(); pg.mouse.move(hb['x']+hb['width']/2, hb['y']+hb['height']/2); pg.mouse.down(); pg.wait_for_timeout(1400); pg.mouse.up(); pg.wait_for_timeout(1200)
        pg.evaluate("()=>RAIL7.open('seats')"); pg.wait_for_timeout(600); print('7 traded from console:', pg.evaluate("()=>document.querySelector('#v7Dock .hp-kv').innerText.replace(/\\s+/g,' ')"))
    pg.screenshot(path='e2e_live_%s.png'%FMT)
    # end: slide back / AIR.off → ends the contest
    pg.evaluate("()=>window.__V3.AIR.off()"); pg.wait_for_timeout(2000)
    pg.wait_for_timeout(800); print('8 ended:', pg.evaluate("()=>({live:window.__V7.ui().live, key:document.querySelector('#pdDock [data-lay=newc] span').textContent, hidden:document.querySelector('#pdDock [data-lay=newc]').hidden})"), '| ledger rooms here:', pg.evaluate("()=>EDLEDGER.totals().roomsHere"))
    print('errors:', errs[:4]); b.close()
