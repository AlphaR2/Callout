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
o=[]; W,H=1200,760
o.append('<svg viewBox="0 0 %d %d" width="%d" height="%d" role="img" aria-label="Side by side. The old way: about $6,657 a month for 8 tools, 2 hires and 3 middlemen orbiting your stream, ending in one edited video when the editor delivers. The EarnDuel way: $99 a month; your stream becomes one record with 47 graphics and 12 automated jobs, which flows out into a full video, a recap reel, about 50 clips in 5 formats, A/B thumbnails, about 50 copy badges and 8 invite pieces per seat. 67 times less." style="display:block">'%(W,H,W,H))
o.append('<defs><radialGradient id="pulse" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#D7F04A" stop-opacity=".22"/><stop offset=".6" stop-color="#D7F04A" stop-opacity=".05"/><stop offset="1" stop-color="#D7F04A" stop-opacity="0"/></radialGradient><radialGradient id="heat" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F0445A" stop-opacity=".16"/><stop offset="1" stop-color="#F0445A" stop-opacity="0"/></radialGradient></defs>')
# ===== OLD (left) =====
OW=410
o.append('<rect x=".5" y=".5" width="%d" height="%d" rx="22" fill="#101113" stroke="#2A2224"/>'%(OW-1,H-1))
o.append('<text x="26" y="38" %s font-size="12" letter-spacing="1.6" fill="#F0445A">THE OLD WAY</text>'%MONO)
o.append('<text x="24" y="92" %s font-size="46" font-weight="700" letter-spacing="-1.5" fill="#F0445A">$6,657</text>'%DISP)
o.append('<text x="26" y="118" %s font-size="14" fill="#D5D7DC">a month  ·  ≈ $79,900 a year</text>'%SANS)
o.append('<text x="26" y="140" %s font-size="12" fill="#8B8F98">8 tools · 2 hires · 3 middlemen, run by hand</text>'%MONO)
C=(205,462)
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
o.append('<style>@keyframes edflow{to{stroke-dashoffset:-40}}.flow{stroke-dasharray:6 8;animation:edflow 1.6s linear infinite}@keyframes edpulse{0%{r:84;opacity:.55}100%{r:200;opacity:0}}.pulse{animation:edpulse 3s ease-out infinite}.pulse.b{animation-delay:1.5s}</style>')
o.append('<rect x="%.1f" y=".5" width="%d" height="%d" rx="22" fill="#121409" stroke="#3B4118"/>'%(NX+.5,W-NX-1,H-1))
o.append('<text x="%d" y="38" %s font-size="12" letter-spacing="1.6" fill="#D7F04A">THE EARNDUEL WAY</text>'%(NX+36,MONO))
o.append('<text x="%d" y="92" %s font-size="46" font-weight="700" letter-spacing="-1.5" fill="#D7F04A">$99</text>'%(NX+34,DISP))
o.append('<text x="%d" y="118" %s font-size="14" fill="#D5D7DC">a month  ·  $1,188 a year</text>'%(NX+36,SANS))
o.append('<text x="%d" y="140" %s font-size="12" fill="#A2A6B0">one app · no crew · nothing to stitch together</text>'%(NX+36,MONO))
K=(NX+390,452); R=108
ERX,ERY=292,238
o.append('<circle cx="%d" cy="%d" r="230" fill="url(#pulse)"/>'%K)
o.append('<ellipse cx="%d" cy="%d" rx="%d" ry="%d" fill="none" stroke="#D7F04A" stroke-opacity=".16" stroke-dasharray="2 7"/>'%(K[0],K[1],ERX,ERY))
o.append('<circle cx="%d" cy="%d" r="84" fill="none" stroke="#D7F04A" stroke-width="1.5" class="pulse"/><circle cx="%d" cy="%d" r="84" fill="none" stroke="#D7F04A" stroke-width="1.5" class="pulse b"/>'%(K[0],K[1],K[0],K[1]))
for r,op in [(150,.2),(R,.35)]:
    o.append('<circle cx="%d" cy="%d" r="%d" fill="none" stroke="#D7F04A" stroke-opacity="%.2f"/>'%(K[0],K[1],r,op))
