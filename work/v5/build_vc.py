import os
D=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(D,'build_ap.py')).read()
body=''.join(open(os.path.join(D,f)).read() for f in ['vc_body1.html','vc_body2.html','vc_body3.html'])
open(os.path.join(D,'vc_body.html'),'w').write(body)
EXTRA='''
.ros{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
.ros > div:nth-child(n){border-top-color:var(--ed-brand-signal)} .ros > div:nth-child(3){border-top-color:var(--ed-event-amber)} .ros > div:nth-child(n+5):nth-child(-n+8){border-top-color:var(--ed-brand-volt)}
.ros em{color:var(--ed-brand-volt)}
h3{font:600 18px/1.3 var(--ed-font-body);margin:26px 0 8px;color:var(--ed-paper)}
pre{white-space:pre;max-width:100%}
.grid2 .box ul{padding-left:18px;margin:8px 0 0}
'''
src=src.replace("a{color:var(--ed-brand-signal)}","a{color:var(--ed-brand-signal)}"+EXTRA)
src=src.replace('<title>Auto-Producer Pipeline</title>','<title>Venue Canvas</title>').replace("rd('ap_body.html')","rd('vc_body.html')").replace(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/outputs/auto-producer-pipeline.html'),('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/outputs/venue-canvas-guide.html'))
exec(compile(src,'build_vc','exec'))
