"""入道雲（自作の球の重ね合わせ＋ゆらぎ。写真や既存作品は使わない）→ dist/common/clouds.webp"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,map_coordinates
w,h=2048,512; rng=np.random.default_rng(11)
Z=np.full((h,w),-1e9); N=np.zeros((h,w,3)); G=np.zeros((h,w)); A=np.zeros((h,w))
def ball(x,y,r,z,g):
    y0,y1=max(0,int(y-r)),min(h,int(y+r)+2)
    if y1<=y0: return
    X,Y=np.meshgrid(np.arange(int(x-r),int(x+r)+2),np.arange(y0,y1)); dx,dy=(X-x)/r,(Y-y)/r; q=1-dx*dx-dy*dy; nz=np.sqrt(np.maximum(q,0)); xi=X%w
    m=(q>0)&(z+nz*r>Z[Y,xi]); a,b=Y[m],xi[m]
    Z[a,b]=(z+nz*r)[m]; N[a,b]=np.stack([dx,dy,nz],-1)[m]; G[a,b]=g; A[a,b]=1
def tower(cx,base,wd,ht):
    for i in range(int(34*wd/100)+14):       # 大きな塊 → 表面に中・小の塊を重ねる
        t=rng.random()**.85; half=wd*(1-.5*t)*(1 if t<.75 else 1.1)*.5
        x=cx+rng.uniform(-1,1)*half; k=abs(x-cx)/half; y=base-ht*t*(1-.3*k*k); r=wd*.19*(1.1-.4*t)*rng.uniform(.75,1.1)
        g=lambda yy,xx:np.clip((base-yy)/ht,0,1)*.75-.28*np.clip((xx-cx)/wd,-1,1)   # 雲全体の明暗（上と左が明るい）
        ball(x,y,r,-k*40,g(y,x))
        for _ in range(9):
            a=rng.uniform(-np.pi*1.05,.05); x2,y2,r2=x+np.cos(a)*r*.82,y+np.sin(a)*r*.82,r*rng.uniform(.3,.52); ball(x2,y2,r2,-k*40+r*.3,g(y2,x2))
            for _ in range(5):
                b=a+rng.uniform(-1.1,1.1); x3,y3,r3=x2+np.cos(b)*r2*.85,y2+np.sin(b)*r2*.85,r2*rng.uniform(.3,.5); ball(x3,y3,r3,-k*40+r*.4,g(y3,x3))
for cx,wd,ht in((190,190,235),(430,130,80),(700,150,130),(965,240,300),(1235,140,75),(1440,170,170),(1665,215,255),(1905,140,110)): tower(cx,450,wd,ht)
for i in range(60): ball(rng.uniform(0,w),rng.uniform(446,462),rng.uniform(10,26),-300,.05)
g1=lambda a,s:gaussian_filter(a,s,mode=('nearest','wrap'))
m=g1(A,3)+1e-3; n=np.dstack([g1(N[...,i]*A,3)/m for i in range(3)])
L=np.array([-.5,-.68,.53]); l=n@L; big=g1(G*A,9)/(g1(A,9)+1e-3)
s=.42*l+.95*big+.12
ny=g1(rng.normal(size=(h,w)),5); s+=ny/ny.std()*.02
st=lambda e,wd:np.clip((s-e)/wd+.5,0,1)       # 3段のやわらかい塗り分け
c=np.array([143,178,216.])[None,None]+st(.34,.12)[...,None]*np.array([52,42,24.])+st(.62,.10)[...,None]*np.array([58,33,12.])
d=[g1(rng.normal(size=(h,w)),4) for _ in 'xy']; d=[q/q.std()*1.6 for q in d]; yy,xx=np.mgrid[0:h,0:w]
wp=lambda a:map_coordinates(a,(yy+d[0],xx+d[1]),order=1,mode='grid-wrap')
al=np.clip((g1(wp(A),1.0)-.35)/.3,0,1)*np.clip((472-yy)/70,0,1)
fill=c*A[...,None]+np.array([225,238,249])*(1-A[...,None])
im=Image.fromarray(np.dstack([np.clip(np.dstack([wp(fill[...,i]) for i in range(3)]),0,255),al*255]).astype(np.uint8),'RGBA')
im.save('dist/common/clouds.webp',quality=74,alpha_quality=75,method=6)
bg=Image.new('RGBA',im.size,(92,160,226,255)); bg.alpha_composite(im); bg.convert('RGB').save('build/clouds_preview.png')