# outputs on ring 3
outs=[(-100,'1','Full show video','Ready at the final bell','full'),(-48,'1','Recap reel','Best moments, one cut','recap'),
      (2,'~50','Ready-to-post clips','5 formats each','clips'),(52,'A/B','Tested thumbnails','The better one wins','thumb'),
      (102,'~50','Copy badges','One on every clip','copy'),(146,'8','Invites per seat','Made when you invite','pass')]
pos=[]
for n,(ang,cnt,name,sub,kind) in enumerate(outs):
    a=math.radians(ang); x=K[0]+ERX*math.cos(a); y=K[1]+ERY*math.sin(a); pos.append((x,y))
    sa=math.radians(ang-38); sx=K[0]+80*math.cos(math.radians(ang-14)); sy=K[1]+80*math.sin(math.radians(ang-14))
    cx=K[0]+215*math.cos(sa); cy=K[1]+185*math.sin(sa)
    ex=x-46*math.cos(a); ey=y-44*math.sin(a)
    o.append('<path d="M%.1f %.1f Q%.1f %.1f %.1f %.1f" fill="none" stroke="#D7F04A" stroke-opacity=".25" stroke-width="6" stroke-linecap="round"/>'%(sx,sy,cx,cy,ex,ey))
    o.append('<path d="M%.1f %.1f Q%.1f %.1f %.1f %.1f" fill="none" stroke="#D7F04A" stroke-width="1.8" class="flow"/>'%(sx,sy,cx,cy,ex,ey))
# stream enters from the left
SY=K[1]; SX0=NX+22
o.append('<rect x="%d" y="%d" width="98" height="104" rx="16" fill="#17190F" stroke="#5B6624"/>'%(SX0,SY-52))
o.append('<text x="%d" y="%d" %s font-size="9.5" letter-spacing="1.2" fill="#A2A6B0">YOUR STREAM</text>'%(SX0+12,SY-30,MONO))
for i,(k,l) in enumerate([('cam','Camera'),('mon','Screen'),('trade','Trades')]):
    yy=SY-8+i*22; o.append(icon(k,SX0+20,yy,14)); o.append('<text x="%d" y="%d" %s font-size="11" fill="#D5D7DC">%s</text>'%(SX0+32,yy+4,SANS,l))
o.append('<path d="M%d %d H%d" stroke="#D7F04A" stroke-width="2.5"/><path d="M%d %d l-9 -6 v12z" fill="#D7F04A"/>'%(SX0+98,SY,K[0]-84-8,K[0]-84,SY))
# ring 1: jobs
jobs=[('dir','Directs'),('story','Overlays'),('score','Leaderboard'),('copy','Copy desk'),('pay','Payouts'),('clip','Clips'),
      ('spon','Sponsors'),('brk','Brackets'),('eye','Spectators'),('id','Sign-in'),('rec','Records'),('fmt','Formats')]
for i,(k,l) in enumerate(jobs):
    a=math.radians(-90+15+i*30); x=K[0]+R*math.cos(a); y=K[1]+R*math.sin(a)
    o.append('<circle cx="%.1f" cy="%.1f" r="16" fill="#17190F" stroke="#6F7D2A"/>'%(x,y)); o.append(icon(k,x,y,15))
    lx=K[0]+(R+30)*math.cos(a); ly=K[1]+(R+30)*math.sin(a)+3
    o.append('<text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="8.5" letter-spacing=".4" fill="#A2A6B0">%s</text>'%(lx,ly,MONO,l.upper()))
