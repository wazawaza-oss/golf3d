"""配布用GLBと元のOSM座標・標高の照合 → verify/report.json。許容：平面0.10m、面積0.5%、標高0.10m(頂点)/グリーン・ティー中心0.30m"""
import json,os,sys,re,numpy as np,shapely
from scipy.spatial import cKDTree
from shapely.ops import unary_union
from geo import *
osm=json.load(open('data/osm.json'))['rows']; C=json.load(open('dist/common/course.json')); D=json.load(open('build/dump.json')); R=[r for r in osm if r['theme']=='land_use']
P2=lambda w:shapely.transform(shapely.from_wkt(w),lambda c:np.stack(fwd(c[:,0],c[:,1]),-1)); by={r['rec']:P2(r['wkt']) for r in R}
raw={r['rec']:shapely.from_wkt(r['wkt']).centroid for r in R}
def zat(D1,x,y):
    for k,m in D1.items():
        if k=='copyright': continue
        v=np.array(m['v']); t=np.array(m['i']).reshape(-1,3); a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
        d=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1])+1e-12; w0=((b[:,1]-c[:,1])*(x-c[:,0])+(c[:,0]-b[:,0])*(y-c[:,1]))/d; w1=((c[:,1]-a[:,1])*(x-c[:,0])+(a[:,0]-c[:,0])*(y-c[:,1]))/d; w2=1-w0-w1
        i=np.nonzero((w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6))[0]
        if len(i): i=i[0]; return k,float(w0[i]*a[i,2]+w1[i]*b[i,2]+w2[i]*c[i,2])
    return None,np.nan
rep=[];bad=[]
for n in map(str,range(1,19)):
    h=C['holes'][n]; f='dist/'+h['file']
    if not os.path.exists(f): bad.append(f'{n}: ファイルなし'); continue
    d=D[h['file']]; r=dict(hole=int(n),kb=round(os.path.getsize(f)/1024,1)); mx=0; ll=0; zc=0
    for kind,L in(('green',h['greens']),('tee',h['tees'])):
        for g in L:
            if kind not in d: bad.append(f'{n}: {kind}の面がない'); continue
            t=cKDTree(np.array(d[kind]['v'])[:,:2]); mx=max(mx,t.query(np.array(by[g['osm']].exterior.coords))[0].max())   # 元の全頂点がGLBにあるか
            c=raw[g['osm']]; a=np.array(fwd(c.x,c.y))-np.array(fwd(*g['ll'])); ll=max(ll,float(np.hypot(*a)))
            k,z=zat(d,*g['p'][:2]); zc=max(zc,abs(z-float(H(*g['p'][:2]))))
            if k!=kind: bad.append(f'{n}: {kind}中心が{k}面')
    reg=shapely.LineString(h['focus']['line']).buffer(h['focus']['r'],quad_segs=12); da={}
    pr=shapely.Polygon()
    for c in('bunker','green','tee'):
        exp=unary_union([by[x['rec']] for x in R if x['cls']==c]).difference(pr).intersection(reg).area; pr=unary_union([pr]+[by[x['rec']] for x in R if x['cls']==c]); got=0
        if c in d: v=np.array(d[c]['v']); t=np.array(d[c]['i']).reshape(-1,3); a,b,e=v[t[:,0]],v[t[:,1]],v[t[:,2]]; got=float(np.abs((b[:,0]-a[:,0])*(e[:,1]-a[:,1])-(e[:,0]-a[:,0])*(b[:,1]-a[:,1])).sum()/2)
        da[c]=[round(exp,1),round(got,1)]
        if abs(exp-got)>max(.5,exp*.005): bad.append(f'{n}: {c}面積 {exp:.1f}→{got:.1f}')
    V=np.concatenate([np.array(m['v']) for k,m in d.items() if k!='copyright']); dz=np.abs(V[:,2]-H(V[:,0],V[:,1])); 
    tot=0
    for k,m in d.items():
        if k=='copyright': continue
        v=np.array(m['v']); t=np.array(m['i']).reshape(-1,3); a,b,e=v[t[:,0]],v[t[:,1]],v[t[:,2]]; tot+=float(np.abs((b[:,0]-a[:,0])*(e[:,1]-a[:,1])-(e[:,0]-a[:,0])*(b[:,1]-a[:,1])).sum()/2)
    if abs(tot-reg.area)>reg.area*.001: bad.append(f'{n}: 面に穴 {reg.area:.0f}→{tot:.0f}')
    r.update(planMaxM=round(float(mx),3),llMaxM=round(ll,3),zVertMaxM=round(float(dz.max()),3),zCenterMaxM=round(zc,3),area=da,greens=[g['id'] for g in h['greens']],tees=len(h['tees']),missing=h['missing'],copyright='OpenStreetMap' in d['copyright'],
        distDiff=[(g['id'],h['official']['yd'],g['geomYd']['along']) for g in h['greens']])
    if mx>.1 or ll>.1 or dz.max()>.1 or zc>.3 or not r['copyright']: bad.append(f'{n}: 許容超え {mx:.3f} {ll:.3f} {dz.max():.3f} {zc:.3f}')
    rep.append(r)
used={g['osm'] for h in C['holes'].values() for k in('greens','tees') for g in h[k]}; course=next(shapely.from_wkt(r['wkt']) for r in R if r['name']=='箱根園ゴルフ場')
for c in('green','tee'):
    a=[r['rec'] for r in R if r['cls']==c and shapely.from_wkt(r['wkt']).intersects(course)]; miss=set(a)-used; print(c,'OSM',len(a),'割当',len([1 for x in a if x in used]),'未割当',miss); 
    if miss: bad.append(f'{c} 未割当 {miss}')
sz={k:os.path.getsize(os.path.join(p,k)) for p,_,fs in os.walk('dist') for k in fs}; com=sum(os.path.getsize('dist/common/'+k) for k in os.listdir('dist/common')); hs=sum(r['kb'] for r in rep)*1024
print('ホール', 'KB','平面m','緯度経度m','標高頂点m','標高中心m',sep='\t')
for r in rep: print(r['hole'],r['kb'],r['planMaxM'],r['llMaxM'],r['zVertMaxM'],r['zCenterMaxM'],r['missing'],r['distDiff'],sep='\t')
print({k:round(v/1024,1) for k,v in sz.items() if not k.startswith('h')}); print(f'共通 {com/1024:.1f}KB / ホール計 {hs/1024:.1f}KB / 合計 {(com+hs)/1048576:.2f}MB'); print('NG:',bad or 'なし')
json.dump(dict(dem=C['dem'],commonBytes=com,holesBytes=int(hs),holes=rep,ng=bad),open('verify/report.json','w'),ensure_ascii=False,indent=1); sys.exit(bool(bad))
