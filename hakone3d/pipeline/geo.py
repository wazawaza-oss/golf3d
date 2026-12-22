"""座標系と標高関数（共通）。x=東[m], y=北[m], z=標高[m]"""
import os,numpy as np
from pyproj import Transformer
from scipy.ndimage import map_coordinates,gaussian_filter
LAT0,LON0=35.2112,139.0207
P=Transformer.from_crs(4326,f'+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +ellps=GRS80 +units=m',always_xy=True)
fwd=lambda lo,la:P.transform(lo,la)
inv=lambda x,y:P.transform(x,y,direction='INVERSE')
class Merc:
    def __init__(s,f,smooth=0):
        d=np.load(f); s.h=d['h'].astype(float); s.z=int(d['z']); s.x0=int(d['x0']); s.y0=int(d['y0'])
        s.nan=np.isnan(s.h); 
        if smooth: s.h=gaussian_filter(s.h,smooth)
    def ij(s,lo,la):
        n=2**s.z*256
        return ((1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n-s.y0*256-.5, (lo+180)/360*n-s.x0*256-.5)
    def __call__(s,lo,la,order=1): return map_coordinates(s.h,s.ij(lo,la),order=order,mode='nearest')
class Geo:
    def __init__(s,f):
        d=np.load(f); s.h=d['h'].astype(float); s.t=[float(d[k]) for k in 'aecf']
    def __call__(s,lo,la,order=3):
        a,e,c,f=s.t; return map_coordinates(s.h,((la-f)/e-.5,(lo-c)/a-.5),order=order,mode='nearest')
FAR=Merc('data/dem/far12.npz'); FAR9=Merc('data/dem/far9.npz')
SRC=os.environ.get('DEM') or ('gsi' if os.path.exists('data/dem/gsi5a.npz') else 'copernicus')
if SRC=='gsi':
    A=Merc('data/dem/gsi5a.npz'); B=Merc('data/dem/gsi10b.npz')
    # 欠測は DEM10B で補う（補った割合は build_geo が記録）
    ii,jj=np.nonzero(A.nan)
    if len(ii):
        n=2**A.z*256; lo=(jj+.5+A.x0*256)/n*360-180; la=np.degrees(np.arctan(np.sinh(np.pi*(1-2*(ii+.5+A.y0*256)/n))))
        A.h[ii,jj]=B(lo,la)
    NEAR=lambda lo,la:A(lo,la,order=1)
else: NEAR=Geo('data/dem/cop30.npz')
R0,R1=1050.,1300.   # この半径の間で近景標高→遠景標高へなめらかにつなぐ
def H(x,y):
    sc=np.ndim(x)==0; x=np.atleast_1d(np.asarray(x,float)); y=np.atleast_1d(np.asarray(y,float)); lo,la=inv(x,y); r=np.hypot(x,y)
    w=np.clip((r-R0)/(R1-R0),0,1); w=w*w*(3-2*w)
    v=NEAR(lo,la)*(1-w)+FAR(lo,la)*w; return v[0] if sc else v
def normals(x,y,d=3.):
    gx=(H(x+d,y)-H(x-d,y))/(2*d); gy=(H(x,y+d)-H(x,y-d))/(2*d)
    n=np.stack([-gx,-gy,np.ones_like(gx)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
