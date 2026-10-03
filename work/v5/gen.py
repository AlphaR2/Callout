import re
def names(f, ranges):
    L=open(f).read().split('\n'); out=[]
    for a,b in ranges:
        for i in range(a,b+1):
            for m in re.finditer(r"add\(\s*'((?:[^'\\]|\\.)*)'(\s*\+\s*([\w.]+)\s*\+\s*'((?:[^'\\]|\\.)*)')?",L[i-1]):
                n=m.group(1)
                if m.group(2): n=n+'{'+m.group(3)+'}'+m.group(4)
                out.append((i,n.replace("\\'","'").replace('\\u2019','’')))
    return out
def dump(title,lst):
    print('\n#### '+title+' — '+str(len(lst))+' add() calls')
    for i,n in lst: print('- L%d `%s`'%(i,n))
A='arena-v3.html'; P='v3.html'
dump('Arena · runEvals core (L2448–2582; SEAL.evals() spliced at L2474, FLOOR.evals() at L2476)', names(A,[(2448,2582)]))
dump('Arena · SEAL.evals() (L1941–1984) — R56–R58', names(A,[(1941,1984)]))
dump('Arena · FLOOR.evals() (L2051–2073) — R59–R63', names(A,[(2051,2073)]))
dump('Arena · AR2.evals() (L2923–2946; appended by runEvals wrapper L2950, error fallback name `V2 · the skin evals ran`)', names(A,[(2923,2946)]))
dump('Producer · runEvals core (L3556–3727; __extraEvals spliced at L3634 with error fallback name `Console evals ran`)', names(P,[(3556,3727)]))
dump('Producer · __extraEvals #1 (L4307–4346) — store, air, rail, tape, sheet, sideways, buy-in, R46', names(P,[(4307,4346)]))
dump('Producer · __extraEvals #2 (L4347–4400) — console tiles, rail, hot zone, tally, rooms/pot', names(P,[(4347,4400)]))
dump('Producer · window.__evals wrapper (L4406–4420) — only in window.__evals(), NOT in the EVALS tab', names(P,[(4406,4420)]))
