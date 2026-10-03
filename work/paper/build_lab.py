import os
D=os.path.dirname(os.path.abspath(__file__)); V=os.path.join(D,'..','v5')
rd=lambda p: open(p).read()
b=rd(os.path.join(D,'lab_body.html'))
for k,v in {'KIT_CSS':rd(os.path.join(V,'ed-kit.css')),'PAPER_CSS':rd(os.path.join(V,'ed-paper.css')),'SPRITE':rd(os.path.join(D,'sprite.svg')),
            'LWC':rd(os.path.join(D,'package/dist/lightweight-charts.standalone.production.js')),'CORE':rd(os.path.join(V,'ed-paper-core.js')),
            'FEED':rd(os.path.join(V,'ed-paper-feed.js')),'PAPER':rd(os.path.join(V,'ed-paper.js')),'V7_CSS':rd(os.path.join(V,'ed-paper-v7.css')),'V7':rd(os.path.join(V,'ed-paper-v7.js'))}.items():
    assert b.count('[['+k+']]')==1,k; b=b.replace('[['+k+']]',v.replace('</script>','<\\/script>'))
open(os.path.join(D,'earnduel-paper-lab.html'),'w').write(b); print('lab',len(b))
