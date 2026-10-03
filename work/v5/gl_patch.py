def one(s,a,b,l):
    n=s.count(a)
    if n!=1: raise SystemExit('PATCH %s matched %d'%(l,n))
    return s.replace(a,b)
p='ed-producer.js'; s=open(p).read()
s=one(s,"""  function fit(){ const W = innerWidth, H = innerHeight, lay = W >= 1100 ? 'desktop' : H > W ? 'portrait' : 'landscape'; document.body.dataset.layout = lay;
    /* desktop""","""  /* the frame is measured only when something that sizes it changed: the paint loop used to clear and re-measure the
     monitor four times a second, which shifted the session row (and the Go live control in it) under the producer's finger */
  let fitKey = '';
  const fitSig = lay => { const lc = root.querySelector('.lcol'), row = $('pdRow'), ss = $('pdSess'); return [innerWidth, innerHeight, lay, lc ? lc.clientHeight : 0, lc ? lc.scrollHeight : 0, row ? row.clientWidth : 0, ss ? ss.offsetHeight : 0].join('|'); };
  function fit(force){ const W = innerWidth, H = innerHeight, lay = W >= 1100 ? 'desktop' : H > W ? 'portrait' : 'landscape'; if (document.body.dataset.layout !== lay) document.body.dataset.layout = lay;
    if (force !== true && fitSig(lay) === fitKey) return; fit.n = (fit.n || 0) + 1;
    /* desktop""","fit1")
s=one(s,"""    const hz = $('hotzone'); if (hz) { const s = hz.clientWidth / 1920; hz.style.setProperty('--ov-s', s.toFixed(5)); } }
  function pop(k)""","""    const hz = $('hotzone'); if (hz) { const s = (hz.clientWidth / 1920).toFixed(5); if (hz.style.getPropertyValue('--ov-s') !== s) hz.style.setProperty('--ov-s', s); }
    fitKey = fitSig(lay); }
  function pop(k)""","fit2")
s=one(s,"wire(); fit(); addEventListener('resize', fit);","wire(); fit(true); addEventListener('resize', () => fit(true));","fit3")
s=one(s,"el.airMini.innerHTML = ic(live ? (held ? 'play' : 'pause') : 'record');","{ const g = live ? (held ? 'play' : 'pause') : 'record'; if (el.airMini._g !== g) { el.airMini._g = g; el.airMini.innerHTML = ic(g); } } /* rebuilt only on change: a tap must land on the icon it started on */","mini")
open(p,'w').write(s)
p='ed-arena.js'; s=open(p).read()
import re
a="el.airMini.innerHTML = ic(as === 'live' ? 'pause' : as === 'held' ? 'play' : 'record');"
s=one(s,a,"{ const g = as === 'live' ? 'pause' : as === 'held' ? 'play' : 'record'; if (el.airMini._g !== g) { el.airMini._g = g; el.airMini.innerHTML = ic(g); } }","amini")
open(p,'w').write(s); print('ok')