o.append('<circle cx="%d" cy="%d" r="80" fill="#0B0C0E" stroke="#D7F04A" stroke-width="2"/>'%K)
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="9.5" letter-spacing="1.4" fill="#D7F04A">THE RECORD</text>'%(K[0],K[1]-40,MONO))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="58" font-weight="700" letter-spacing="-2" fill="#D7F04A">47</text>'%(K[0],K[1]+18,DISP))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="11" fill="#F3F3EE">graphics can air</text>'%(K[0],K[1]+38,SANS))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="9" fill="#A2A6B0">12 jobs done for you</text>'%(K[0],K[1]+53,MONO))
# output nodes
def media(kind,x,y):
    r=[]
    if kind in('full','recap'):
        u=u_full if kind=='full' else u_recap; r.append(frame(u,x-60,y-34,120,68)); r.append(play(x,y))
        if kind=='full': r.append('<rect x="%d" y="%d" width="36" height="14" rx="3" fill="#0B0C0E"/><text x="%d" y="%d" %s font-size="9" fill="#F3F3EE">1080p</text>'%(x+18,y+16,x+22,y+26,MONO))
    elif kind=='clips':
        fr=[(9/16,21,37,'9:16'),(1,28,28,'1:1'),(4/5,25,31,'4:5'),(16/9,42,24,'16:9'),(1,24,24,'WATCH')]
        tw=sum(f[1] for f in fr)+4*4; xx=x-tw/2
        for ar,w,h,nm in fr:
            s_=src if ar!=16/9 else 'ovshots/L4_results.png'
            u=img(s_,w=100,crop=cropar(s_,ar,.5)); r.append(frame(u,xx,y+12-h,w,h,4 if nm!='WATCH' else 7)); r.append('<text x="%.1f" y="%d" text-anchor="middle" %s font-size="7.5" fill="#8B8F98">%s</text>'%(xx+w/2,y+24,MONO,nm)); xx+=w+4
    elif kind=='thumb':
        r.append(frame(u_th,x-75,y-24,72,41)); r.append(frame(u_th,x+3,y-24,72,41))
        r.append('<rect x="%d" y="%d" width="15" height="12" rx="3" fill="#D7F04A"/><text x="%d" y="%d" %s font-size="8.5" font-weight="700" fill="#0B0C0E">A</text>'%(x-71,y-20,x-67,y-11,MONO))
        r.append('<rect x="%d" y="%d" width="15" height="12" rx="3" fill="#4FD6C8"/><text x="%d" y="%d" %s font-size="8.5" font-weight="700" fill="#0B0C0E">B</text>'%(x+7,y-20,x+11,y-11,MONO))
    elif kind=='copy':
        r.append('<rect x="%d" y="%d" width="150" height="34" rx="17" fill="#D7F04A"/>'%(x-75,y-17)); r.append(icon('copy',x-58,y,14,'#0B0C0E'))
        r.append('<text x="%d" y="%d" %s font-size="11" font-weight="700" fill="#0B0C0E">Copy @maya</text><text x="%d" y="%d" %s font-size="8.5" fill="#2A2D10">same price · from $10</text>'%(x-45,y-2,SANS,x-45,y+10,MONO))
    elif kind=='pass':
        r.append(frame(u_pass,x-75,y-27,150,54,5))
    return ''.join(r)
for n,((ang,cnt,name,sub,kind),(x,y)) in enumerate(zip(outs,pos)):
    my=y-20
    o.append(media(kind,x,my))
    o.append('<circle cx="%.1f" cy="%.1f" r="11" fill="#D7F04A"/><text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="11" font-weight="700" fill="#0B0C0E">%d</text>'%(x-82,my-30,x-82,my-26,MONO,n+1))
    o.append('<text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="12.5" font-weight="600" fill="#F3F3EE"><tspan %s font-size="15" font-weight="700" fill="#D7F04A">%s</tspan>  %s</text>'%(x,my+50,SANS,MONO,cnt,E(name)))
    o.append('<text x="%.1f" y="%.1f" text-anchor="middle" %s font-size="10.5" fill="#8B8F98">%s</text>'%(x,my+65,SANS,E(sub)))
# ===== seam badge =====
SXc=OW+15
o.append('<circle cx="%d" cy="%d" r="36" fill="#D7F04A" stroke="#0B0C0E" stroke-width="5"/>'%(SXc,H/2-240))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="17" font-weight="700" fill="#0B0C0E">67×</text><text x="%d" y="%d" text-anchor="middle" %s font-size="9" font-weight="700" letter-spacing="1" fill="#0B0C0E">LESS</text>'%(SXc,H/2-238,DISP,SXc,H/2-224,MONO))
o.append('</svg>')
open(os.path.join(D,'funnel.svg'),'w').write(''.join(o)); print(len(''.join(o)))
