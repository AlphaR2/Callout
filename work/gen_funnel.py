import io, base64, math, os
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__))
def img(path, box=None, w=320, crop=None, q=80):
    im=Image.open(os.path.join(D,path)).convert('RGB')
    if crop: im=im.crop(crop)
    h=round(im.height*w/im.width); im=im.resize((w,h),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,'JPEG',quality=q,optimize=True); return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
def cropar(path, ar, cx=.5):
    im=Image.open(os.path.join(D,path)); W,H=im.size; W-=12; H-=12
    if W/H>ar: nw=H*ar; x=6+(W-nw)*cx; return (int(x),6,int(x+nw),6+H)
    nh=W/ar; return (6,int(6+(H-nh)/2),6+W,int(6+(H-nh)/2+nh))
E=lambda s: s.replace('&','&amp;')
I={'dir':'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4M7 9l3 2-3 2"/>',
 'story':'<path d="M4 18h16M6 14l4-4 3 3 5-6"/><circle cx="18" cy="7" r="1.5"/>',
 'fmt':'<rect x="3" y="4" width="8" height="7" rx="1.5"/><rect x="13" y="4" width="8" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/>',
 'copy':'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 'pay':'<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.5-2.6-1.5M12 6.5V8M12 16v1.5"/>',
 'clip':'<path d="M6 4v16M18 4v16M6 8h12M6 16h12M10 4v4M14 16v4"/>',
 'spon':'<path d="M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7z"/><path d="M9 12l2 2 4-4"/>',
 'score':'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 'brk':'<path d="M3 5h5v4h5M3 19h5v-4h5M13 9v6h8"/>',
 'eye':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 'id':'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h4"/>',
 'rec':'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="#D7F04A"/>',
 'cam':'<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3z"/>',
 'mon':'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/>',
 'trade':'<path d="M4 16l5-5 4 4 7-8"/><path d="M15 7h5v5"/>'}
def icon(k,x,y,s=22,col='#D7F04A'):
    return '<g transform="translate(%.1f %.1f) scale(%.3f)" fill="none" stroke="%s" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">%s</g>'%(x-s/2,y-s/2,s/24,col,I[k])
MONO="font-family=\"'Geist Mono', ui-monospace, monospace\""
SANS='font-family="Geist, system-ui, sans-serif"'
DISP='font-family="Unbounded, \'Arial Black\', sans-serif"'
o=[]
W,H=1200,1010
o.append('<svg viewBox="0 0 %d %d" width="%d" height="%d" role="img" aria-label="The old way: your stream runs through 8 tools, 2 hires and 3 middlemen for about $6,657 a month. The EarnDuel way: your stream runs through one record with 47 graphics and 12 automated jobs, and comes out as a full video, a recap reel, about 50 clips in 5 formats, thumbnails, copy badges and invites." style="display:block">'%(W,H,W,H))
# ---- OLD PANEL
o.append('<rect x="0.5" y="0.5" width="1199" height="359" rx="22" fill="#101113" stroke="#23252A"/>')
o.append('<text x="28" y="40" %s font-size="12" letter-spacing="1.6" fill="#F0445A">THE OLD WAY</text>'%MONO)
o.append('<text x="28" y="64" %s font-size="15" fill="#8B8F98">Your stream goes through a stack you run by hand.</text>'%SANS)
S=(110,205)
tools=[('StreamYard','$40',320,108),('Restream','$34',480,92),('Streamlabs','$22',640,116),('OpusClip','$27',800,96),
 ('TradingView','$45',300,196),('Descript','$30',460,212),('Canva + A/B','$51',620,190),('Discord','$18',780,214),
 ('Clip editor','$1,650',290,296),('Producer','$3,800',430,280),('Clip market','$384',570,304),('Membership','$158',710,284),('Sponsor agency','$400',860,302)]
import random; random.seed(7)
P=[(t[2],t[3]) for t in tools]
lines=[]
for i in range(len(P)):
    for j in random.sample(range(len(P)),3):
        if j!=i: lines.append((P[i],P[j]))
for (a,b) in lines:
    o.append('<path d="M%d %d Q%d %d %d %d" fill="none" stroke="#3A3D44" stroke-width="1" opacity=".75"/>'%(a[0],a[1],(a[0]+b[0])/2+random.randint(-40,40),(a[1]+b[1])/2+random.randint(-50,50),b[0],b[1]))
