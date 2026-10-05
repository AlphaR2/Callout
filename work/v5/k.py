import re,sys,subprocess
t=subprocess.run(['python3',('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/work/v5/c.py'),sys.argv[1]],capture_output=True,text=True).stdout
L=[l for l in t.split('\n') if 'Rectangle" />' not in l and not l.strip().startswith('<img alt=""') and l.strip()!='</div>']
out=[]
for i,l in enumerate(L):
    m=re.search(r'className="([^"]*)"',l)
    if '<p ' in l and m:
        txt=L[i+1].strip() if i+1<len(L) else ''
        mm=re.search(r'>(.*)</p>',l)
        if mm: txt=mm.group(1)
        c=re.sub(r'leading-\[[^\]]*\] ?','',m.group(1))
        out.append(f"  [{txt}] {c}")
    elif 'data-name=' in l or l.startswith('const img') or l.startswith('export') or l.startswith('function'):
        out.append(l.strip()[:420])
print("\n".join(out))
