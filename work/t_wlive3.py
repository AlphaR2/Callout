from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
SPY="(()=>{ window.__gum=0; const md=navigator.mediaDevices; if(md){ const g=md.getUserMedia.bind(md); md.getUserMedia=c=>{window.__gum++; return g(c)} } })()"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ctx=b.new_context(viewport={'width':1440,'height':900},permissions=['camera','microphone']); ctx.add_init_script(SPY)
    host=ctx.new_page(); errs=[]; host.on('pageerror',lambda e: errs.append('H '+str(e)))
    host.goto('file://'+S+'v7.html#producer'); host.wait_for_timeout(3000)
    host.evaluate("()=>{window.__V7.setPlay('floor'); window.__V7.camOn(); window.__V7.setLive(true)}"); host.wait_for_timeout(2000)
    link=host.evaluate("()=>WATCH7.link()")
    for name,url in [('standalone', 'file://'+S+'earnduel-watch.html#'+link.split('#',1)[1])]:
        w=ctx.new_page(); w.on('pageerror',lambda e: errs.append('W '+str(e))); w.goto(url); w.wait_for_timeout(4000)
        print(name, 'before bell:', w.evaluate("()=>document.querySelector('[data-k=state]').textContent+' | '+document.querySelector('[data-k=slate]').innerText.replace(/\\s+/g,' ')"))
        if True: host.evaluate("()=>DOORS7.ring(true)")
        w.wait_for_timeout(4000)
        print(name, 'countdown:', w.evaluate("()=>document.querySelector('[data-k=state]').textContent+' | '+document.querySelector('[data-k=slate]').innerText.replace(/\\s+/g,' ')"))
        w.wait_for_timeout(16000)
        print(name, 'live:', w.evaluate("()=>{const v=document.getElementById('w7Vid'); return document.querySelector('[data-k=state]').textContent+' | video '+(!v.hidden)+' '+v.videoWidth+'x'+v.videoHeight+' rs'+v.readyState+' | gum '+window.__gum}"))
        print(name, 'board:', w.evaluate("()=>{const b=document.querySelector('[data-k=board]'); return b? b.innerText.replace(/\\s+/g,' ').slice(0,160):'none'}"))
        print(name, 'player:', w.evaluate("""()=>{const sl=document.querySelector('.w7p-slate'); const v=document.getElementById('w7Vid'); const bs=[...document.querySelectorAll('[data-w7v]')].map(b=>b.dataset.w7v+':'+(b.offsetParent?'shown':'hidden')); const st=v.srcObject; return {slateVisible: !!(sl && sl.offsetParent), buttons: bs, audioTracks: st? st.getAudioTracks().length:0, videoTracks: st? st.getVideoTracks().length:0, muted: v.muted}}"""))
        w.click('[data-w7v=sound]'); w.wait_for_timeout(400)
        print(name, 'after Sound:', w.evaluate("()=>{const v=document.getElementById('w7Vid'); return {muted:v.muted, label:document.querySelector('[data-w7v=sound]').innerText}}"))
        w.click('[data-w7v=full]'); w.wait_for_timeout(600)
        print(name, 'fullscreen:', w.evaluate("()=>!!document.fullscreenElement && (document.fullscreenElement.id||document.fullscreenElement.className)"))
        w.evaluate("()=>document.fullscreenElement&&document.exitFullscreen()"); w.wait_for_timeout(400)
        w.screenshot(path='wlive_%s.png'%name)
    print(errs[:4]); b.close()
