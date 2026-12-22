"""標高の取得。使い方: fetch_dem.py far|copernicus|gsi
 far        : 遠景の山並み（Terrain Tiles / AWS Open Data, SRTMほか）
 copernicus : コース周辺の【仮】標高 GLO-30（約30m・樹冠を含む）
 gsi        : コース周辺の本番標高 地理院 DEM5A（欠けは DEM10B で補う）"""
import sys,os,math,io,urllib.request
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
os.makedirs('data/dem',exist_ok=True)
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'dem-fetch'}),timeout=25).read()
        except urllib.error.HTTPError as e:
            if e.code==404: return None
            if k==2: raise
        except Exception:
            if k==2: raise
def mosaic(url,z,lon0,lat0,lon1,lat1,dec,out,workers=6):
    fx=lambda lo:(lo+180)/360*2**z
    fy=lambda la:(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**z
    x0,x1,y0,y1=int(fx(lon0)),int(fx(lon1)),int(fy(lat1)),int(fy(lat0))
    A=np.full(((y1-y0+1)*256,(x1-x0+1)*256),np.nan,np.float32); miss=[]
    def one(t):
        b=get(url.format(z=z,x=t[0],y=t[1]))
        if b is None: miss.append(t); return
        a=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.int64)
        A[(t[1]-y0)*256:(t[1]-y0+1)*256,(t[0]-x0)*256:(t[0]-x0+1)*256]=dec(a)
    with ThreadPoolExecutor(workers) as ex: list(ex.map(one,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
    np.savez_compressed(out,h=A,z=z,x0=x0,y0=y0); print(out,A.shape,'欠けタイル',len(miss),'NaN率',round(float(np.isnan(A).mean()),4))
ter=lambda a:a[...,0]*256+a[...,1]+a[...,2]/256-32768
def gsi(a):
    v=a[...,0]*65536+a[...,1]*256+a[...,2]
    return np.where(v==2**23,np.nan,np.where(v<2**23,v,v-2**24)*0.01)
m=sys.argv[1]
if m=='far':
    T='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
    mosaic(T,12,138.86,35.08,139.18,35.35,ter,'data/dem/far12.npz')
    mosaic(T,9,138.0,34.6,140.0,36.0,ter,'data/dem/far9.npz')
elif m=='copernicus':
    import rasterio
    from rasterio.windows import from_bounds
    p='data/dem/cop30.tif'
    if not os.path.exists(p): open(p,'wb').write(get('https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N35_00_E139_00_DEM/Copernicus_DSM_COG_10_N35_00_E139_00_DEM.tif'))
    with rasterio.open(p) as r:
        w=from_bounds(139.0,35.19,139.05,35.24,r.transform).round_offsets().round_lengths(); a=r.read(1,window=w); t=r.window_transform(w)
        np.savez_compressed('data/dem/cop30.npz',h=a,a=t.a,e=t.e,c=t.c,f=t.f); print('cop30',a.shape,a.min(),a.max(),t.a)
elif m=='gsi':
    B=(139.004,35.198,139.039,35.226)
    mosaic('https://cyberjapandata.gsi.go.jp/xyz/dem5a_png/{z}/{x}/{y}.png',15,*B,gsi,'data/dem/gsi5a.npz',2)
    mosaic('https://cyberjapandata.gsi.go.jp/xyz/dem_png/{z}/{x}/{y}.png',14,*B,gsi,'data/dem/gsi10b.npz',2)