for p in [P[0],P[4],P[5],P[1],P[8]]:
    o.append('<path d="M%d %d C%d %d %d %d %d %d" fill="none" stroke="#6B707B" stroke-width="1.3" stroke-dasharray="4 4"/>'%(S[0]+60,S[1],S[0]+120,S[1],p[0]-80,p[1],p[0]-62,p[1]))
for p in [P[3],P[7],P[12],P[10],P[2]]:
    o.append('<path d="M%d %d C%d %d %d %d %d %d" fill="none" stroke="#F0445A" stroke-width="1.2" stroke-dasharray="3 5" opacity=".7"/>'%(p[0]+64,p[1],p[0]+120,p[1],940,210,968,210))
for n,c,x,y in tools:
    hot = c in ('$1,650','$3,800')
    o.append('<g><rect x="%d" y="%d" width="128" height="40" rx="10" fill="#17181C" stroke="%s"/><text x="%d" y="%d" %s font-size="12.5" font-weight="600" fill="#D5D7DC">%s</text><text x="%d" y="%d" %s font-size="11" fill="%s">%s / mo</text></g>'%(x-64,y-20,'#5A2A32' if hot else '#2A2D33',x-54,y-3,SANS,E(n),x-54,y+12,MONO,'#F0AE3C' if hot else '#8B8F98',c))
# stream node old
o.append('<rect x="%d" y="%d" width="130" height="64" rx="14" fill="#17181C" stroke="#3A3D44"/>'%(S[0]-80,S[1]-32))
o.append(icon('cam',S[0]-54,S[1],22,'#A2A6B0'))
o.append('<text x="%d" y="%d" %s font-size="14" font-weight="700" fill="#F3F3EE">Your</text><text x="%d" y="%d" %s font-size="14" font-weight="700" fill="#F3F3EE">stream</text>'%(S[0]-34,S[1]-3,SANS,S[0]-34,S[1]+14,SANS))
# old output
o.append('<rect x="968" y="120" width="204" height="200" rx="16" fill="#17181C" stroke="#2A2D33" stroke-dasharray="5 5"/>')
o.append('<rect x="990" y="140" width="160" height="90" rx="8" fill="#1F2025"/><text x="1070" y="194" text-anchor="middle" %s font-size="30" font-weight="700" fill="#3A3D44">?</text>'%DISP)
o.append('<text x="990" y="252" %s font-size="12.5" fill="#A2A6B0">One edited video, when</text><text x="990" y="268" %s font-size="12.5" fill="#A2A6B0">the editor delivers</text>'%(SANS,SANS))
o.append('<text x="990" y="289" %s font-size="11.5" fill="#6B707B">8 tools · 2 hires</text>'%MONO)
o.append('<text x="990" y="305" %s font-size="11.5" fill="#6B707B">3 middlemen</text>'%MONO)
o.append('<text x="1172" y="40" text-anchor="end" %s font-size="26" font-weight="700" fill="#F0445A">≈ $6,657<tspan font-size="13" fill="#8B8F98" %s> / month</tspan></text>'%(MONO,SANS))
# ---- NEW PANEL
Y0=390
o.append('<rect x="0.5" y="%.1f" width="1199" height="619" rx="22" fill="#121409" stroke="#3B4118"/>'%(Y0+.5))
o.append('<text x="28" y="%d" %s font-size="12" letter-spacing="1.6" fill="#D7F04A">THE EARNDUEL WAY</text>'%(Y0+40,MONO))
o.append('<text x="28" y="%d" %s font-size="15" fill="#A2A6B0">Your stream becomes one record. Everything runs through it.</text>'%(Y0+64,SANS))
o.append('<text x="1172" y="%d" text-anchor="end" %s font-size="26" font-weight="700" fill="#D7F04A">$99<tspan font-size="13" fill="#A2A6B0" %s> / month</tspan></text>'%(Y0+40,MONO,SANS))
C=(415,Y0+330); R=192
# stream + inputs
SX,SY=28,C[1]
o.append('<rect x="%d" y="%d" width="150" height="150" rx="18" fill="#17190F" stroke="#3B4118"/>'%(SX,SY-75))
o.append('<text x="%d" y="%d" %s font-size="15" font-weight="700" fill="#F3F3EE">Your stream</text>'%(SX+18,SY-44,SANS))
for i,(k,l) in enumerate([('cam','Camera'),('mon','Screen'),('trade','Trades')]):
    yy=SY-12+i*28
    o.append(icon(k,SX+30,yy,18)); o.append('<text x="%d" y="%d" %s font-size="12.5" fill="#D5D7DC">%s</text>'%(SX+48,yy+4,SANS,l))
