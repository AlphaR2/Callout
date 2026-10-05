"""Port the Sealed Reveal (R56–R58) and Open Floor (R59–R63) from the Arena lineage onto a sibling
source (Producer V3), by re-running the exact patch scripts that built Arena V3, tolerant only of the
anchors that exist in the Arena alone (its title and its V2 console's tile/CSS lines)."""
import re, sys
S = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/')
ARENA_ONLY = ('<title>PERCH Arena V2</title>', "return '<div class=\"tile' + (me ? ' me' : '')", '#ar2 .tile.me .face{box-shadow:', '#ar2 .tile.feat::after{', 'const rs = rows || standingsLive(UI.t)', "cam: '<rect x=", "{ k: 'cam',", "['shAccount', 'shTable'", "+ ['size', 'round', 'break']", "const gb = $('goBtn')")
def run(script, s):
    t = open(S + script).read()
    t = re.sub(r"^SRC = .*$", "", t, flags=re.M)
    t = re.sub(r"^s = open\([^)]*\)\.read\(\)$", "", t, flags=re.M)
    t = re.sub(r"^open\([^)]*, 'w'\)\.write\(s\)$", "", t, flags=re.M)
    t = re.sub(r"^print\('written'.*$", "", t, flags=re.M)
    t = t.replace("    if c != n: sys.exit('COUNT %d != %d for: %s' % (c, n, old[:90]))", "    if c != n:\n        MISS.append(old[:120]); return")
    t = t.replace("    if c != n: sys.exit('COUNT %d != %d for: %s' % (c, n, old[:100]))", "    if c != n:\n        MISS.append(old[:120]); return")
    ns = {'s': s, 'MISS': [], 'DST': '/dev/null', '__name__': 'port'}
    exec(compile(t, script, 'exec'), ns)
    bad = [m for m in ns['MISS'] if not any(m.startswith(a[:40]) or a[:40] in m for a in ARENA_ONLY)]
    return ns['s'], ns['MISS'], bad
def port(s):
    # the Producer still has FADE on the card and in chart max; the sealed turn has two answers, back and pass
    s = re.sub(r"\n  const fd = host\.querySelector\('\.ctab\.fade'\);[^\n]*", "", s)
    s = re.sub(r"\n  d\.el\.querySelector\('\.ctab\.fade'\)\.addEventListener[^\n]*", "", s)
    s = s.replace("cmActions(); });\n  host.querySelector('.ctab.yes')", "cmActions(); });\n    host.querySelector('.ctab.yes')")
    s = s.replace("addEntry({ kind: 'pass', t: UI.t, call: c }); });\n  d.el.querySelector('.ctab.yes')", "addEntry({ kind: 'pass', t: UI.t, call: c }); });\n    d.el.querySelector('.ctab.yes')")
    s, m1, b1 = run('mk_v3.py', s)
    s, m2, b2 = run('mk_floor.py', s)
    return s, m1 + m2, b1 + b2
if __name__ == '__main__':
    s, m, b = port(open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/v3.html')).read())
    print('missed', len(m), 'unexpected', len(b)); [print('  ', x.replace('\n', ' ')[:140]) for x in b]
    open(S + 'p_port.html', 'w').write(s)
