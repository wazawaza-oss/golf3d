// build/*.json → dist/*.glb（制約付きドロネー分割 → 面の種類ごとのメッシュ → 量子化＋Meshopt）
import fs from 'node:fs';
import Delaunator from 'delaunator';
import Constrainautor from '@kninnug/constrainautor';
import {Document,NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {reorder,quantize} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const meta=JSON.parse(fs.readFileSync('build/holes_meta.json'));
const CREDIT='© OpenStreetMap contributors (ODbL), Overture Maps / 標高: '+(meta.dem==='gsi'?'国土地理院 地理院タイル(標高タイルDEM5A・DEM10B)を加工して作成 / 樹木位置: 地理院タイル(シームレス空中写真)を加工して作成':'Copernicus DEM GLO-30（仮）を加工')+' / 遠景: Terrain Tiles (AWS Open Data)';
fs.mkdirSync('dist/holes',{recursive:true}); fs.mkdirSync('dist/common',{recursive:true});
const inRing=(r,x,y)=>{let k=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])k=!k}return k};
function newDoc(){const d=new Document();d.createBuffer();const a=d.getRoot().getAsset();a.copyright=CREDIT;a.generator='golf3d hakone3d pipeline';return d}
function prim(doc,o,mode=4){const b=doc.getRoot().listBuffers()[0],p=doc.createPrimitive().setMode(mode);
  for(const[k,[arr,type,norm]]of Object.entries(o.attr))p.setAttribute(k,doc.createAccessor().setArray(arr).setType(type).setNormalized(!!norm).setBuffer(b));
  if(o.idx)p.setIndices(doc.createAccessor().setArray(o.idx).setType('SCALAR').setBuffer(b));return p}
async function write(doc,file,pos=16){ // 位置は全メッシュ共通の範囲で量子化（面の境目に隙間を作らない）
  await doc.transform(reorder({encoder:MeshoptEncoder}),quantize({quantizationVolume:'scene',quantizePosition:pos,quantizeNormal:8,quantizeTexcoord:16}));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const u=await io.writeBinary(doc);fs.writeFileSync(file,u);return u.length}
const stats={};
async function terrain(name,file){
  const m=JSON.parse(fs.readFileSync(`build/mesh_${name}.json`)),d=Delaunator.from(m.p),c=new Constrainautor(d);
  let bad=0;for(const[a,b]of m.e){try{c.constrainOne(a,b)}catch{bad++}}
  const fb=m.faces.map(f=>{const x=f.r[0].map(q=>q[0]),y=f.r[0].map(q=>q[1]);return[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]});
  const by=m.classes.map(()=>[]);const t=d.triangles;let area={};
  for(let i=0;i<t.length;i+=3){const[a,b,e]=[m.p[t[i]],m.p[t[i+1]],m.p[t[i+2]]],x=(a[0]+b[0]+e[0])/3,y=(a[1]+b[1]+e[1])/3;
    const ar=Math.abs((b[0]-a[0])*(e[1]-a[1])-(e[0]-a[0])*(b[1]-a[1]))/2;if(ar<1e-6)continue;
    let f=-1;for(let k=0;k<fb.length;k++){const B=fb[k];if(x<B[0]||x>B[2]||y<B[1]||y>B[3])continue;const r=m.faces[k].r;if(inRing(r[0],x,y)&&!r.slice(1).some(h=>inRing(h,x,y))){f=k;break}}
    if(f<0)continue;const k=m.faces[f].c;area[m.classes[k]]=(area[m.classes[k]]||0)+ar;
    // 上向き（反時計回り）にそろえる
    const cr=(b[0]-a[0])*(e[1]-a[1])-(e[0]-a[0])*(b[1]-a[1]);by[k].push(t[i],cr>0?t[i+1]:t[i+2],cr>0?t[i+2]:t[i+1])}
  const doc=newDoc(),sc=doc.createScene(name);let tri=0,cls=[];
  by.forEach((ix,k)=>{if(!ix.length)return;tri+=ix.length/3;const cn=m.classes[k];cls.push(cn);
    const map=new Map(),P=[],N=[],C=[],T=[],I=[];
    for(const i of ix){if(!map.has(i)){map.set(i,map.size);P.push(m.p[i][0],m.z[i],-m.p[i][1]);N.push(m.n[i][0],m.n[i][2],-m.n[i][1]);
      const s=Math.round(255*Math.min(1,m.s[i]*(cn==='bunker'?m.b[i]:1)));C.push(s,s,s,255);T.push(Math.min(1,m.uv[i][0]/1000),Math.min(1,m.uv[i][1]/200))}I.push(map.get(i))}
    const attr={POSITION:[new Float32Array(P),'VEC3'],NORMAL:[new Float32Array(N),'VEC3']};
    if(name!=='far')attr.COLOR_0=[new Uint8Array(C),'VEC4',true];
    if(['fairway','green','tee'].includes(cn))attr.TEXCOORD_0=[new Float32Array(T),'VEC2'];
    const mat=doc.createMaterial(cn).setRoughnessFactor(1);
    sc.addChild(doc.createNode(cn).setMesh(doc.createMesh(cn).addPrimitive(prim(doc,{attr,idx:map.size<65536?new Uint16Array(I):new Uint32Array(I)}).setMaterial(mat))))});
  const size=await write(doc,file);stats[name]={file,size,tri,classes:cls,badConstraints:bad,area:Object.fromEntries(Object.entries(area).map(([k,v])=>[k,Math.round(v*10)/10]))};
}
// --- 樹木モデル（低ポリゴン） ---
function ico(){const t=(1+Math.sqrt(5))/2,v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(p=>{const l=Math.hypot(...p);return p.map(q=>q/l)});
  let f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const c={},mid=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;if(c[k]===undefined){const p=v[a].map((q,i)=>q+v[b][i]),l=Math.hypot(...p);v.push(p.map(q=>q/l));c[k]=v.length-1}return c[k]};
  f=f.flatMap(([a,b,d])=>{const x=mid(a,b),y=mid(b,d),z=mid(d,a);return[[a,x,z],[b,y,x],[d,z,y],[x,y,z]]});return{v,f}}
