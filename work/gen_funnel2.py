import math, os, random
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gen_funnel.py')).read().split("o=[]")[0])

def frame(u,x,y,w,h,r=6):
    k='fc%d_%d'%(x,y)
    return '<clipPath id="%s"><rect x="%d" y="%d" width="%d" height="%d" rx="%d"/></clipPath><image href="%s" x="%d" y="%d" width="%d" height="%d" preserveAspectRatio="xMidYMid slice" clip-path="url(#%s)"/><rect x="%d" y="%d" width="%d" height="%d" rx="%d" fill="none" stroke="#2A2D33"/>'%(k,x,y,w,h,r,u,x,y,w,h,k,x,y,w,h,r)
def play(x,y): return '<circle cx="%d" cy="%d" r="10" fill="#0B0C0E" opacity=".8"/><path d="M%d %d l7 4.5 -7 4.5z" fill="#F3F3EE"/>'%(x,y,x-3,y-4.5)
u_full=img('ovshots/L4_versus.png',crop=cropar('ovshots/L4_versus.png',16/9))
u_recap=img('ovshots/L4_champion.png',crop=cropar('ovshots/L4_champion.png',16/9))
u_th=img('kitshots/thumb.png',w=200)
u_pass=img('kitshots/pass.png',w=400)
src='ovshots/L5_lead.png'
o=[]; W,H=1200,690
o.append('<svg viewBox="0 0 %d %d" width="%d" height="%d" role="img" aria-label="Side by side. The old way: about $6,657 a month for 8 tools, 2 hires and 3 middlemen orbiting your stream, ending in one edited video when the editor delivers. The EarnDuel way: $99 a month; your stream becomes one record with 47 graphics and 12 automated jobs, which flows out into a full video, a recap reel, about 50 clips in 5 formats, A/B thumbnails, about 50 copy badges and 8 invite pieces per seat. 67 times less." style="display:block">'%(W,H,W,H))
o.append('<defs><radialGradient id="pulse" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#D7F04A" stop-opacity=".22"/><stop offset=".6" stop-color="#D7F04A" stop-opacity=".05"/><stop offset="1" stop-color="#D7F04A" stop-opacity="0"/></radialGradient><radialGradient id="heat" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F0445A" stop-opacity=".16"/><stop offset="1" stop-color="#F0445A" stop-opacity="0"/></radialGradient></defs>')
# ===== OLD (left) =====
OW=410
o.append('<rect x=".5" y=".5" width="%d" height="%d" rx="22" fill="#101113" stroke="#2A2224"/>'%(OW-1,H-1))
o.append('<text x="26" y="38" %s font-size="12" letter-spacing="1.6" fill="#F0445A">THE OLD WAY</text>'%MONO)
o.append('<text x="24" y="92" %s font-size="46" font-weight="700" letter-spacing="-1.5" fill="#F0445A">$6,657</text>'%DISP)
o.append('<text x="26" y="118" %s font-size="14" fill="#D5D7DC">a month  ·  ≈ $79,900 a year</text>'%SANS)
o.append('<text x="26" y="140" %s font-size="12" fill="#8B8F98">8 tools · 2 hires · 3 middlemen, run by hand</text>'%MONO)
C=(205,425)
inner=[('Clip editor','$1,650'),('Producer','$3,800'),('Clip market','$384'),('Membership','$158'),('Sponsor agency','$400')]
outer=[('StreamYard','$40'),('Restream','$34'),('Streamlabs','$22'),('OpusClip','$27'),('Descript','$30'),('Canva + A/B','$51'),('TradingView','$45'),('Discord','$18')]
def pw(n): return max(76, 6.9*len(n)+16)
def place(ri,ro,oi,oo):
    ns=[]
    for i,(n,c) in enumerate(inner):
        a=math.radians(oi+i*72); ns.append((n,c,(C[0]+ri[0]*math.cos(a),C[1]+ri[1]*math.sin(a)),True))
    for i,(n,c) in enumerate(outer):
        a=math.radians(oo+i*45); ns.append((n,c,(C[0]+ro[0]*math.cos(a),C[1]+ro[1]*math.sin(a)),False))
    return ns
