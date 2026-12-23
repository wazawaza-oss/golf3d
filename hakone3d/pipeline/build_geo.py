"""OSM形状＋標高 → build/*.json（制約付き三角形分割の入力）と build/holes_meta.json"""
import json,math,re,numpy as np,shapely
from shapely import STRtree
from shapely.ops import unary_union,polygonize
from shapely.geometry import LineString,Point,Polygon,box
from geo import *
rng=np.random.default_rng(20261230)
SUN=np.array([-.55,-.45,.70]); SUN/=np.linalg.norm(SUN)
osm=json.load(open('data/osm.json')); off=json.load(open('data/official.json'))['holes']
def proj(g): return shapely.transform(g,lambda c:np.stack(fwd(c[:,0],c[:,1]),-1))
F=[dict(r,g=proj(shapely.from_wkt(r['wkt']))) for r in osm['rows']]
course=next(f['g'] for f in F if f['cls']=='golf_course' and f['name']=='箱根園ゴルフ場')
near=course.buffer(30)
sel=lambda c,area=None:[f for f in F if f['cls'] in c and f['theme'] in('land_use','land','water') and f['g'].intersects(area or near)]
greens,tees,fairs,bunk=[sel([c]) for c in('green','tee','fairway','bunker')]
# --- ホール割当 ---
FW={1:['963'],2:['962'],3:['934'],4:['921'],5:['914'],6:['915'],7:['923','924'],10:['919'],11:['920'],12:['862'],13:['913'],14:['916'],15:['832'],17:['918','817']}
code=lambda f:f['rec'].split('@')[0][-3:]
hol={}
for n in range(1,19):
    gs=[f for f in greens if re.fullmatch(rf'{n}(LG|RG)?',f['tags'].get('ref',''))]
    ts=[f for f in tees if re.fullmatch(rf'{n}[ab]?',f['tags'].get('ref',''))]
    if n==15: ts=[f for f in tees if not f['tags'].get('ref')]   # 番号なしティー2面：15番グリーンの東約90m
    fw=[f for c in FW.get(n,[]) for f in fairs if code(f)==c and f['rec'].startswith('w1224735')]
    gc=unary_union([f['g'] for f in gs]).centroid
    def col(f): return [c for c in ('blue','white','yellow','red') if c in f['tags'].get('tee','')]
    white=[f for f in ts if 'white' in col(f)]
    ref=max(white or ts,key=lambda f:f['g'].centroid.distance(gc))
    # プレーライン: 基準ティー → フェアウェイの中心線 → グリーン
    a=ref['g'].centroid; pts=[a]
    for f in sorted(fw,key=lambda f:f['g'].centroid.distance(a)):
        g=f['g']; ax=np.array([p for p in shapely.segmentize(g.exterior,4).coords]); d=np.hypot(*(ax-[a.x,a.y]).T); dg=np.hypot(*(ax-[gc.x,gc.y]).T)
        # 縦方向に等分した断面の重心をたどる
        k=np.argsort(d-dg); s=(d-dg); lo,hi=s.min(),s.max(); m=max(1,int(g.length/2/45))
        for i in range(m):
            q=ax[(s>=lo+(hi-lo)*i/m)&(s<=lo+(hi-lo)*(i+1)/m)]
            if len(q)>2: pts.append(Point(q.mean(0)))
    pts=[p for p in pts if p.distance(gc)>25 or p is a]+[gc]
    line=LineString([(p.x,p.y) for p in pts]).simplify(6)
    hol[n]=dict(greens=gs,tees=ts,fw=fw,ref=ref,line=line,col=col)
for n,h in hol.items():      # バンカーは最も近いホールへ
    h['bk']=[]
for b in bunk: 
    n=min(hol,key=lambda n:unary_union([f['g'] for f in hol[n]['greens']+hol[n]['fw']]).distance(b['g'])); hol[n]['bk'].append(b)
