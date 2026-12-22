"""航空写真（検証用に取得したもの）からコース内の樹木の位置を拾う → data/trees_photo.json。写真そのものは成果物に含めない"""
import json,numpy as np,shapely
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter,maximum_filter
from geo import *
z,x0,y0=json.load(open('build/photo.json')); im=Image.open('build/photo.png'); a=np.asarray(im).astype(float); n=2**z*256
R=json.load(open('data/osm.json'))['rows']; P=lambda w:shapely.transform(shapely.from_wkt(w),lambda c:np.stack(fwd(c[:,0],c[:,1]),-1))
course=next(P(r['wkt']) for r in R if r['name']=='箱根園ゴルフ場' and r['cls']=='golf_course').buffer(4)
av=shapely.union_all([shapely.make_valid(P(r['wkt'])).buffer({'fairway':1,'green':4,'tee':3,'bunker':3}[r['cls']]) for r in R if r['theme']=='land_use' and r['cls'] in('fairway','green','tee','bunker')]
  +[P(r['wkt']).buffer(2.4) for r in R if r['theme']=='segment'])
L=a@[.3,.59,.11]; dark=np.clip((108-gaussian_filter(L,.7))/45,0,None); s=gaussian_filter(dark,1.1)
pk=(s==maximum_filter(s,size=6))&(s>.34); i,j=np.nonzero(pk)
lo=(j+.5+x0*256)/n*360-180; la=np.degrees(np.arctan(np.sinh(np.pi*(1-2*(i+.5+y0*256)/n)))); x,y=fwd(lo,la)
k=shapely.contains_xy(course,x,y)&~shapely.contains_xy(av,x,y); i,j,x,y=i[k],j[k],x[k],y[k]
keepi=[]; order=np.argsort(-s[i,j])          # 4.5m以内の重複は濃い方だけ残す
for q in order:
    if all((x[q]-x[r])**2+(y[q]-y[r])**2>20 for r in keepi): keepi.append(q)
keepi=np.sort(keepi); i,j,x,y=i[keepi],j[keepi],x[keepi],y[keepi]; s=np.minimum(s,1); dark=np.minimum(dark,1)
den=gaussian_filter(dark,9)[i,j]; h=np.clip(5+6*s[i,j]+3*den,5,13)          # 高さは暗さの広がりからの目安
rg=gaussian_filter(a[...,0],2)[i,j]/gaussian_filter(a[...,1],2)[i,j]; con=(rg<np.quantile(rg,.6)).astype(int)                                        # 赤みの少ない暗部を針葉樹とみなす（目安）
json.dump([[round(float(v),2) for v in(p,q,r)]+[int(c)] for p,q,r,c in zip(x,y,h,con)],open('data/trees_photo.json','w')); print('検出',len(x),'針葉樹',int(con.sum()))
D=ImageDraw.Draw(im); [D.ellipse([q-3,p-3,q+3,p+3],outline='magenta',width=2) for p,q in zip(i,j)]; im.save('build/trees_check.png')