def score(ns):
    bad=0; m=6
    for i in range(len(ns)):
        xi,yi=ns[i][2]; wi=pw(ns[i][0])
        if xi-wi/2<14 or xi+wi/2>OW-14 or yi-16<178 or yi+16>H-44: bad+=100
        if math.hypot(xi-C[0],yi-C[1])<40+34: bad+=100
        for j in range(i+1,len(ns)):
            xj,yj=ns[j][2]; wj=pw(ns[j][0])
            ox=(wi+wj)/2+m-abs(xi-xj); oy=32+m-abs(yi-yj)
            if ox>0 and oy>0: bad+=ox*oy
    return bad
best=None
for rix in range(62,100,4):
  for riy in range(84,130,6):
    for rox in range(128,170,6):
      for roy in range(170,215,5):
        for oi in range(0,72,6):
          for oo in range(0,45,5):
            ns=place((rix,riy),(rox,roy),oi,oo); sc=score(ns)
            if best is None or sc<best[0]: best=(sc,ns,(rix,riy,rox,roy,oi,oo))
print('orbit',best[0],best[2])
nodes=best[1]; rix,riy,rox,roy,oi,oo=best[2]
for rx,ry in [(rix,riy),(rox,roy)]:
    o.append('<ellipse cx="%d" cy="%d" rx="%d" ry="%d" fill="none" stroke="#3A3D44" stroke-dasharray="3 5"/>'%(C[0],C[1],rx,ry))
o.insert(len(o)-(2 if False else 0), '')
o.append('<circle cx="%d" cy="%d" r="%d" fill="url(#heat)"/>'%(C[0],C[1],roy))
random.seed(3)
for i in range(len(nodes)):
    for j in random.sample(range(len(nodes)),2):
        if i!=j:
            a=nodes[i][2]; b=nodes[j][2]
            o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#F0445A" stroke-opacity=".22"/>'%(a[0],a[1],b[0],b[1]))
for n,c,(x,y),inn in nodes:
    o.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="#6B707B" stroke-opacity=".5" stroke-dasharray="2 4"/>'%(C[0],C[1],x,y))
o.append('<circle cx="%d" cy="%d" r="40" fill="#17181C" stroke="#6B707B"/>'%C)
o.append(icon('cam',C[0],C[1]-11,20,'#A2A6B0'))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="11.5" font-weight="700" fill="#F3F3EE">Your</text><text x="%d" y="%d" text-anchor="middle" %s font-size="11.5" font-weight="700" fill="#F3F3EE">stream</text>'%(C[0],C[1]+10,SANS,C[0],C[1]+23,SANS))
for n,c,(x,y),inn in nodes:
    w=pw(n)
    hot=c in ('$1,650','$3,800')
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="32" rx="9" fill="#17181C" stroke="%s"/>'%(x-w/2,y-16,w,'#6A2C35' if hot else ('#3A3D44' if inn else '#2A2D33')))
    o.append('<text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="11" font-weight="600" fill="#E6E7EA">%s</text>'%(x,y-2,SANS,E(n)))
    o.append('<text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="10" fill="%s">%s/mo</text>'%(x,y+11,MONO,'#F0AE3C' if hot else '#8B8F98',c))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="12" fill="#8B8F98">Result: one edited video, when the editor delivers.</text>'%(OW/2,H-22,SANS))
# ===== NEW (right) =====
NX=OW+30
o.append('<rect x="%.1f" y=".5" width="%d" height="%d" rx="22" fill="#121409" stroke="#3B4118"/>'%(NX+.5,W-NX-1,H-1))
o.append('<text x="%d" y="38" %s font-size="12" letter-spacing="1.6" fill="#D7F04A">THE EARNDUEL WAY</text>'%(NX+36,MONO))
o.append('<text x="%d" y="92" %s font-size="46" font-weight="700" letter-spacing="-1.5" fill="#D7F04A">$99</text>'%(NX+34,DISP))
o.append('<text x="%d" y="118" %s font-size="14" fill="#D5D7DC">a month  ·  $1,188 a year</text>'%(NX+36,SANS))
o.append('<text x="%d" y="140" %s font-size="12" fill="#A2A6B0">one app · no crew · nothing to stitch together</text>'%(NX+36,MONO))
K=(NX+172,428); R=118
for r,op in [(190,1),(160,.9),(128,.6),(100,.8)]:
    pass
