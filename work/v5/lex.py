import re,sys,collections
f=sys.argv[1]; start=int(sys.argv[2]); L=open(f).read().split('\n')
words={'Contest':r'\bcontests?\b','Seat':r'\bseat(s|ed)?\b','Pass':r'\bpass(ed|es)?\b','Eliminated/OUT':r'\beliminat\w*|\bOUT\b','Winner/Champion':r'\bwinner\w*|\bchampion\w*|\bwins?\b','Room':r'\brooms?\b','first look':r'first[\s-]?look','Table':r'\btables?\b','Round':r'\brounds?\b','Bell':r'\bbell\b'}
for w,pat in words.items():
  rx=re.compile(pat, 0 if w=='Eliminated/OUT' else re.I)
  hits=collections.OrderedDict()
  for i,l in enumerate(L,1):
    if i<start: continue
    # string literals + html text
    segs=re.findall(r"'((?:[^'\\]|\\.)*)'",l)+re.findall(r'>([^<>]{2,})<',l)
    for s in segs:
      if rx.search(s) and not re.fullmatch(r'[\w.#\[\]=" -]*',s) or (rx.search(s) and ' ' in s):
        k=s.strip()[:90]
        if k not in hits: hits[k]=i
  print('###',w,len(hits))
  for k,i in list(hits.items())[:40]: print('  ',i,k)
