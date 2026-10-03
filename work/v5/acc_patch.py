p='ed-arena.js'; s=open(p).read()
if 'const ACC = ' in s: raise SystemExit('already patched')
def R(a,b):
    global s; assert s.count(a)==1,a[:70]; s=s.replace(a,b)
R("""    return '<button class="srow2' + (me ? ' me' : '') + (r.out ? ' out' : '') + (FEATURE.now && FEATURE.now() === s ? ' feat' : '') + '" data-seat="' + s.id + '" data-rank="' + r.rank + '" aria-label=\"""",
"""    const isOpen = ACC.open === s.id;
    return '<div class="srw' + (isOpen ? ' on' : '') + (me ? ' me' : '') + (r.out ? ' out' : '') + '"><button class="srow2' + (me ? ' me' : '') + (r.out ? ' out' : '') + (FEATURE.now && FEATURE.now() === s ? ' feat' : '') + '" data-seat="' + s.id + '" data-rank="' + r.rank + '" aria-expanded="' + isOpen + '" aria-label=\"""")
R("""'</span>' + ic('arrowRight') + '</button>'; }
  function paintRows(""", open('acc_body.js').read() + """
  function paintRows(""")
R("""SEND A PASS</span></span></button>').join('');""","""SEND A PASS</span></span></button>').join('') + callerRow();""")
R("""    el.rows.addEventListener('click', e => { const r = e.target.closest('.srow2'); if (!r) return; if (r.classList.contains('open')) { DOORS.find(d => d.k === 'live').go(); return; } if (r.dataset.seat === ME.id) { lTab = 'open'; renderLedger(); open('shLedger'); } else { renderBoard(); open('shBoard'); } paintDoors(); });""", open('acc_click.js').read())
R("""    const mt = el.rows.querySelector('.srow2.me .av');""","""    { const ac = el.rows.querySelector('.srw.me .acam'); if (ac) { const vv = ac.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; ac.prepend(nv); nv.play().catch(() => {}); } } }
    const mt = el.rows.querySelector('.srow2.me .av');""")
R("""    const ringOk = [""", open('acc_eval.js').read() + """    const ringOk = [""")
open(p,'w').write(s); print('patched')
