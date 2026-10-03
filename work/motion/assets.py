import json,base64,io
import numpy as np
from PIL import Image
T='/root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-'
BG=np.array([11,12,14],dtype=np.float32)
def c2a(fn):
    im=np.asarray(Image.open(T+fn+'.png').convert('RGB')).astype(np.float32)
    up=np.where(im>BG,(im-BG)/(255-BG),(BG-im)/np.maximum(BG,1))
    a=np.clip(up.max(axis=2),0,1)
    a=np.where(a<0.02,0,a)
    safe=np.maximum(a,1e-6)[...,None]
    col=np.clip((im-BG)/safe+BG,0,255)
    out=np.dstack([col,a*255]).astype(np.uint8)
    b=io.BytesIO(); Image.fromarray(out,'RGBA').save(b,'WEBP',quality=88,method=6); return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def bg(fn):
    b=io.BytesIO(); Image.open(T+fn+'.png').convert('RGB').save(b,'WEBP',quality=82,method=6); return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
EN=[0.16,1,0.3,1]; EX=[0.7,0,0.84,0]; PU=[0.34,1.56,0.64,1]; ST=[0.2,0,0,1]; QK=[0.34,1.3,0.64,1]; LIN=[0,0,1,1]; FALL=[0.25,0.46,0.45,0.94]
H='hold'
def L(img,place,tr,clip=None,origin=None,css=None): return dict(img=img,p=place,tr=tr,clip=clip,o=origin,css=css)
alertTr={'o':[[0.1,0],[0.5,1,EN]],'y':[[0.1,-40],[0.52,0,PU]]}
def morph(dx,dy,s): return {'x':[[0.6,0],[1.24,dx,ST]],'y':[[0.6,0],[1.24,dy,ST]],'s':[[0.6,1],[1.24,s,ST]]}
S=[
 dict(id='m1',w=1920,h=1080,dur=2.6,bg=bg('1790973739634-u2nt2e'),title='M1 · Lead change: Quad morphs to Spotlight',
  layers=[L(c2a('1790973762676-6fn03f'),[64,218,430,645],morph(25,-0.5,1.1163)),
          L(c2a('1790973761480-wv2nr9'),[518,218,430,645],morph(115,81.5,0.8)),
          L(c2a('1790973764705-9lx2e6'),[972,218,430,645],morph(29,81.5,0.8)),
          L(c2a('1790973765993-jrg93o'),[1426,218,430,645],morph(-57,81.5,0.8)),
          L(c2a('1790973819992-c8kclw'),[576,180,1280,160],{'o':[[1.0,0],[1.42,1,EN]],'y':[[1.0,-16],[1.42,0,EN]]}),
          L(c2a('1790973759980-kxjes2'),[688,36,880,120],alertTr,clip=[688,36,880,120])],
  cues=[[0.1,'S4']]),
 dict(id='m2',w=1920,h=1080,dur=2.2,bg=bg('1790973742072-uy89oi'),title='M2 · Tapped out: the tile changes state in place',
  layers=[L(None,[1426,218,430,563],{'o':[[0.3,0],[0.94,1,ST]]},css='background:rgba(11,12,14,.72)'),
          L(c2a('1790973819980-qqttc9'),[1447,432,388,135],{'o':[[0.62,0],[0.92,1,EN]],'s':[[0.62,0.92],[1.0,1,QK]]},clip=[1426,218,430,645]),
          L(c2a('1790973822017-qhqb8m'),[1442,234,179,35],{'o':[[0.62,0],[0.7,1,EN]],'s':[[0.62,0.8],[0.8,1,PU]]}),
          L(c2a('1790973819601-35oqqy'),[688,36,880,120],alertTr,clip=[688,36,880,120])],
  cues=[[0.1,'S7']]),
 dict(id='m3',w=1920,h=1080,dur=4.6,bg=bg('1790973743229-tzjgkv'),title='M3 · The bell: 3 · 2 · 1 · TRADE',
  layers=[L(c2a(f),[600,180,720,720],{'o':[[0,0],[s,1,H],[e,0,H]],'s':[[s,1.2],[s+0.18,1,PU]]},clip=[600,180,720,720]) for f,s,e in [('1790973823861-znet17',0.2,1.2),('1790973851247-ekf3lu',1.2,2.2),('1790973852951-1efkwr',2.2,3.2)]]+
         [L(c2a('1790973904596-ww0fcr'),[600,180,720,720],{'o':[[0,0],[3.2,1,H],[4.0,1],[4.24,0,EX]],'s':[[3.2,1.2],[3.38,1,PU],[4.0,1],[4.24,1.06,EX]]},clip=[600,180,720,720])],
  cues=[[0.2,'S2a'],[1.2,'S2b'],[2.2,'S2c'],[3.2,'S2go']]),
 dict(id='m4',w=1920,h=1080,dur=2.4,bg=bg('1790973746151-ledt10'),title='M4 · The bell: standings reveal row by row',
  layers=[L(c2a('1790973856447-vt6550'),[73,276,372,528],{'o':[[0.15,0],[0.57,1,EN]],'s':[[0.15,0.94],[0.57,1,EN]]},clip=[64,180,1280,720],origin=[186,264]),
          L(c2a('1790973864751-p4d34c'),[451,318,598,70],{'o':[[0.3,0],[0.72,1,EN]],'y':[[0.3,8],[0.72,0,EN]]},clip=[64,180,1280,720])]+
         [L(c2a(f),[454,y,827,69],{'o':[[s,0],[s+0.42,1,EN]],'x':[[s,-24],[s+0.42,0,EN]]},clip=[64,180,1280,720]) for f,y,s in [('1790973858448-1igltj',431,0.6),('1790973859377-bmr7zk',512,0.69),('1790973861434-az3nx2',593,0.78),('1790973902817-ymny4w',674,0.87)]],
  cues=[[0.15,'S1s'],[0.6,'S11t'],[0.69,'S11t'],[0.78,'S11o'],[0.87,'S11o']]),
 dict(id='m5',w=1920,h=1080,dur=3.6,bg=bg('1790973746333-cq7zck'),title='M5 · Champion: the belt goes to the winner',
  layers=[L(c2a('1790973888421-bm3f0y'),[180,0,1560,1080],{'o':[[0,0],[0.9,1,EN]],'s':[[0,0.6],[0.9,1,EN]]},origin=[780,340]),
          L(c2a('1790973897209-no0ny1'),[78,109,1759,869],{'o':[[0.7,0],[0.8,1,LIN]],'x':[[0.7,-40],[2.3,0,ST]],'y':[[0.7,-520],[2.3,0,FALL]]}),
          L(c2a('1790973899311-lvxwq7'),[28,32,1789,1008],{'o':[[0.85,0],[0.95,1,LIN]],'y':[[0.85,-600],[2.45,0,FALL]]}),
          L(c2a('1790973900655-pd9ksv'),[39,2,1798,1064],{'o':[[1.0,0],[1.1,1,LIN]],'x':[[1.0,40],[2.6,0,ST]],'y':[[1.0,-680],[2.6,0,FALL]]}),
          L(c2a('1790973888295-tn580g'),[795,90,330,330],{'o':[[0.25,0],[0.5,1,EN]],'s':[[0.25,0.4],[0.85,1,PU]],'r':[[0.25,-14],[0.85,0,EN]]}),
          L(c2a('1790973888150-ag2efu'),[766,479,387,18],{'o':[[0.8,0],[1.22,1,EN]],'y':[[0.8,24],[1.22,0,EN]]}),
          L(c2a('1790973888294-j32jto'),[348,526,1228,117],{'o':[[0.89,0],[1.31,1,EN]],'y':[[0.89,24],[1.31,0,EN]]}),
          L(c2a('1790973888333-q4j6mj'),[692,698,538,60],{'o':[[0.98,0],[1.4,1,EN]],'y':[[0.98,24],[1.4,0,EN]]}),
          L(c2a('1790973890426-xgao9j'),[639,820,642,66],{'o':[[1.2,0],[1.62,1,EN]],'y':[[1.2,24],[1.62,0,EN]]})],
  cues=[[0.0,'S12']]),
 dict(id='m6',w=640,h=160,dur=1.8,bg=bg('1790973747267-pgz6ps'),title='M6 · Scorebug: a rank swap (silent by design)',
  layers=[L(c2a('1790973866392-0ivpzd'),[312,50,192,24],{'y':[[0.4,0],[1.04,32,ST]],'o':[[0.4,1],[0.72,0.3,ST],[1.04,1,ST]]}),
          L(c2a('1790973867841-ptt9mm'),[312,82,192,24],{'y':[[0.4,0],[1.04,-32,ST]],'s':[[0.4,1],[0.72,1.02,ST],[1.04,1,ST]]})],
  cues=[]),
]
d=json.dumps(S,separators=(',',':'))
open('studies.json','w').write(d); print(len(d)//1024,'KB')
