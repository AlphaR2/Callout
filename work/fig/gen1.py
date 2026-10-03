import math, json, random
OW,H=420,720; C=(210,432)
inner=[('Clip editor','$1,650'),('Producer','$3,800'),('Clip market','$384'),('Membership','$158'),('Sponsor agency','$400')]
outer=[('StreamYard','$40'),('Restream','$34'),('Streamlabs','$22'),('OpusClip','$27'),('Descript','$30'),('Canva + A/B','$51'),('TradingView','$45'),('Discord','$18')]
def pw(n): return max(78, 6.6*len(n)+22)
def place(ri,ro,oi,oo):
    ns=[]
    for i,(n,c) in enumerate(inner):
        a=math.radians(oi+i*72); ns.append((n,c,C[0]+ri[0]*math.cos(a),C[1]+ri[1]*math.sin(a),1))
    for i,(n,c) in enumerate(outer):
        a=math.radians(oo+i*45); ns.append((n,c,C[0]+ro[0]*math.cos(a),C[1]+ro[1]*math.sin(a),0))
    return ns
def score(ns):
    bad=0
    for i in range(len(ns)):
        _,_,xi,yi,_=ns[i]; wi=pw(ns[i][0])
        if xi-wi/2<16 or xi+wi/2>OW-16 or yi-18<186 or yi+18>H-52: bad+=100
        if math.hypot(xi-C[0],yi-C[1])<44+40: bad+=100
        for j in range(i+1,len(ns)):
            _,_,xj,yj,_=ns[j]; wj=pw(ns[j][0])
            ox=(wi+wj)/2+8-abs(xi-xj); oy=36+8-abs(yi-yj)
            if ox>0 and oy>0: bad+=ox*oy
    return bad
best=None
for rix in range(64,104,4):
  for riy in range(84,132,6):
    for rox in range(130,176,6):
      for roy in range(168,215,5):
        for oi in range(0,72,6):
          for oo in range(0,45,5):
            ns=place((rix,riy),(rox,roy),oi,oo); sc=score(ns)
            if best is None or sc<best[0]: best=(sc,ns,(rix,riy,rox,roy))
print('score',best[0],best[2])
random.seed(4); pairs=[]
n=len(best[1])
for i in range(n):
    for j in random.sample(range(n),2):
        if i!=j: pairs.append([i,j])
json.dump({'nodes':[[a,b,round(x,1),round(y,1),h] for a,b,x,y,h in best[1]],'orb':best[2],'pairs':pairs},open('fig/old.json','w'))
