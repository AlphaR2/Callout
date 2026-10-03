"""Record a real take from the Producer and measure it. Usage: python3 take.py FILE SECONDS [hidden]"""
import sys, base64, subprocess, json
from playwright.sync_api import sync_playwright
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
INIT=open(S+'flick/harness.py').read().split('INIT=r"""')[1].split('"""')[0]
F=sys.argv[1]; SECS=int(sys.argv[2]); HID='hidden' in sys.argv
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); ctx=b.new_context(viewport={'width':1920,'height':1080}); ctx.add_init_script(INIT); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('file://'+S+F+'#producer'); pg.wait_for_timeout(3000); pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(1500); pg.evaluate("()=>{try{DOORS7.ring(true)}catch(e){}}")
    if HID:
        pg2=ctx.new_page(); pg2.goto('about:blank'); pg2.bring_to_front()
    pg.wait_for_timeout(SECS*1000)
    if HID: pg.bring_to_front()
    info=pg.evaluate("""async()=>{ const R = typeof REC2!=='undefined' && REC2.on() ? null : null; await new Promise(r=>{ const iv=setInterval(()=>{},100); window.__V7.recStop(); const REC=window.__V7.rec(); const t=setInterval(()=>{ if(REC.blob){clearInterval(t); clearInterval(iv); r()} },100); setTimeout(()=>{clearInterval(t); r()},90000); });
      const REC=window.__V7.rec(); if(!REC.blob) return {err:'no blob', src:REC.source};
      const buf=await REC.blob.arrayBuffer(); let s=''; const u=new Uint8Array(buf); for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      return {b64:btoa(s), type:REC.blob.type, src:REC.source, ext:REC.ext, stats: REC.stats||null} }""")
    print({k:v for k,v in info.items() if k!='b64'}, errs[:2])
    if 'b64' in info:
        out=S+'rec/take_%s%s.%s'%(F.split('.')[0],'_hid' if HID else '',info['ext']); open(out,'wb').write(base64.b64decode(info['b64']))
        fr=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=pts_time,pkt_dts_time,best_effort_timestamp_time','-of','csv=p=0',out],capture_output=True,text=True).stdout.split()
        ts=[float(x.split(',')[0]) for x in fr if x.split(',')[0] not in ('','N/A')]
        meta=subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,r_frame_rate,bit_rate:format=duration,bit_rate','-of','json',out],capture_output=True,text=True).stdout
        gaps=[round(b2-a,3) for a,b2 in zip(ts,ts[1:])]
        dur=ts[-1]-ts[0] if len(ts)>1 else 0
        big=[g for g in gaps if g>0.05]
        dup=subprocess.run(['ffmpeg','-v','info','-i',out,'-vf','mpdecimate=hi=64*4:lo=64*2:frac=0.1','-f','null','-'],capture_output=True,text=True).stderr
        import re
        kept=re.findall(r'frame=\s*(\d+)',dup)
        print(json.dumps({'file':out,'frames':len(ts),'span_s':round(dur,2),'fps':round(len(ts)/dur,2) if dur else 0,'gaps>50ms':len(big),'maxgap':max(gaps) if gaps else None,'gap_hist':{k:sum(1 for g in gaps if lo<=g<hi) for k,(lo,hi) in {'<30ms':(0,.03),'30-40':(.03,.04),'40-70':(.04,.07),'70-150':(.07,.15),'>150':(.15,99)}.items()},'unique_after_decimate':kept[-1] if kept else None}))
        print(meta)
    b.close()
