import os
D=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(D,'build_ap.py')).read()
LED='''
.leds{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:16px 0}
.led{display:flex;flex-direction:column;gap:4px;padding:14px;border-radius:12px;background:#07090b;border:1px solid var(--ed-ink-700)}
.led b{font:700 34px/1 var(--ed-font-mono);letter-spacing:.04em;color:var(--ed-brand-signal);text-shadow:0 0 14px rgba(79,214,200,.45)}
.led i{font:500 10px var(--ed-font-mono);letter-spacing:.1em;font-style:normal;color:var(--ed-paper)} .led span{font-size:12px;color:var(--ed-ink-500)}
.led.late b{color:var(--ed-brand-signal)} .led.last b{color:var(--ed-paper);text-shadow:0 0 14px rgba(255,255,255,.35)}
.led.amber b{color:var(--ed-event-amber);text-shadow:0 0 16px rgba(240,174,60,.55);animation:tpp 1s var(--ed-ease-punch) infinite}
.led.red b{color:var(--ed-market-short);text-shadow:0 0 16px rgba(240,68,90,.55);animation:tpp 1s var(--ed-ease-punch) infinite}
.led.zero b{color:var(--ed-market-short)} .led.held b{color:var(--ed-ink-300);text-shadow:none;background:repeating-linear-gradient(135deg,transparent 0 6px,rgba(255,255,255,.05) 6px 12px)}
@keyframes tpp{0%{transform:scale(1)}12%{transform:scale(1.04)}30%{transform:scale(1)}}
.led b{transform-origin:left center;display:inline-block}
@media (prefers-reduced-motion:reduce){.led b{animation:none!important}}
'''
src=src.replace("a{color:var(--ed-brand-signal)}","a{color:var(--ed-brand-signal)}"+LED.replace('\\','\\\\'))
src=src.replace('<title>Auto-Producer Pipeline</title>','<title>Time Pipeline</title>').replace("rd('ap_body.html')","rd('tp_body.html')").replace(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/outputs/auto-producer-pipeline.html'),('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/outputs/time-pipeline.html'))
exec(compile(src,'build_tp','exec'))