const I1=ico(),R=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(77);
function tree(kind){const P=[],N=[],C=[],I=[];   // 高さ1の木。C=[明るさ, 幹なら255]
  const blob=(x,y,z,r,sq=.86)=>{const o=P.length/3;for(const q of I1.v){const k=r*(.9+.2*R());P.push(x+q[0]*k,y+q[1]*k*sq,z+q[2]*k);
      let n=[q[0]*.7+x*1.2,q[1]*.75+.25+(y-.6)*.5,q[2]*.7+z*1.2],l=Math.hypot(...n);N.push(...n.map(e=>e/l));C.push(Math.round(255*Math.min(1,Math.max(.45,.62+.38*(q[1]*.6+(y-.5)*1.1)))),0,0,255)}for(const t of I1.f)I.push(...t.map(e=>e+o))};
  const cone=(y0,y1,r0,r1,n,sh,tr)=>{const o=P.length/3;for(let j=0;j<2;j++)for(let i=0;i<n;i++){const a=i/n*Math.PI*2+j*.2,r=(j?r1:r0)*(tr?1:.88+.24*R());P.push(Math.cos(a)*r,j?y1:y0-(tr?0:.015*R()),Math.sin(a)*r);
      const l=Math.hypot(1,.45);N.push(Math.cos(a)/l,.45/l,Math.sin(a)/l);C.push(Math.round(255*(j?Math.min(1,sh+.22):sh)),tr?255:0,0,255)}
    for(let i=0;i<n;i++){const a=o+i,b=o+(i+1)%n,c=a+n,d=b+n;I.push(a,c,b,b,c,d)}};
  if(kind==='broad'){cone(0,.4,.035,.025,6,.6,1);[[0,.6,0,.27],[.17,.5,.07,.2],[-.16,.53,.1,.2],[.02,.49,-.18,.2],[.05,.8,.02,.19]].forEach(b=>blob(...b))}
  else{cone(0,.2,.03,.025,5,.55,1);[[.12,.48,.23,.09,.5],[.32,.66,.19,.07,.6],[.5,.83,.145,.045,.68],[.68,1,.1,.0,.78]].forEach(([a,b,r,q,s])=>cone(a,b,r,q,9,s,0))}
  return{attr:{POSITION:[new Float32Array(P),'VEC3'],NORMAL:[new Float32Array(N),'VEC3'],COLOR_0:[new Uint8Array(C),'VEC4',true]},idx:new Uint16Array(I)}}
async function trees(){const T=JSON.parse(fs.readFileSync('build/trees.json')),doc=newDoc(),sc=doc.createScene('trees');
  for(const k of['broad','conifer'])sc.addChild(doc.createNode(k).setMesh(doc.createMesh(k).addPrimitive(prim(doc,{...tree(k)}))));
  stats.treeModels={file:'dist/common/tree_models.glb',size:await write(doc,'dist/common/tree_models.glb')};
  const d2=newDoc(),s2=d2.createScene('spots');
  T.sort((a,b)=>Math.floor(a[0]/60)-Math.floor(b[0]/60)||a[1]-b[1]);
  const P=new Float32Array(T.flatMap(t=>[t[0],t[2],-t[1]])),A=new Uint8Array(T.flatMap(t=>[Math.round(t[3]*10),t[4],t[5],0]));
  s2.addChild(d2.createNode('spots').setMesh(d2.createMesh('spots').addPrimitive(prim(d2,{attr:{POSITION:[P,'VEC3'],_TREE:[A,'VEC4']}},0))));
  stats.trees={file:'dist/common/trees.glb',size:await write(d2,'dist/common/trees.glb'),count:T.length}}
await Promise.all([...Object.values(meta.holes).map(h=>terrain(`h${String(h.n).padStart(2,'0')}`,'dist/'+h.file)),terrain('context','dist/common/context.glb'),terrain('far','dist/common/far.glb'),trees()]);
meta.credit=CREDIT;meta.ridge=JSON.parse(fs.readFileSync('build/ridge.json'));
fs.writeFileSync('dist/common/course.json',JSON.stringify(meta));stats.course={size:fs.statSync('dist/common/course.json').size};
fs.writeFileSync('build/stats.json',JSON.stringify(stats,null,1));
for(const[k,v]of Object.entries(stats))console.log(k.padEnd(8),(v.size/1024).toFixed(1)+'KB',v.tri??'',v.classes?.join(',')??v.count??'',v.badConstraints?'制約失敗'+v.badConstraints:'');
