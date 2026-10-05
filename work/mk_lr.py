# assembles the Live Rooms build doc: src + the mark symbol + the prompt
s=open('live-rooms.src.html').read(); o=open(('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/earnduel-live-rooms-build.html')).read(); p=open('live-rooms.prompt.md').read()
i=s.find('{{MARK}}'); pre=s[i-60:i]; post=s[i+8:i+8+60]; j=o.find(pre)+60; k=o.find(post,j); mark=o[j:k]
assert mark.startswith('<symbol') and k>j
out=s.replace('{{MARK}}',mark).replace('{{PROMPT}}',p.replace('</script','<\\/script'))
open(('' + __import__('pathlib').Path(__file__).resolve().parents[1].as_posix() + '/outputs/earnduel-live-rooms-build.html'),'w').write(out); print('build doc', len(out))
