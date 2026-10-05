import os
D=os.path.dirname(os.path.abspath(__file__)); rd=lambda f: open(os.path.join(D,f)).read()
FONTS='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;700&display=swap" rel="stylesheet">'
CSS='''
:root{color-scheme:dark}
body{margin:0;background:var(--ed-ink-950);color:var(--ed-paper);font:16px/1.6 var(--ed-font-body)}
.shell{max-width:1120px;margin:0 auto;padding-inline:24px;padding-block:32px 120px}
.mast{padding-bottom:28px;border-bottom:1px solid var(--ed-ink-700)}
.edtop{display:flex;align-items:center;gap:14px;margin:0 0 18px}.edtop .mark{width:48px;height:48px}.edtop span{font:500 11px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-ink-300)}
h1{font:700 clamp(34px,6vw,64px)/1.02 var(--ed-font-display);letter-spacing:-.03em;margin:0 0 16px;text-wrap:balance}
h2{font:600 clamp(24px,3.4vw,34px)/1.15 var(--ed-font-display);letter-spacing:-.02em;margin:0 0 12px;text-wrap:balance}
.lede{font-size:19px;color:var(--ed-ink-300);max-width:62ch}.lede b{color:var(--ed-paper)}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:22px}
.facts span{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:12px;background:var(--ed-ink-900);border:1px solid var(--ed-ink-700);font-size:13px;color:var(--ed-ink-300)}
.facts b{font:500 10px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-brand-volt)}
.toc{margin:28px 0 8px}.toc ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:4px 18px}
.toc a{color:var(--ed-ink-300);text-decoration:none;font-size:14px}.toc a:hover{color:var(--ed-brand-signal)}
section{padding-top:52px;scroll-margin-top:12px}
.partno{font:500 11px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-brand-volt);margin:0 0 8px}
.deck{color:var(--ed-ink-300);font-size:17px;max-width:66ch}
p,li{max-width:72ch;color:var(--ed-ink-300)} p b,li b{color:var(--ed-paper)}
code{font:500 .85em var(--ed-font-mono);color:var(--ed-brand-signal);background:var(--ed-ink-900);padding:1px 5px;border-radius:5px}
.tw{overflow-x:auto;border:1px solid var(--ed-ink-700);border-radius:14px;background:var(--ed-ink-900);margin:14px 0 20px}
table{border-collapse:collapse;width:100%;min-width:760px;font-size:14px}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--ed-ink-700)} tr:last-child td{border-bottom:0}
th{font:500 10.5px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-ink-500);background:var(--ed-ink-950)}
td{color:var(--ed-ink-300)} td b{color:var(--ed-paper)}
tr.grp td{font:500 11px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-brand-volt);background:var(--ed-ink-950)}
.cues td:first-child{font:500 12px var(--ed-font-mono);color:var(--ed-brand-volt)}
pre{font:13px/1.6 var(--ed-font-mono);background:var(--ed-ink-900);border:1px solid var(--ed-ink-700);border-radius:12px;padding:16px;overflow-x:auto;color:var(--ed-ink-300)} pre b{color:var(--ed-paper)} pre i{color:var(--ed-ink-500);font-style:normal}
.flowsvg{overflow-x:auto;border:1px solid var(--ed-ink-700);border-radius:14px;background:var(--ed-ink-900);padding:12px;margin:14px 0}
.flowsvg svg{min-width:900px;width:100%;height:auto;display:block}
.flowsvg .col rect{fill:var(--ed-ink-950);stroke:var(--ed-ink-700)} .flowsvg text{font:13px var(--ed-font-body);fill:var(--ed-ink-300)} .flowsvg text.h{font:500 11px var(--ed-font-mono);letter-spacing:.08em;fill:var(--ed-brand-volt)} .flowsvg text.m{fill:var(--ed-ink-500)}
.flowsvg .a rect{stroke:rgba(79,214,200,.5)} .flowsvg .b rect{stroke:rgba(215,240,74,.5)} .flowsvg .c rect{stroke:rgba(240,174,60,.5)} .flowsvg .d rect{stroke:rgba(142,124,248,.5)} .flowsvg .e rect{stroke:rgba(240,68,90,.5)} .flowsvg .f rect{stroke:rgba(61,220,132,.4)}
.flowsvg .ln{fill:none;stroke:var(--ed-ink-300);stroke-width:1.5} .flowsvg .ahp{fill:var(--ed-ink-300)}
.steps li{margin:6px 0}
.ros{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}
.ros > div{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:12px;background:var(--ed-ink-900);border:1px solid var(--ed-ink-700);border-top:3px solid var(--ed-brand-signal)}
.ros > div:nth-child(4){border-top-color:var(--ed-market-short)} .ros > div:nth-child(5){border-top-color:var(--ed-event-amber)} .ros > div:nth-child(6){border-top-color:var(--ed-brand-volt)} .ros > div:first-child{border-top-color:var(--ed-event-violet)}
.ros b{font:500 11px var(--ed-font-mono);letter-spacing:.08em;color:var(--ed-paper)} .ros i{font:500 10px var(--ed-font-mono);color:var(--ed-ink-500);font-style:normal}
.ros span{font-size:13px;color:var(--ed-ink-300);padding:8px;border-radius:8px;background:var(--ed-ink-950)} .ros em{display:block;margin-top:4px;font:500 9px var(--ed-font-mono);letter-spacing:.08em;color:var(--ed-market-long);font-style:normal}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px} .box{background:var(--ed-ink-900);border:1px solid var(--ed-ink-700);border-radius:12px;padding:14px 16px} .box .k{font:500 10px var(--ed-font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ed-brand-volt)}
.rule > div{display:grid;grid-template-columns:56px 1fr;gap:12px;padding:12px 0;border-bottom:1px solid var(--ed-ink-700)}
.rule .n{font:500 13px var(--ed-font-mono);color:var(--ed-brand-volt)} .rule b{display:block;color:var(--ed-paper)} .rule span{color:var(--ed-ink-300);font-size:15px}
a{color:var(--ed-brand-signal)}
@media (max-width:560px){ .shell{padding-inline:16px} }
'''
MARK=rd('mark-symbol.svg').strip()
SPRITE='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>'+MARK+'</defs></svg>'
html='<title>Auto-Producer Pipeline</title>\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'+FONTS+'\n<style>\n'+rd('ed-kit.css')+CSS+'</style>\n'+SPRITE+'\n<div class="shell">'+rd('ap_body.html')+'</div>\n'
open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/outputs/auto-producer-pipeline.html'),'w').write(html); print(len(html))