o.append('<path d="M%d %d L%d %d" stroke="#D7F04A" stroke-width="3" stroke-linecap="round"/>'%(SX+150,SY,C[0]-150,C[1]))
o.append('<path d="M%d %d l-9 -6 v12 z" fill="#D7F04A"/>'%(C[0]-146,C[1]))
# ring
o.append('<circle cx="%d" cy="%d" r="%d" fill="none" stroke="#3B4118" stroke-dasharray="3 6"/>'%(C[0],C[1],R))
jobs=[('dir','Directs'),('story','Overlays'),('score','Leaderboard'),('copy','Copy desk'),('pay','Payouts'),('clip','Clips'),
      ('spon','Sponsors'),('brk','Brackets'),('eye','Spectators'),('id','Sign-in'),('rec','Records'),('fmt','Formats')]
for i,(k,l) in enumerate(jobs):
    a=math.radians(-90+15+i*30)
    if abs(math.degrees(a)%360-180)<20: pass
    x=C[0]+R*math.cos(a); y=C[1]+R*math.sin(a)
    ix=C[0]+150*math.cos(a); iy=C[1]+150*math.sin(a)
    o.append('<path d="M%.1f %.1f L%.1f %.1f" stroke="#D7F04A" stroke-width="1.2" opacity=".45"/>'%(x-26*math.cos(a),y-26*math.sin(a),ix,iy))
    o.append('<circle cx="%.1f" cy="%.1f" r="24" fill="#17190F" stroke="#5B6624"/>'%(x,y))
    o.append(icon(k,x,y,20))
    sn=math.sin(a)
    if sn>0.35: lx,ly,an=x,y+42,'middle'
    elif sn<-0.35: lx,ly,an=x,y-34,'middle'
    else: lx,ly,an=(x,y+42,'middle') if sn>0 else (x,y-34,'middle')
    o.append('<text x="%.1f" y="%.1f" text-anchor="%s" %s font-size="11" letter-spacing=".6" fill="#A2A6B0">%s</text>'%(lx,ly,an,MONO,l.upper()))
# core
o.append('<circle cx="%d" cy="%d" r="150" fill="#0B0C0E" stroke="#D7F04A" stroke-width="2"/>'%C)
o.append('<circle cx="%d" cy="%d" r="138" fill="none" stroke="#D7F04A" stroke-opacity=".25"/>'%C)
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="11" letter-spacing="1.6" fill="#D7F04A">THE RECORD</text>'%(C[0],C[1]-74,MONO))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="96" font-weight="700" letter-spacing="-4" fill="#D7F04A">47</text>'%(C[0],C[1]+26,DISP))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="14" fill="#F3F3EE">graphics that can air</text>'%(C[0],C[1]+56,SANS))
o.append('<text x="%d" y="%d" text-anchor="middle" %s font-size="12" fill="#A2A6B0">12 jobs done for you</text>'%(C[0],C[1]+78,MONO))
# trunk + branches
TX=C[0]+150; BX=700
outs_y=[Y0+118,Y0+208,Y0+298,Y0+388,Y0+478,Y0+568]
o.append('<path d="M%d %d H%d" stroke="#D7F04A" stroke-width="3"/>'%(TX,C[1],BX-40))
for yy in outs_y:
    o.append('<path d="M%d %d C%d %d %d %d %d %d" fill="none" stroke="#D7F04A" stroke-width="2" opacity=".85"/>'%(BX-40,C[1],BX+5,C[1],BX-5,yy,BX+40,yy))
    o.append('<circle cx="%d" cy="%d" r="4" fill="#D7F04A"/>'%(BX+40,yy))
OX=BX+56
def label(yy,n,l,sub):
    tx=OX+250
    return '<text x="%d" y="%d" %s font-size="20" font-weight="700" fill="#D7F04A">%s</text><text x="%d" y="%d" %s font-size="13" font-weight="600" fill="#F3F3EE">%s</text><text x="%d" y="%d" %s font-size="11" fill="#8B8F98">%s</text>'%(tx,yy-8,MONO,n,tx,yy+10,SANS,E(l),tx,yy+26,SANS,E(sub))