# --- 地面の区分 ---
seg=[f for f in F if f['theme']=='segment' and f['g'].geom_type=='LineString']
CART=2.4   # カート道・管理道の描画幅[m]（OSMは中心線のみ。幅は表示用の仮定）
inC=course.buffer(12)
cart=[f['g'] for f in seg if f['cls'] in('track','path','service','footway') and f['g'].intersects(inC)]
road=[f['g'] for f in seg if f['cls'] in('primary','secondary','tertiary','unclassified','residential')]
U=lambda gs:unary_union([shapely.make_valid(g) for g in gs]) if gs else Polygon()
lay=[('bunker',U([f['g'] for f in bunk])),('green',U([f['g'] for f in greens])),('tee',U([f['g'] for f in tees])),
 ('path',U([g.buffer(CART/2,quad_segs=2,cap_style='flat') for g in cart])),('fairway',U([f['g'] for f in fairs])),
 ('road',U([g.buffer(3,quad_segs=2,cap_style='flat') for g in road])),
 ('water',U([f['g'] for f in sel(['pond','water_hazard','water','lake'],Point(0,0).buffer(1300))])),
 ('wood',U([f['g'] for f in sel(['wood','forest','scrub'],Point(0,0).buffer(1300)) if f['g'].geom_type!='Point']))]
used=Polygon(); L={}
for k,g in lay: L[k]=shapely.make_valid(g.difference(used)); used=used.union(g)
def shade(xy):  # 樹木の柔らかい影（焼き込み）
    d,i=TT.query(xy+SUN[:2]/SUN[2]*5,k=1); return np.clip(d/7,0,1)*.28+.72
def polys(g): return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>.02] if not g.is_empty else []
# --- 樹木 ---  置くのは、(0)コースの外のOSMの森林の中 (3)コース内のOSMの森林・藪の中で写真にも木が写る所 (4)写真で樹冠と影を1本ずつ目で確かめた木 だけ
# (0)(3)は、枝先がプレー区域から MARGIN 以上離れるもの。どちらとも言えない所には置かない
from scipy.spatial import cKDTree
pt=[]; MARGIN=3.; crown=lambda h,c:h*(.27 if c else .43)      # 絵の枝先までの半径（木の絵の幅から。viewer / アプリとも同じ絵）
play=U([L[k] for k in('fairway','green','tee','bunker')]); hard=U([L['path'],L['road'],L['water']]); lane=U([h['line'].buffer(12) for h in hol.values()])
for g in(play,hard,lane): shapely.prepare(g)
def far(x,y,h,c):
    q=Point(x,y); return play.distance(q)>=crown(h,c)+MARGIN and hard.distance(q)>=MARGIN and lane.distance(q)>0
def scatter(area,sp,src,h):
    x0,y0,x1,y1=area.bounds; X,Y=np.meshgrid(np.arange(x0,x1,sp),np.arange(y0,y1,sp)); q=np.stack([X.ravel(),Y.ravel()],-1)+rng.uniform(-.42,.42,(X.size,2))*sp
    q=q[shapely.contains_xy(area,q[:,0],q[:,1])]
    for p in q:
        t=(*p,rng.uniform(*h),src,int(rng.random()<.42))
        if far(t[0],t[1],t[2],t[4]): pt.append(t)
wood=U([f['g'] for f in sel(['wood','forest'],Point(0,0).buffer(1300))]); scr=U([f['g'] for f in sel(['scrub'])])
sure=U([wood,scr]).buffer(-2); allow=wood.buffer(-2).difference(course.buffer(4))
scatter(allow.intersection(course.buffer(70)),8.5,0,(9,17))
scatter(allow.intersection(course.buffer(260)).difference(course.buffer(70)),15,0,(10,18))
scatter(allow.intersection(Point(0,0).buffer(1250)).difference(course.buffer(260)),27,0,(12,20))
photo=json.load(open('data/trees_photo.json')); pt+=[(x,y,h,3,c) for x,y,h,c in photo if sure.contains(Point(x,y)) and far(x,y,h,c)]
nc=0
for x,y,d,c in json.load(open('data/trees_confirmed.json')):   # 確かめた木は1本ずつ、樹冠の大きさも写真から。フェアウェイの中でも置くが、グリーン・ティー・バンカー・道・池の上には置かない
    if d<8: continue      # コース内は大木だけ（小さい木はホールが見えにくくなる）
    q=Point(x,y)
    if U([L['green'],L['tee'],L['bunker'],L['water']]).distance(q)<1.5 or L['path'].distance(q)<1: print('確認済みだが置かない',x,y,d,[k for k in L if L[k].distance(q)<1.5]); continue
    if any(np.hypot(x-t[0],y-t[1])<4 for t in pt if t[3]==4): continue
    pt=[t for t in pt if np.hypot(x-t[0],y-t[1])>4]; pt.append((x,y,min(24.,d/(.48 if c else .77)),4,c)); nc+=1
