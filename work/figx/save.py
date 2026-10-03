# save.py TAG -> decodes latest FIGX result for TAG, appends parts, writes svgs + meta
import json, sys, subprocess, os
D=os.path.dirname(os.path.abspath(__file__)); tag=sys.argv[1]
raw=subprocess.run(['python3',D+'/pull.py','"tag":"'+tag+'"'],capture_output=True,text=True).stdout
o=json.loads(raw); os.makedirs(D+'/svg',exist_ok=True)
for it in o['items']:
    if it.get('missing'): print('MISSING',it['id']); continue
    fid=it['id'].replace(':','_'); zp=D+'/svg/'+fid+'.z'
    prev=open(zp).read() if os.path.exists(zp) and it['off']>0 else ''
    if it['off']>0 and len(prev)!=it['off']: print('OFFSET MISMATCH',it['id'],len(prev),it['off']); continue
    z=prev+it['part']; open(zp,'w').write(z)
    meta={k:v for k,v in it.items() if k not in('part',)}
    if it['off']==0: json.dump(meta,open(D+'/svg/'+fid+'.json','w'))
    if len(z)>=it['n']:
        svg=subprocess.run(['node','-e',"const L=require('lz-string');process.stdout.write(L.decompressFromBase64(require('fs').readFileSync(process.argv[1],'utf8')))",zp],capture_output=True,text=True,cwd=D).stdout
        svg=svg.replace('&#194;&#183;','·').replace('&#226;&#128;&#148;','—').replace('&#226;&#134;&#146;','→')
        open(D+'/svg/'+fid+'.svg','w').write(svg); print('DONE',it['id'],it['name'],it['w'],'x',it['h'],len(svg),'bytes')
    else: print('PARTIAL',it['id'],len(z),'/',it['n'],'next off',len(z))
