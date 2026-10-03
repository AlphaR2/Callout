import json
S={
"Game designer":{"A":[4,3,2,4,2,5],"B":[4,5,5,5,4,3],"C":[3,4,2,3,3,2],"D":[5,3,1,3,2,3],"E":[3,2,3,2,5,4],"F":[2,3,2,4,2,2]},
"Copy-trading viewer":{"A":[4,3,2,4,2,5],"B":[4,5,5,5,4,3],"C":[3,4,3,3,3,2],"D":[5,3,2,4,1,3],"E":[3,2,2,2,5,4],"F":[2,2,2,4,3,2]},
"Broadcast producer":{"A":[5,3,2,4,3,5],"B":[4,5,5,5,4,3],"C":[3,4,3,3,3,1],"D":[5,4,3,3,2,3],"E":[3,2,2,2,5,4],"F":[3,3,2,4,3,2]},
"Market integrity":{"A":[4,3,2,4,2,5],"B":[4,5,5,5,4,3],"C":[3,4,3,3,3,2],"D":[5,2,2,3,2,3],"E":[3,3,2,3,4,4],"F":[3,2,1,4,3,2]},
"Competing trader":{"A":[4,2,2,4,2,5],"B":[4,5,5,4,5,3],"C":[3,4,2,3,3,2],"D":[5,3,1,3,1,3],"E":[4,2,2,3,4,4],"F":[3,4,4,5,4,2]}}
W=[.25,.20,.20,.15,.10,.10]
out={}
for o in "ABCDEF":
    per={j:round(sum(w*s for w,s in zip(W,S[j][o]))/5*100) for j in S}
    crit=[round(sum(S[j][o][i] for j in S)/5,1) for i in range(6)]
    tot=round(sum(w*c for w,c in zip(W,crit))/5*100,1)
    out[o]={"total":tot,"crit":crit,"per":per}
for o,v in sorted(out.items(),key=lambda x:-x[1]["total"]): print(o,v)
json.dump(out,open('agg.json','w'))