print('木: 森林',sum(t[3]==0 for t in pt),'藪・林(写真)',sum(t[3]==3 for t in pt),'/',len(photo),'確認済み',nc)
T=np.array(pt); TT=cKDTree(T[:,:2])
tz=H(T[:,0],T[:,1])
json.dump([[round(v,2) for v in(a[0],a[1],z,a[2])]+[int(a[3]),int(a[4])] for a,z in zip(T,tz)],open('build/trees.json','w'))
# --- メッシュ入力 ---
def mesh(region,name,grid,dens,fine,line=None,only=None):
    cls=[(k,L[k].intersection(region)) for k in L]
    lines=[region.boundary]+[p.boundary for k,g in cls for p in polys(g)]
    net=shapely.set_precision(unary_union(lines),.01); net=unary_union(net)
    faces=list(polygonize(net)); tr=[(k,g) for k,g in cls if not g.is_empty]; [shapely.prepare(g) for _,g in tr]
    fc=[]
    for f in faces:
        p=f.representative_point(); fc.append(next((k for k,g in tr if g.contains(p)),'rough'))
    m=shapely.line_merge(net); ls=[shapely.segmentize(l,dens) for l in getattr(m,'geoms',[m])]
    idx={}; P_=[]; E=[]
    def vid(c):
        c=(round(c[0],3),round(c[1],3))
        if c not in idx: idx[c]=len(P_); P_.append(c)
        return idx[c]
    for l in ls:
        v=[vid(c) for c in l.coords]; E+= [[a,b] for a,b in zip(v,v[1:]) if a!=b]
    bd=cKDTree(np.array(P_)); nb=len(P_)
    def fill(area,s,gapd):
        if area.is_empty: return
        x0,y0,x1,y1=area.bounds; X,Y=np.meshgrid(np.arange(x0,x1,s),np.arange(y0,y1,s*.866)); X[1::2]+=s/2
        q=np.stack([X.ravel(),Y.ravel()],-1); q=q[shapely.contains_xy(area,q[:,0],q[:,1])]; q=q[bd.query(q)[0]>gapd]
        P_.extend((round(a,3),round(b,3)) for a,b in q)
    small=U([L[k] for k in('green','tee','bunker')]).intersection(region)
    fill(region.difference(small),grid,grid*.45)
    if fine: fill(small,fine,fine*.45)
    X=np.array(P_); z=H(X[:,0],X[:,1]); n=normals(X[:,0],X[:,1])
    if name=='context': # 池は水平
        pass
    sh=shade(X)
    # バンカーの縁：太陽側の縁を暗くして掘り込みに見せる（地形の高さは変えない）
    bs=np.ones(len(X)); B=polys(L['bunker'])
    for p in B:
        c=np.array(p.centroid.coords[0]); d=shapely.distance(shapely.points(X),p.boundary)<.05
        v=X[d]-c; v/=np.linalg.norm(v,axis=1,keepdims=True)+1e-9; s=SUN[:2]/np.linalg.norm(SUN[:2]); bs[d]=.86-.2*(v@s)
    # 縞の座標：最も近いホールのプレーラインに沿った距離と左右のずれ
    uv=np.zeros((len(X),2)); best=np.full(len(X),1e9); pts_=shapely.points(X)
    for nn,h in hol.items():
        if line is not None and nn!=line: continue
        l=h['line']; d=shapely.distance(pts_,l); k=d<best; best[k]=d[k]; uv[k,0]=shapely.line_locate_point(l,pts_[k]); uv[k,1]=d[k]
    cl=['rough','fairway','green','tee','bunker','path','road','water','wood']
    json.dump(dict(p=np.round(X,3).tolist(),z=np.round(z,3).tolist(),n=np.round(n,3).tolist(),s=np.round(sh,3).tolist(),b=np.round(bs,3).tolist(),uv=np.round(uv,2).tolist(),e=E,
        classes=cl,faces=[dict(c=cl.index(k),r=[[list(c) for c in r.coords] for r in [f.exterior,*f.interiors]]) for f,k in zip(faces,fc)]),open(f'build/mesh_{name}.json','w'))
    return len(X)
