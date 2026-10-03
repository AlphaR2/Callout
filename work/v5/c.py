import sys,json,re
t=open(sys.argv[1]).read()
try:
    t="\n".join(x.get('text','') for x in json.loads(t))
except Exception: pass
t=t.split('SUPER CRITICAL')[0]
for p in [r' data-node-id="[^"]*"',r'\[word-break:break-word\] ?',r'content-stretch ?',r'relative ?',r'shrink-0 ?',r'overflow-clip ?',r'whitespace-nowrap ?',r'min-w-px ?',r'max-w-none ?',r'block ?',r'pointer-events-none ?']:
    t=re.sub(p,'',t)
t=re.sub(r'var\(--[^,]+,(#[0-9a-fA-F]+)\)',r'\1',t)
t=re.sub(r"font-\['([^:']*):?([^']*)'\]",r'F:\1',t)
t=re.sub(r' +"','"',t)
print(t)
