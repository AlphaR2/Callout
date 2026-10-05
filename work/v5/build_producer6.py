"""Assemble PERCH Producer V6: the Producer and the Arena as one app with three faces (R155).
V6 is V5's build, transformed: every V5 patch still applies, so a fix to V5 lands in V6 on the next build.
Added: the face resolver (before the page boots), the Arena frame's body.ed styles, ed-seat.js/.css, and a
boot tail that builds the Producer frame (PED) for the host's producer face, or the player frame (ED) for the
host's player face and for seats."""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(D, 'build_producer5.py')).read()
def sub(a, b, label):
    global src
    n = src.count(a)
    if n != 1: raise SystemExit('V6 BUILD %s matched %d times' % (label, n))
    src = src.replace(a, b)

# ---- the player face's styles: the Arena sheet's body.ed rules (everything else is already in the shared sheet) ----
def ed_only(css):
    out = []
    def walk(c, wrap=None):
        i = 0
        while i < len(c):
            j = c.find('{', i)
            if j < 0: break
            k, depth = j, 0
            while True:
                if c[k] == '{': depth += 1
                elif c[k] == '}':
                    depth -= 1
                    if depth == 0: break
                k += 1
            head, body = c[i:j].strip(), c[j + 1:k]
            head = re.sub(r'^(/\*.*?\*/\s*)+', '', head, flags=re.S).strip()
            if head.startswith('@media') or head.startswith('@container') or head.startswith('@supports'): walk(body, head)
            elif head.startswith('@'): pass
            elif 'body.ed' in head:
                rule = head + '{' + body + '}'
                out.append(wrap + '{' + rule + '}' if wrap else rule)
            i = k + 1
    walk(css)
    return '\n'.join(out)
open(os.path.join(D, '_ed_face.css'), 'w').write(ed_only(open(os.path.join(D, 'ed-arena.css')).read()))

sub("s = newshow_patch.apply(s, one)\n", "s = newshow_patch.apply(s, one)\nimport arena_face\ns = arena_face.apply(s, one)\n", 'arena face')
for _k in ['BX2', 'KIT', 'CLIPS']:
    sub("if (typeof %s !== 'undefined') %s.evals()" % (_k, _k), "if ($('pd') && typeof %s !== 'undefined') %s.evals()" % (_k, _k), 'evals ' + _k)
sub("R.push({ name: 'V5 · the frame evals ran', ok: false, detail: String(e) }); } return R; }; }", "R.push({ name: 'V5 · the frame evals ran', ok: false, detail: String(e) }); } try { SEAT.relabel(R); } catch (e) {} return R; }; }", 'relabel')
sub("\"lc = document.querySelector('#pd #pdMon').getBoundingClientRect(), sc = lc;\"", "\"lc = (document.querySelector('#pd #pdMon') || document.getElementById('ed') || document.body).getBoundingClientRect(), sc = lc;\"", 'eval side any face')
sub("'<title>PERCH Producer V5</title>", "'<title>EarnDuel · V6</title>", 'title')
sub("rd('ed-canvas.css') + '\\n' + rd('ed-wave.css') + '\\n'", "rd('ed-canvas.css') + '\\n' + rd('ed-wave.css') + '\\n' + rd('_ed_face.css') + '\\n' + rd('ed-seat.css') + '\\n' + rd('ed-selfcam.css') + '\\n'", 'css')
sub("rd('ed-canvas.js') + '\\n')", "rd('ed-canvas.js') + '\\n' + rd('ed-seat.js') + '\\n' + rd('ed-selfcam.js') + '\\n')", 'modules')
# the boot tail: one face per page
sub("try { if (!document.body.classList.contains('overlay')) PED.build(); } catch (e) { console.error('earnduel producer frame', e); }",
    "try { if (!document.body.classList.contains('overlay')) { if (V6FACE === 'producer') PED.build(); else ED.build(); } } catch (e) { console.error('earnduel frame', e); }", 'tail build')
sub("try { AUTO.start(); } catch (e) { console.error('auto-producer', e); }", "try { if (V6FACE !== 'seat') AUTO.start(); } catch (e) { console.error('auto-producer', e); }", 'tail auto')
sub("try { CANVAS.start(); } catch (e) { console.error('venue canvas', e); }\\n\" \\", "try { CANVAS.start(); } catch (e) { console.error('venue canvas', e); }\\ntry { SEAT.init(); } catch (e) { console.error('faces', e); }\\ntry { SELFCAM.init(); } catch (e) { console.error('selfcam', e); }\\n\" \\", 'tail seat')
sub("designEvals('#pd').forEach(x => R.push(x));", "if ($('pd')) designEvals('#pd').forEach(x => R.push(x)); if ($('ed')) { ED.evals().forEach(x => R.push(x)); designEvals('#ed').forEach(x => R.push(x)); } SEAT.evals().forEach(x => R.push(x)); SELFCAM.evals().forEach(x => R.push(x));", 'evals')
# the face is decided before anything boots: #seat joins the open contest as a seat, #play is the host's player face
sub("html = head + body\n", """body = one(body, "const CS = window.ContestStore, BOOT = CS.boot(location.hash)",
    "const V6FACE = (function(){ const h = String(location.hash || ''), CS0 = window.ContestStore; if (/^#seat$/i.test(h) && CS0) { const l = CS0.list('open')[0] || CS0.list()[0]; if (l) history.replaceState(null, '', location.href.split('#')[0] + '#contest=' + l.id + '&role=seat'); return 'seat'; } if (/[#&]role=seat\\\\b/.test(h)) return 'seat'; if (/^#play$/i.test(h)) { history.replaceState(null, '', location.href.split('#')[0] + '#play'); return 'play'; } if (/^#producer$/i.test(h)) return 'producer'; if (!/contest=/.test(h)) { try { if (matchMedia('(max-width: 760px)').matches) return 'play'; } catch (e) {} } return 'producer'; })(), CS = window.ContestStore, BOOT = CS.boot(/^#(play|producer)$/i.test(location.hash) ? '' : location.hash)", 'V6 face')
html = head + body
""", 'face resolver')
sub(("open('" + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v5.html', 'w').write(html)"), ("open('" + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v6.html', 'w').write(html)"), 'out')
sub(("print('wrote " + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v5.html'"), ("print('wrote " + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v6.html'"), 'print')
exec(compile(src, 'build_producer6', 'exec'), {'__file__': os.path.join(D, 'build_producer5.py'), '__name__': '__main__'})

# ---- the player face is the Arena: the Producer base's body.v2 / body.producer / body.v3 rules never reach body.ed ----
P6 = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v6.html')
h = open(P6).read(); i = h.index('</head>'); head6, rest6 = h[:i], h[i:]
n0 = head6.count('body.v2') + head6.count('body.producer') + head6.count('body.v3')
for cls in ['v2', 'producer', 'v3']:
    head6 = re.sub(r'body\.' + cls + r'(?![\w-])(?!:where)', 'body.' + cls + ':where(:not(.ed))', head6)  # zero specificity: the Producer face's cascade is unchanged
open(P6, 'w').write(head6 + rest6)
print('V6 · player face: %d base rules kept off body.ed' % n0)