meta={}; rep=[]
for n,h in hol.items():
    own=U([f['g'] for f in h['greens']+h['tees']+h['fw']+h['bk']])
    # 他ホールの影響を受けない「見える帯」：全ティーから全グリーンまで
    ln=h['line']; ff=max(h['tees'],key=lambda f:f['g'].centroid.distance(ln.interpolate(1,normalized=True)))
    if ff is not h['ref'] and ff['g'].centroid.distance(ln)>15: ln2=LineString([ff['g'].centroid.coords[0],*ln.coords])
    else: ln2=ln
    ext=[Point(c).distance(ln2) for p in polys(own) for c in p.exterior.coords]
    R=round(max(58,max(ext)+14),1)
    region=ln2.buffer(R,quad_segs=12)
    nv=mesh(region,f'h{n:02d}',5,3.5,2.0,n)
    q=lambda g:dict(ll=[round(v,7) for v in inv(*g.centroid.coords[0])],p=[round(g.centroid.x,2),round(g.centroid.y,2),round(float(H(g.centroid.x,g.centroid.y)),2)])
    rt=h['ref']['g'].centroid; gl=[]
    for f in sorted(h['greens'],key=lambda f:f['tags']['ref']):
        c=f['g'].centroid; ref=f['tags']['ref']; side='L' if 'LG' in ref else 'R' if 'RG' in ref else 'S'
        along=LineString([*list(h['line'].coords)[:-1],(c.x,c.y)]).length
        gl.append(dict(id=side,label={'L':'左グリーン','R':'右グリーン','S':'グリーン'}[side],osm=f['rec'],area=round(f['g'].area),**q(f['g']),
            geomYd=dict(straight=round(rt.distance(c)/.9144),along=round(along/.9144)),outline=[[round(v,2) for v in c] for c in f['g'].exterior.coords]))
    tl=[dict(osm=f['rec'],colors=h['col'](f),ref=f is h['ref'],area=round(f['g'].area),**q(f['g'])) for f in h['tees']]
    o=off[str(n)]
    # 構図：ティー視点＝ティーの後ろ9m・地面から4.5m / グリーン視点＝手前55m・グリーンから15m上
    A_=np.array([rt.x,rt.y]); W=np.array(h['line'].coords); aim=W[1] if len(W)>2 and np.hypot(*(W[1]-A_))>110 else W[-1]
    if len(W)>2 and aim is not W[-1]: aim=np.array(h['line'].interpolate(min(230,h['line'].length)).coords[0])
    u=(aim-A_)/np.hypot(*(aim-A_)); c0=A_-u*9; Gc=W[-1]; back=np.array(h['line'].interpolate(max(0,h['line'].length-60)).coords[0]); v=(Gc-back)/np.hypot(*(Gc-back)); c1=Gc-v*55
    hz=lambda p:round(float(H(p[0],p[1])),2); r2=lambda p:[round(float(p[0]),2),round(float(p[1]),2)]
    cams=dict(tee=dict(p=r2(c0),ground=max(hz(c0),hz(A_)),eye=4.5,at=r2(aim),atZ=hz(aim)),green=dict(p=r2(c1),ground=max(hz(c1),hz(Gc)),eye=15,at=r2(Gc),atZ=hz(Gc)))
    meta[n]=dict(n=n,cams=cams,file=f'holes/h{n:02d}.glb',par=o['par'],official=dict(yd=o['yd'],hdcp=o.get('hdcp'),tee='レギュラー',verified=False,parEstimated=o.get('parEst',False)),
        greens=gl,greenMode='two' if len(gl)==2 else 'single',pin=None,tees=tl,line=[[round(v,2) for v in c] for c in h['line'].coords],focus=dict(line=[[round(v,2) for v in c] for c in ln2.coords],r=R),
        counts=dict(fairway=len(h['fw']),bunker=len(h['bk']),tee=len(h['tees']),green=len(gl)),missing=[k for k,v in dict(fairway=h['fw']).items() if not v and o['par']>3])
    rep.append((n,nv,R,meta[n]['counts'],meta[n]['missing'],o['yd'],[g['geomYd'] for g in gl],round(ln2.length)))
