import re,sys
f=sys.argv[1]; L=open(f).read().split('\n')
mode=sys.argv[2]
if mode=='ids':
  seen={}
  for i,l in enumerate(L,1):
    for m in re.finditer(r'id="([^"]+)"',l):
      seen.setdefault(m.group(1),i)
  print(' '.join(f'{k}:{v}' for k,v in seen.items()))
if mode=='fns':
  for i,l in enumerate(L,1):
    for m in re.finditer(r'(?:function\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*[:=]\s*(?:async\s*)?function\b|(?:const|let|var)\s+([A-Z][A-Z0-9_]*)\s*=)',l):
      print(i,m.group(1) or m.group(2) or m.group(3))
if mode=='evals':
  for i,l in enumerate(L,1):
    for m in re.finditer(r"""add\(\s*(['"`])(.*?)\1""",l):
      print(i,m.group(2))
if mode=='click':
  for i,l in enumerate(L,1):
    for m in re.finditer(r'(on(?:click|pointerdown|pointerup|input|change|keydown))="([^"]{0,90})"',l):
      print(i,m.group(1),m.group(2))
