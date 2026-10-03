def one(s,a,b,l):
    n=s.count(a)
    if n!=1: raise SystemExit('PATCH %s matched %d'%(l,n))
    return s.replace(a,b)
helper = """/* R125 · a partner venue's mark is its logo: the family's brand colour and letter, drawn inside EarnDuel's own graphics */
function edVenueLogo(name){ try { if (typeof CANVAS === 'undefined' || !CANVAS.VENUES) return null; const n = String(name || '').toUpperCase().replace(/[^A-Z]/g, ''); if (!n) return null; const v = Object.values(CANVAS.VENUES).find(x => { const k = x.name.toUpperCase().replace(/[^A-Z]/g, ''); return n.indexOf(k) === 0 || k.indexOf(n) === 0; }); return v ? { color: v.brand.color, letter: v.brand.letter, name: v.name } : null; } catch (e) { return null; } }
"""
p='ed-overlays.js'; s=open(p).read()
s=one(s,"const ovVm = name => { const n = String(name || '').toUpperCase(), k = /JUP/.test(n) ? 'j' : /PHOEN/.test(n) ? 'p' : 'c'; return '<span class=\"vm ' + k + '\">' + ovEsc(n.charAt(0) || '·') + '</span>'; };",
 helper+"const ovVm = name => { const n = String(name || '').toUpperCase(), L = edVenueLogo(n); if (L) return '<span class=\"vm\" data-brand style=\"background:' + L.color + '\">' + ovEsc(L.letter) + '</span>'; const k = /JUP/.test(n) ? 'j' : /PHOEN/.test(n) ? 'p' : 'c'; return '<span class=\"vm ' + k + '\">' + ovEsc(n.charAt(0) || '·') + '</span>'; };","ovvm")
open(p,'w').write(s)
p='ed-arena.js'; s=open(p).read()
s=one(s,"const vmark = v => { const n = (v.name || '').toUpperCase(), k = /JUP/.test(n)","const vmark = v => { const n = (v.name || '').toUpperCase(), L = typeof edVenueLogo === 'function' ? edVenueLogo(n) : null; if (L) return '<span class=\"vm\" data-brand style=\"background:' + L.color + '\" aria-hidden=\"true\">' + esc(L.letter) + '</span>'; const k = /JUP/.test(n)","vmark")
open(p,'w').write(s)
p='ed-comp.js'; s=open(p).read()
n=s.count("/JUP/.test(v) ? TK.signal : /PHOEN/.test(v) ? TK.amber : TK.violet")
s=s.replace("/JUP/.test(v) ? TK.signal : /PHOEN/.test(v) ? TK.amber : TK.violet","((typeof edVenueLogo === 'function' && edVenueLogo(v)) || {}).color || (/JUP/.test(v) ? TK.signal : /PHOEN/.test(v) ? TK.amber : TK.violet)")
open(p,'w').write(s); print('comp replaced', n)