for r in rep: print(*r)
ctx=box(-1300,-1300,1300,1300).intersection(Point(0,0).buffer(1300,quad_segs=24))
print('context pts',mesh(ctx,'context',22,11,7))
print('trees',len(T),{s:int((T[:,3]==s).sum()) for s in(0,1,2,3,4)},'DEM',SRC)
# --- 遠景 ---
lake=U([f['g'] for f in F if f['name']=='芦ノ湖' and f['theme']=='water']).simplify(6)
ll=inv(*lake.representative_point().coords[0]); 
xs=np.array([c for p in polys(lake) for c in p.exterior.coords]); lz=float(np.median(FAR(*inv(*np.array([[p.x,p.y] for p in shapely.points(rng.uniform(lake.bounds[:2],lake.bounds[2:],(3000,2))) if lake.contains(p)]).T))))
print('湖面',lz,'岸線中央値',float(np.median(FAR(*inv(xs[:,0],xs[:,1])))))
R2=12500.; ring=Point(0,0).buffer(R2,quad_segs=24).difference(ctx)
lk=shapely.set_precision(lake.intersection(ring),.1); net=unary_union([ring.boundary,lk.boundary])
idx={};P_=[];E=[]
def vid(c):
    c=(round(c[0],2),round(c[1],2))
    if c not in idx: idx[c]=len(P_); P_.append(c)
    return idx[c]
ctxb=json.load(open('build/mesh_context.json')); 
m=shapely.line_merge(unary_union([lk.boundary]))
bl=[shapely.segmentize(ctx.boundary,11),shapely.segmentize(Point(0,0).buffer(R2,quad_segs=24).boundary,500)]+[shapely.segmentize(l,60) for l in getattr(m,'geoms',[m])]
net=unary_union(bl)
for l in getattr(net,'geoms',[net]):
    v=[vid(c) for c in l.coords]; E+=[[a,b] for a,b in zip(v,v[1:]) if a!=b]
bd=cKDTree(np.array(P_))
for r0,r1,s in((1300,2600,70),(2600,5200,130),(5200,12500,260)):
    X,Y=np.meshgrid(np.arange(-r1,r1,float(s)),np.arange(-r1,r1,s*.866)); X[1::2]+=s/2; q=np.stack([X.ravel(),Y.ravel()],-1); r=np.hypot(*q.T); q=q[(r>r0+s*.3)&(r<=r1-s*.3)]; q=q[bd.query(q)[0]>s*.5]; P_+= [(round(a,2),round(b,2)) for a,b in q]
X=np.array(P_); z=H(X[:,0],X[:,1]); inl=shapely.contains_xy(lk.buffer(1),X[:,0],X[:,1]); z[inl]=lz
faces=[f for f in polygonize(net)]; fc=[1 if lk.contains(f.representative_point()) else (0 if ring.contains(f.representative_point()) else -1) for f in faces]
json.dump(dict(p=X.tolist(),z=np.round(z,1).tolist(),n=np.round(normals(X[:,0],X[:,1],60.),3).tolist(),s=[1]*len(X),b=[1]*len(X),uv=[[0,0]]*len(X),e=E,classes=['far','lake'],
  faces=[dict(c=c,r=[[list(q) for q in r.coords] for r in [f.exterior,*f.interiors]]) for f,c in zip(faces,fc) if c>=0]),open('build/mesh_far.json','w'))
print('far pts',len(X))
# 12.5km より先の稜線（富士山など）：方位ごとの最大仰角。地球の丸みと大気差を考慮
eye=float(H(0,0))+15; az=np.radians(np.arange(0,360,.5)); rid=[]
for a in az:
    r=np.arange(12500,62000,120.); lo=LON0+np.degrees(r*np.sin(a)/(6371000*math.cos(math.radians(LAT0)))); la=LAT0+np.degrees(r*np.cos(a)/6371000)
    h=FAR9(lo,la)-r*r*(1-.13)/(2*6371000); e=(h-eye)/r; i=int(e.argmax()); rid.append([round(float(e[i]),5),int(r[i])])
json.dump(dict(center=[LON0,LAT0],eye=eye,step=.5,ridge=rid),open('build/ridge.json','w'))
top=max(range(len(rid)),key=lambda i:rid[i][0]); print('遠景稜線 最大仰角 方位',top*.5,'仰角°',math.degrees(math.atan(rid[top][0])),'距離',rid[top][1])
json.dump(dict(course='箱根園ゴルフ場',crs=dict(lat0=LAT0,lon0=LON0,proj='tmerc k=1 GRS80',axes='glb: X=東, Y=標高, Z=-北 (m)'),dem=SRC,lakeZ=lz,holes=meta),open('build/holes_meta.json','w'),ensure_ascii=False)
print('バンカー割当',[(n,f['rec'][-6:],[round(v) for v in f['g'].centroid.coords[0]],round(f['g'].area),round(f['g'].distance(h['line']))) for n,h in hol.items() for f in h['bk']])
