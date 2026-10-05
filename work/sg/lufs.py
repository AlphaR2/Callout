# R256 · CI: record a short programme take, measure it, fail if out of range
import sys
from playwright.sync_api import sync_playwright
S=('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
with sync_playwright() as p:
    # R256 (4 Oct): the microphone is a voice (voice.wav: synthetic commentary, looped), so −14 LUFS is measured on what a show sounds like
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--use-file-for-fake-audio-capture='+S+'sg/voice.wav'])
    pg=b.new_context(viewport={'width':1600,'height':1000},permissions=['camera','microphone']).new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('file://'+S+'v7.html#producer'); pg.wait_for_timeout(4000)
    pg.evaluate("()=>window.__V7.setPlay('floor')"); pg.evaluate("()=>window.__V7.setPace('rehearsal')"); pg.evaluate("()=>window.__V7.setCfg({ name:'Loudness CI', roundMin: 30, breakMin: 5, preshowMin: 0 })"); pg.evaluate("()=>NEWC.create()")
    for sid in ['s1','s2','s3']: pg.evaluate("id=>window.__V7.seat(id)", sid)
    pg.evaluate("()=>window.__V7.camOn && window.__V7.camOn()"); pg.wait_for_timeout(1500)
    pg.evaluate("()=>window.__V7.setLive(true)"); pg.wait_for_timeout(2500); pg.evaluate("()=>DOORS7.ring(true)")
    # 60 s of programme: the leveller starts at 0 dB and settles in about 5 s, so a 30 s take measured mostly its start
    for i in range(20):
        pg.wait_for_timeout(3000)
        if i % 3 == 2: pg.evaluate("()=>SOUND7.play('S4',{force:true})")
        print(' live meter', pg.evaluate("()=>{ const l=SOUND7.loud(); return l? [l.S.toFixed(1), l.I.toFixed(1), l.gainDb.toFixed(1), l.peak.toFixed(1), l.gated.toFixed(1)] : null }"), 'rec', pg.evaluate("()=>__V7.rec().on"))
    pg.evaluate("()=>window.__V7.endShow()"); 
    for i in range(20):
        pg.wait_for_timeout(1000); l=pg.evaluate("()=>SESSION7._S.take && SESSION7._S.take.loud")
        if l: break
    print('take loudness', l)
    r=pg.evaluate('()=>window.__evals()'); bad=[x['name']+' :: '+str(x.get('detail',''))[:140] for x in r if not x['ok']]; print('evals', len(r)-len(bad),'/',len(r)); [print('  FAIL',x) for x in bad]
    print([x['name'][:60]+' :: '+x['detail'][:100] for x in r if 'R256' in x['name']])
    print('errors', errs[:4]); b.close()
    ok = l and not l.get('err') and abs(l['I']+14)<=1 and l['peak']<=-0.95
    print('R256 CI:', 'PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
