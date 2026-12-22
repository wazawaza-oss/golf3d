"""Overture Maps(OSM由来)からコース周辺の形状だけを data/osm.json に保存する。"""
import json,os,shapely,pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
REL=os.environ.get('OVERTURE_RELEASE','2026-12-16.0')
X0,Y0,X1,Y1=138.90,35.12,139.13,35.30     # 遠景用（芦ノ湖の全体を含む）
N0,M0,N1,M1=139.005,35.200,139.038,35.224 # 近景用
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'),connect_timeout=15,request_timeout=30)
def get(a):
    th,ty=a
    d=ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme={th}/type={ty}/',filesystem=s3,format='parquet')
    b=(X0,Y0,X1,Y1) if ty=='water' else (N0,M0,N1,M1)
    f=(pc.field('bbox','xmin')<b[2])&(pc.field('bbox','xmax')>b[0])&(pc.field('bbox','ymin')<b[3])&(pc.field('bbox','ymax')>b[1])
    out=[]
    for r in d.to_table(filter=f).to_pylist():
        g=shapely.from_wkb(r['geometry']); n=(r.get('names') or {}).get('primary')
        if ty=='water' and (g.geom_type not in('Polygon','MultiPolygon')): continue
        if ty=='water' and n!='芦ノ湖' and not g.intersects(shapely.box(N0,M0,N1,M1)): continue
        if ty=='land' and g.geom_type in('Polygon','MultiPolygon'): g=shapely.make_valid(g).intersection(shapely.box(N0,M0,N1,M1))
        out.append(dict(theme=ty,cls=r['class'],sub=r.get('subclass'),name=n,rec=r['sources'][0]['record_id'],src=r['sources'][0]['dataset'],
            tags=dict(r.get('source_tags') or []),wkt=shapely.to_wkt(g,rounding_precision=8)))
    return out
if __name__=='__main__':
    with ThreadPoolExecutor(4) as ex: rows=sum(ex.map(get,[('base','land_use'),('base','land'),('base','water'),('transportation','segment')]),[])
    json.dump(dict(release=REL,credit='© OpenStreetMap contributors (ODbL), via Overture Maps Foundation',rows=rows),open('data/osm.json','w'),ensure_ascii=False)
    print(len(rows),'features')