o.append('<circle cx="%d" cy="%d" r="200" fill="url(#pulse)"/>'%K)
for r,op,dash in [(178,.18,'2 6'),(158,.28,'none'),(100,.45,'none')]:
    o.append('<circle cx="%d" cy="%d" r="%d" fill="none" stroke="#D7F04A" stroke-opacity="%.2f" %s/>'%(K[0],K[1],r,op,'' if dash=='none' else 'stroke-dasharray="%s"'%dash))
# stream input on top
o.append('<rect x="%d" y="%d" width="224" height="34" rx="17" fill="#17190F" stroke="#5B6624"/>'%(K[0]-112,166))
for i,(k,l) in enumerate([('cam','Camera'),('mon','Screen'),('trade','Trades')]):
    xx=K[0]-94+i*70; o.append(icon(k,xx,183,14)); o.append('<text x="%d" y="%d" %s font-size="10.5" fill="#D5D7DC">%s</text>'%(xx+10,187,SANS,l))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="10" letter-spacing="1.2" fill="#A2A6B0">YOUR STREAM</text>'%(K[0],158,MONO))
o.append('<path d="M%d %d V%d" stroke="#D7F04A" stroke-width="2.5"/><path d="M%d %d l-6 -9 h12z" fill="#D7F04A"/>'%(K[0],200,K[1]-78,K[0],K[1]-72))
jobs=[('dir','Directs'),('story','Overlays'),('score','Leaderboard'),('copy','Copy desk'),('pay','Payouts'),('clip','Clips'),
      ('spon','Sponsors'),('brk','Brackets'),('eye','Spectators'),('id','Sign-in'),('rec','Records'),('fmt','Formats')]
for i,(k,l) in enumerate(jobs):
    a=math.radians(-90+15+i*30); x=K[0]+R*math.cos(a); y=K[1]+R*math.sin(a)
    o.append('<circle cx="%.1f" cy="%.1f" r="17" fill="#17190F" stroke="#6F7D2A"/>'%(x,y)); o.append(icon(k,x,y,16))
    lx=K[0]+(R+34)*math.cos(a); ly=K[1]+(R+34)*math.sin(a)+4
    an='middle'; ly=y+(31 if math.sin(a)>0 else -24)
    o.append('<text x="%.1f" y="%.1f" text-anchor="%s" %s font-size="9.5" letter-spacing=".5" fill="#A2A6B0">%s</text>'%(lx,ly,an,MONO,l.upper()))
o.append('<circle cx="%d" cy="%d" r="78" fill="#0B0C0E" stroke="#D7F04A" stroke-width="2"/>'%K)
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="9.5" letter-spacing="1.4" fill="#D7F04A">THE RECORD</text>'%(K[0],K[1]-40,MONO))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="58" font-weight="700" letter-spacing="-2" fill="#D7F04A">47</text>'%(K[0],K[1]+18,DISP))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="11" fill="#F3F3EE">graphics can air</text>'%(K[0],K[1]+38,SANS))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="9" fill="#A2A6B0">12 jobs done for you</text>'%(K[0],K[1]+53,MONO))
# flow out
TX=K[0]+78; BX=K[0]+218
outs_y=[228,318,408,498,578,652]
o.append('<path d="M%d %d H%d" stroke="#D7F04A" stroke-width="2.5"/>'%(TX,K[1],BX-36))
for yy in outs_y:
    o.append('<path d="M%d %d C%d %d %d %d %d %d" fill="none" stroke="#D7F04A" stroke-width="1.8" opacity=".85"/>'%(BX-36,K[1],BX,K[1],BX-8,yy,BX+26,yy))
    o.append('<circle cx="%d" cy="%d" r="3.5" fill="#D7F04A"/>'%(BX+26,yy))
