from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto('file:///Users/nzubechukwuezudo/Downloads/earnduel/work/rec/blank.html')
    print(pg.evaluate("""async()=>{ const o={}; for (const c of ['avc1.640028','avc1.4d0028','avc1.42e028','vp09.00.40.08','av01.0.08M.08']) { try { o[c]=(await VideoEncoder.isConfigSupported({codec:c,width:1920,height:1080,bitrate:8e6,framerate:30})).supported } catch(e){o[c]='err '+e.message} }
      for (const c of ['mp4a.40.2','opus']) { try { o[c]=(await AudioEncoder.isConfigSupported({codec:c,sampleRate:48000,numberOfChannels:2,bitrate:128000})).supported } catch(e){o[c]='err'} }
      o.mstp=typeof MediaStreamTrackProcessor; o.ua=navigator.userAgent; return o }"""))
    b.close()