def frame(u,x,y,w,h,r=6):
    return '<clipPath id="fc%d_%d"><rect x="%d" y="%d" width="%d" height="%d" rx="%d"/></clipPath><image href="%s" x="%d" y="%d" width="%d" height="%d" preserveAspectRatio="xMidYMid slice" clip-path="url(#fc%d_%d)"/><rect x="%d" y="%d" width="%d" height="%d" rx="%d" fill="none" stroke="#2A2D33"/>'%(x,y,x,y,w,h,r,u,x,y,w,h,x,y,x,y,w,h,r)
def play(x,y): return '<circle cx="%d" cy="%d" r="11" fill="#0B0C0E" opacity=".8"/><path d="M%d %d l8 5 -8 5z" fill="#F3F3EE"/>'%(x,y,x-3,y-5)
u_full=img('ovshots/L4_versus.png',crop=cropar('ovshots/L4_versus.png',16/9))
u_recap=img('ovshots/L4_champion.png',crop=cropar('ovshots/L4_champion.png',16/9))
yy=outs_y[0]; o.append(frame(u_full,OX,yy-36,128,72)); o.append(play(OX+64,yy)); o.append('<rect x="%d" y="%d" width="40" height="16" rx="4" fill="#0B0C0E"/><text x="%d" y="%d" %s font-size="9.5" fill="#F3F3EE">1080p</text>'%(OX+84,yy+16,OX+89,yy+27,MONO)); o.append(label(yy,'1','Full show video','Ready at the final bell'))
yy=outs_y[1]; o.append(frame(u_recap,OX,yy-36,128,72)); o.append(play(OX+64,yy)); o.append(label(yy,'1','Recap reel','Best moments, one cut'))
yy=outs_y[2]
src='ovshots/L5_lead.png'
fr=[(9/16,30,54,'9:16'),(1,44,44,'1:1'),(4/5,38,48,'4:5'),(16/9,72,40,'16:9'),(1,36,36,'WATCH')]
x=OX
for ar,w,h,nm in fr:
    u=img(src if ar!=16/9 else 'ovshots/L4_results.png',w=160,crop=cropar(src if ar!=16/9 else 'ovshots/L4_results.png',ar,.5))
    o.append(frame(u,x,yy-h/2-6,w,h,5 if nm!='WATCH' else 11)); o.append('<text x="%.1f" y="%d" text-anchor="middle" %s font-size="9" fill="#8B8F98">%s</text>'%(x+w/2,yy+34,MONO,nm)); x+=w+6
o.append(label(yy,'~50','Ready-to-post clips','5 formats per highlight'))
yy=outs_y[3]
u_th=img('kitshots/thumb.png',w=240)
o.append(frame(u_th,OX,yy-32,108,61)); o.append(frame(u_th,OX+116,yy-32,108,61))
o.append('<rect x="%d" y="%d" width="20" height="16" rx="4" fill="#D7F04A"/><text x="%d" y="%d" %s font-size="10" font-weight="700" fill="#0B0C0E">A</text>'%(OX+6,yy-26,OX+12,yy-14,MONO))
o.append('<rect x="%d" y="%d" width="20" height="16" rx="4" fill="#4FD6C8"/><text x="%d" y="%d" %s font-size="10" font-weight="700" fill="#0B0C0E">B</text>'%(OX+122,yy-26,OX+128,yy-14,MONO))
o.append(label(yy,'A/B','Tested thumbnails','The better one wins'))
yy=outs_y[4]
o.append('<rect x="%d" y="%d" width="226" height="44" rx="22" fill="#D7F04A"/>'%(OX,yy-22))
o.append(icon('copy',OX+24,yy,18,'#0B0C0E'))
o.append('<text x="%d" y="%d" %s font-size="13" font-weight="700" fill="#0B0C0E">Copy @maya.trades</text><text x="%d" y="%d" %s font-size="10.5" fill="#2A2D10">same price · from $10</text>'%(OX+42,yy-2,SANS,OX+42,yy+13,MONO))
o.append(label(yy,'~50','Copy badges','One on every clip'))
yy=outs_y[5]
u_pass=img('kitshots/pass.png',w=480)
o.append(frame(u_pass,OX,yy-32,176,64,6)); 
o.append(label(yy,'8','Invite pieces per seat','Made when you invite'))
o.append('</svg>')
open(os.path.join(D,'funnel.svg'),'w').write(''.join(o))
print(len(''.join(o)))