OX=BX+36; TXT=OX+174
def label(yy,n,l,sub):
    return '<text x="%d" y="%d" %s font-size="18" font-weight="700" fill="#D7F04A">%s</text><text x="%d" y="%d" %s font-size="12.5" font-weight="600" fill="#F3F3EE">%s</text><text x="%d" y="%d" %s font-size="10.5" fill="#8B8F98">%s</text>'%(TXT,yy-8,MONO,n,TXT,yy+9,SANS,E(l),TXT,yy+24,SANS,E(sub))
yy=outs_y[0]; o.append(frame(u_full,OX,yy-32,114,64)); o.append(play(OX+57,yy)); o.append('<rect x="%d" y="%d" width="36" height="14" rx="3" fill="#0B0C0E"/><text x="%d" y="%d" %s font-size="9" fill="#F3F3EE">1080p</text>'%(OX+74,yy+14,OX+78,yy+24,MONO)); o.append(label(yy,'1','Full show video','Ready at the final bell'))
yy=outs_y[1]; o.append(frame(u_recap,OX,yy-32,114,64)); o.append(play(OX+57,yy)); o.append(label(yy,'1','Recap reel','Best moments, one cut'))
yy=outs_y[2]; x=OX
for ar,w,h,nm in [(9/16,24,43,'9:16'),(1,32,32,'1:1'),(4/5,28,35,'4:5'),(16/9,44,25,'16:9'),(1,26,26,'WCH')]:
    s_=src if ar!=16/9 else 'ovshots/L4_results.png'
    u=img(s_,w=120,crop=cropar(s_,ar,.5)); o.append(frame(u,x,yy-h/2-6,w,h,4 if nm!='WCH' else 8)); o.append('<text x="%.1f" y="%d" text-anchor="middle" %s font-size="8" fill="#8B8F98">%s</text>'%(x+w/2,yy+28,MONO,nm)); x+=w+4
o.append(label(yy,'~50','Ready-to-post clips','5 formats each'))
yy=outs_y[3]; o.append(frame(u_th,OX,yy-26,76,43)); o.append(frame(u_th,OX+82,yy-26,76,43))
o.append('<rect x="%d" y="%d" width="16" height="13" rx="3" fill="#D7F04A"/><text x="%d" y="%d" %s font-size="9" font-weight="700" fill="#0B0C0E">A</text>'%(OX+4,yy-22,OX+9,yy-12,MONO))
o.append('<rect x="%d" y="%d" width="16" height="13" rx="3" fill="#4FD6C8"/><text x="%d" y="%d" %s font-size="9" font-weight="700" fill="#0B0C0E">B</text>'%(OX+86,yy-22,OX+91,yy-12,MONO))
o.append(label(yy,'A/B','Tested thumbnails','The better one wins'))
yy=outs_y[4]; o.append('<rect x="%d" y="%d" width="158" height="36" rx="18" fill="#D7F04A"/>'%(OX,yy-18)); o.append(icon('copy',OX+18,yy,15,'#0B0C0E'))
o.append('<text x="%d" y="%d" %s font-size="11.5" font-weight="700" fill="#0B0C0E">Copy @maya</text><text x="%d" y="%d" %s font-size="9" fill="#2A2D10">same price · from $10</text>'%(OX+32,yy-2,SANS,OX+32,yy+11,MONO))
o.append(label(yy,'~50','Copy badges','One on every clip'))
yy=outs_y[5]; o.append(frame(u_pass,OX,yy-29,158,57,5)); o.append(label(yy,'8','Invites per seat','Made when you invite'))
# ===== seam badge =====
SXc=OW+15
o.append('<circle cx="%d" cy="%d" r="36" fill="#D7F04A" stroke="#0B0C0E" stroke-width="5"/>'%(SXc,H/2-240))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="17" font-weight="700" fill="#0B0C0E">67×</text><text x="%d" y="%d" text-anchor="middle" %s font-size="9" font-weight="700" letter-spacing="1" fill="#0B0C0E">LESS</text>'%(SXc,H/2-238,DISP,SXc,H/2-224,MONO))
o.append('</svg>')
open(os.path.join(D,'funnel.svg'),'w').write(''.join(o)); print(len(''.join(o)))
