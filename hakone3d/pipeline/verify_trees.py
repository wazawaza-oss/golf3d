"""木の置き場所の検査（build/trees.json と元のOSMの形）。区域の中・余白の中に枝先が入る木が1本でもあれば失敗。結果 → 画面"""
import json,sys,numpy as np,shapely
from collections import Counter
from geo import *
R=json.load(open('data/osm.json'))['rows']; P=lambda r:shapely.make_valid(shapely.transform(shapely.from_wkt(r['wkt']),lambda c:np.stack(fwd(c[:,0],c[:,1]),-1)))
A={c:shapely.union_all([P(r) for r in R if r['cls']==c and (r['theme'] in('land_use','water'))]) for c in('fairway','green','tee','bunker','pond','golf_course')}
near=A['golf_course'].buffer(60); A['path']=shapely.union_all([g.buffer(1.2,cap_style='flat') for g in(P(r) for r in R if r['theme']=='segment' and r['cls'] in('track','path','service','footway')) if g.intersects(A['golf_course'].buffer(12))])
wood=shapely.union_all([g for g in(P(r) for r in R if r['cls'] in('wood','forest','scrub')) if 'Poly' in g.geom_type])
T=[t for t in json.load(open(sys.argv[1] if len(sys.argv)>1 else 'build/trees.json'))]; bad=[]; n=Counter(); m={}
for x,y,z,h,s,c in T:
    q=shapely.Point(x,y); 
    if not near.contains(q): continue
    n['コース60m以内']+=1; r=h*(.27 if c else .43)
    for k in('fairway','green','tee','bunker','pond','path'):
        d=A[k].distance(q)
        if d<=0: n['中:'+k+(' 確認済み' if s==4 else '')]+=1
        if s!=4:
            lim=3 if k in('pond','path') else r+3; m[k]=min(m.get(k,99),d-(0 if k in('pond','path') else r))
            if d<lim-.05: bad.append((k,round(x),round(y),s,round(d,1)))
        elif k in('green','tee','bunker','pond','path') and d<1-.05: bad.append((k,'確認済み',round(x),round(y),round(d,1)))
    if s!=4 and not wood.contains(q): bad.append(('林の外',round(x),round(y),s))
print(dict(n)); print('枝先（道・池は幹）からのいちばん近い距離[m]',{k:round(v,1) for k,v in m.items()}); print('違反',len(bad),bad[:8]); sys.exit(bool(bad))
