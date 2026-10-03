import json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
F='file://'+S+'v7.html'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1920,'height':1080}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append('host: '+str(e)))
    pg.goto(F+'#producer'); pg.wait_for_timeout(3000)
    print('set paper:', pg.evaluate("()=>{ return [window.__V7.setPlay('paper'), window.__V7.contest().play] }"))
    pg.wait_for_timeout(9000)  # Phoenix unreachable here -> falls back to synthetic after 7 s
    print('board:', pg.evaluate("()=>{ const s=document.getElementById('ppStage'); const r=s&&s.getBoundingClientRect(); const H=PAPERV7._S.H; const sn=H&&H.snapshot(false); return {board:!!s, rect:r&&[r.x,r.y,r.width,r.height].map(Math.round), src:sn&&sn.feed.source, fell:sn&&sn.feed.fellBack, why:sn&&sn.feed.fallbackWhy, sol:sn&&sn.markets.SOL.mid, state:sn&&sn.markets.SOL.state} }"))
    pg.screenshot(path='v7_board_rest.png')
    # a seat tab in the same browser: the host's player face
    sp=ctx.new_page(); sp.on('pageerror',lambda e: errs.append('seat: '+str(e))); sp.set_viewport_size({'width':390,'height':844}); sp.goto(F+'#play'); sp.wait_for_timeout(4000)
    print('seat terminal:', sp.evaluate("()=>!!document.getElementById('ppTerm')"))
    sp.fill('#ppTerm input','Maya'); sp.click('#ppTerm .ppv7-join .go'); sp.wait_for_timeout(1000)
    # bots, then the contest's own bell (V6 go-live) drives the Paper bout
    pg.evaluate("()=>{ PAPERV7._S.H.addBots(3); }")
    pg.evaluate("()=>{ const c=window.__V7.contest(); c.startedAt=Date.now(); }"); pg.wait_for_timeout(1500)
    print('bout:', pg.evaluate("()=>PAPERV7._S.H.E.bout.state"))
    sp.click('#ppTerm [data-usd=\"2500\"]'); sp.click('#ppTerm .pp-long'); sp.wait_for_timeout(2000)
    print('seat toast:', sp.inner_text('#ppTerm [data-k=\"toast\"]'))
    pg.wait_for_timeout(9000)
    print('standings:', pg.evaluate("()=>PAPERV7._S.H.E.standings().map(r=>[r.name,Math.round(r.equity),r.fills])"))
    print('guard refused so far:', pg.evaluate("()=>PAPERCORE.GUARD.refused"), 'ledger head', pg.evaluate("()=>PAPERV7._S.H.E.fillHead"))
    pg.screenshot(path='v7_board_live.png'); sp.screenshot(path='v7_seat_live.png')
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print('producer evals live', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    r=sp.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print('seat evals live', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    # the final bell
    pg.evaluate("()=>{ window.__V7.contest().endedAt=Date.now(); }"); pg.wait_for_timeout(1200)
    print('after final bell:', pg.evaluate("()=>[PAPERV7._S.H.E.bout.state, Object.values(PAPERV7._S.H.E.accounts).every(a=>Object.values(a.positions).every(p=>!p.qty))]"))
    print('sw', pg.evaluate('document.documentElement.scrollWidth'), sp.evaluate('document.documentElement.scrollWidth'))
    print('errors', errs[:6])
    b.close()
