"""検証用：DEM5Aの欠測率（ホール別）と、地理院の航空写真にOSM形状を重ねた図 → build/photo_check.png"""
import os,sys,json,io,urllib.request,numpy as np,shapely
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw
from geo import *
C=json.load(open('dist/common/course.json')); d=np.load('data/dem/gsi5a.npz'); nan=np.isnan(d['h']); raw=Merc('data/dem/gsi5a.npz')
for n,h in C['holes'].items():
    r=shapely.LineString(h['line']).buffer(40); x0,y0,x1,y1=r.bounds; X,Y=np.meshgrid(np.arange(x0,x1,5),np.arange(y0,y1,5)); X,Y=X.ravel(),Y.ravel(); k=shapely.contains_xy(r,X,Y)
    i,j=raw.ij(*inv(X[k],Y[k])); print(n,f"{nan[np.round(i).astype(int),np.round(j).astype(int)].mean():.0%}",end=' ')
print()
z=17; n=2**z; fx=lambda lo:(lo+180)/360*n; fy=lambda la:(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n
B=(139.0138,35.2062,139.0292,35.2163); x0,x1,y0,y1=int(fx(B[0])),int(fx(B[2])),int(fy(B[3])),int(fy(B[1])); im=Image.new('RGB',((x1-x0+1)*256,(y1-y0+1)*256))
os.makedirs('data/dem/photo',exist_ok=True)
def one(t):
    f=f'data/dem/photo/{t[0]}_{t[1]}.jpg'
    if not os.path.exists(f): open(f,'wb').write(urllib.request.urlopen(f'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{t[0]}/{t[1]}.jpg',timeout=20).read())
    im.paste(Image.open(f),((t[0]-x0)*256,(t[1]-y0)*256))
with ThreadPoolExecutor(2) as ex: list(ex.map(one,[(a,b) for a in range(x0,x1+1) for b in range(y0,y1+1)]))
im.save('build/photo.png'); json.dump([z,x0,y0],open('build/photo.json','w')); D=ImageDraw.Draw(im); col=dict(fairway='yellow',green='red',tee='cyan',bunker='white')
for r in json.load(open('data/osm.json'))['rows']:
    g=shapely.from_wkt(r['wkt'])
    if r['cls'] in col and r['theme']=='land_use': D.line([((fx(a)-x0)*256,(fy(b)-y0)*256) for a,b in g.exterior.coords],fill=col[r['cls']],width=3)
    if r['theme']=='segment' and r['cls']=='track' and g.geom_type=='LineString': D.line([((fx(a)-x0)*256,(fy(b)-y0)*256) for a,b in g.coords],fill='orange',width=2)
for m,h in C['holes'].items(): g=h['greens'][0]['ll']; D.text(((fx(g[0])-x0)*256+18,(fy(g[1])-y0)*256-20),m,fill='red',font_size=38)
print(im.size); im.thumbnail((2000,2000)); im.save('build/photo_check.png')
