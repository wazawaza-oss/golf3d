// 箱根園3D 検証用ビューア。localStorage・Service Worker・外部通信は使わない。描き直しは変化があったときだけ。
import * as THREE from './vendor/three-view.min.js';
const {GLTFLoader,OrbitControls,MeshoptDecoder}=THREE;
const D='../dist/',$=i=>document.getElementById(i),q=new URLSearchParams(location.search);
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),load=u=>loader.loadAsync(D+u);
const C=await(await fetch(D+'common/course.json')).json();
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});
renderer.outputColorSpace=THREE.LinearSRGBColorSpace;           // 色はシェーダーの値をそのまま出す
renderer.setPixelRatio(Math.min(devicePixelRatio,2));$('stage').prepend(renderer.domElement);
const ST=$('stage'),scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(60,1,1,60000),ctl=new OrbitControls(cam,renderer.domElement);
ctl.maxPolarAngle=1.53;ctl.minDistance=8;ctl.maxDistance=2500;
let queued=false,frames=0;const draw=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;frames++;lod();labels();renderer.render(scene,cam)})}};
ctl.addEventListener('change',draw);
const BASE=720,sun=new THREE.Vector3(-.55,.70,.45).normalize(),col=h=>new THREE.Color().setHex(h,THREE.LinearSRGBColorSpace);
const G={uSun:{value:sun},uEx:{value:1},uLine:{value:Array.from({length:12},()=>new THREE.Vector2())},uN:{value:2},uR:{value:60},uHaze:{value:col(0xb9dcf0)}};
const COMMON=`uniform vec3 uSun,uHaze;uniform vec2 uLine[12];uniform int uN;uniform float uR;
float dLine(vec2 p){float d=1e9;for(int i=0;i<11;i++){if(i>=uN-1)break;vec2 a=uLine[i],b=uLine[i+1]-a;float t=clamp(dot(p-a,b)/max(dot(b,b),.01),0.,1.);d=min(d,length(p-a-b*t));}return d;}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 tone(vec3 c,float d,float dist,float far){            // 選択ホールは鮮やか／隣は彩度を少し抑える／遠くは淡く
 float f=1.-smoothstep(uR-14.,uR+26.,d);float l=dot(c,vec3(.3,.59,.11));c=mix(mix(vec3(l),c,.70)*.96+.03,c,f);
 float hz=(1.-exp(-max(dist-150.,0.)/far));return mix(c,uHaze,clamp(hz,0.,.86));}`;
const VERT=`varying vec3 vW,vN;varying float vS;varying vec2 vU;uniform float uEx;
#ifdef SHADE
attribute vec4 color;
#endif
void main(){vec4 w=modelMatrix*vec4(position,1.);w.y=${BASE}.+(w.y-${BASE}.)*uEx;vW=w.xyz;vN=normalize(vec3(normal.x,normal.y/uEx,normal.z));
#ifdef SHADE
vS=color.r;
#else
vS=1.;
#endif
#ifdef STRIPE
vU=uv*vec2(1000.,200.);
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG=COMMON+`varying vec3 vW,vN;varying float vS;varying vec2 vU;uniform vec3 uA,uB,uSh;uniform float uW,uCut,uFar;
void main(){float d=dLine(vW.xz);if(uCut>.5&&d<uR-1.5)discard;float dist=distance(vW,cameraPosition);
#ifdef STRIPE
 float a=fwidth(vU.x)/uW,k=vU.x/uW,s=abs(fract(k*.5)-.5)*2.-.5;s=clamp(s/max(a,.02)+.5,0.,1.);s=mix(s,.5,clamp(a*1.6-.4,0.,1.));vec3 c=mix(uA,uB,s);
#else
 float n=ns(vW.xz/19.)*.65+ns(vW.xz/5.)*.35;vec3 c=mix(uA,uB,smoothstep(.36,.64,n));
#endif
 float l=dot(normalize(vN),uSun);float t=smoothstep(.36,.46,l)*.55+smoothstep(.62,.74,l)*.45;
 c*=mix(vec3(.66,.76,.88),vec3(1.04,1.03,.98),t);c*=mix(uSh,vec3(1.),clamp((vS-.70)/.30,0.,1.));
 gl_FragColor=vec4(tone(c,d,dist,uFar),1.);}`;
const PAL={rough:[0x5aa83a,0x67b541],fairway:[0x74cc45,0x8fdf58,9],green:[0xa4ea78,0x97e06b,2.2],tee:[0x86d957,0x79cd4c,2],bunker:[0xf8ebc4,0xf3e2b3],path:[0xddd6c6,0xd6cfbe],road:[0xa9b0b4,0xa2a9ad],water:[0x3fa0dc,0x56b1e6],wood:[0x3d8a3c,0x479642],far:[0x4f9a55,0x64aa5c],lake:[0x4aa3dd,0x5cb2e6]};
const mats={};
function mat(name,cut,shade){const k=name+cut+shade;if(mats[k])return mats[k];const p=PAL[name],m=mats[k]=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,defines:{...(shade&&{SHADE:1}),...(p[2]&&{STRIPE:1})},
  uniforms:{...G,uA:{value:col(p[0])},uB:{value:col(p[1])},uSh:{value:name==='bunker'?new THREE.Vector3(.86,.76,.60):new THREE.Vector3(.60,.72,.80)},uW:{value:p[2]||1},uCut:{value:cut?1:0},uFar:{value:cut===2?9000:5200}}});
  if(cut===1){m.polygonOffset=true;m.polygonOffsetFactor=1;m.polygonOffsetUnits=2}return m}
function dress(g,cut){g.scene.traverse(o=>{if(!o.isMesh)return;o.material=mat(o.name.replace(/_\d+$/,''),cut,!!o.geometry.attributes.color);o.frustumCulled=false});return g.scene}
// --- 空と雲、12.5kmより先の稜線 ---
const tex=await new THREE.TextureLoader().loadAsync(D+'common/clouds.webp');tex.wrapS=THREE.RepeatWrapping;
const sky=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthTest:false,depthWrite:false,uniforms:{t:{value:tex}},
  vertexShader:`varying vec3 v;void main(){v=position;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=q.xyww*vec4(1.,1.,.9999,1.);}`,
  fragmentShader:`varying vec3 v;uniform sampler2D t;void main(){vec3 d=normalize(v);float e=asin(d.y);vec3 c=mix(vec3(.80,.93,.99),vec3(.42,.74,.96),smoothstep(0.,.34,e));c=mix(c,vec3(.13,.45,.85),smoothstep(.25,1.1,e));
   float u=atan(d.x,-d.z)/6.2831853+.5,y=(e+.05)/.80;vec4 k=textureGrad(t,vec2(u*2.,y),vec2(dFdx(e)*.3,0.),vec2(0.,dFdy(e)*1.2));if(y>0.&&y<1.)c=mix(c,k.rgb,k.a*smoothstep(-.03,.03,e));gl_FragColor=vec4(c,1.);}`}));
sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
{const R=30000,r=C.ridge,P=[],A=[],I=[],n=r.ridge.length;for(let i=0;i<=n;i++){const[e,di]=r.ridge[i%n],a=i*r.step*Math.PI/180,x=Math.sin(a)*R,z=-Math.cos(a)*R;P.push(x,r.eye+e*R,z,x,r.eye-900,z);A.push(r.eye+e*di+di*di*.87/12742000,0);if(i<n){const k=i*2;I.push(k,k+1,k+2,k+2,k+1,k+3)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('alt',new THREE.Float32BufferAttribute(A,1));g.setIndex(I);
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:G,vertexShader:`varying float h;attribute float alt;uniform float uEx;void main(){h=position.y;vec3 p=position;p.y=${BASE}.+(p.y-${BASE}.)*uEx;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying float h;void main(){vec3 c=mix(vec3(.72,.86,.95),vec3(.47,.66,.86),smoothstep(700.,3300.,h));c=mix(c,vec3(.95,.98,1.),smoothstep(2750.,2850.,h));gl_FragColor=vec4(c,1.);}`}));m.frustumCulled=false;m.renderOrder=-5;scene.add(m)}
// --- 共通部品 ---
const[ctx,far,tr,tm,atlas]=await Promise.all([load('common/context.glb'),load('common/far.glb'),load('common/trees.glb'),load('common/tree_models.glb'),new THREE.TextureLoader().loadAsync(D+'common/tree_atlas.webp').catch(()=>null)]);
scene.add(dress(ctx,1),dress(far,2));
// --- 樹木：近く＝立体、遠く＝板絵 ---
const node=n=>tm.scene.getObjectByName(n),sp=(()=>{let r;tr.scene.traverse(o=>{if(o.isPoints)r=o});return r})();sp.updateMatrixWorld();
const spots=[];{const p=sp.geometry.attributes.position,t=sp.geometry.attributes._tree,v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(sp.matrixWorld);spots.push([v.x,v.y,v.z,t.getX(i)/10,t.getY(i),t.getZ(i),(Math.sin(i*12.9898)*43758.5453%1+1)%1])}}
const NEAR=q.has('near')?+q.get('near'):120,CAP=260,TV=`attribute vec4 iP;attribute vec3 iQ;uniform float uEx;varying float vK,vS,vT;varying vec2 vXZ;varying vec3 vP;`;
const TF=COMMON+`varying float vK,vS,vT;varying vec2 vXZ;varying vec3 vP;varying vec2 vU;varying vec3 vN;
#ifdef BILL
uniform sampler2D uT;
#endif
void main(){float s=vS,tr=vT;
#ifdef BILL
 vec4 k=texture2D(uT,vU);if(k.a<.5)discard;s=k.r;tr=k.g;
#else
 s=clamp(vS*.75+.30*dot(normalize(vN),uSun),0.,1.);
#endif
 vec3 a=mix(vec3(.13,.40,.24),vec3(.10,.33,.25),step(1.,vK)),b=mix(vec3(.27,.60,.25),vec3(.19,.49,.29),step(1.,vK)),c=mix(vec3(.52,.79,.32),vec3(.36,.65,.33),step(1.,vK));
 float j=fract(vK)*.10-.05;vec3 o=mix(a,b,smoothstep(.44,.56,s+j));o=mix(o,c,smoothstep(.70,.80,s+j));o=mix(o,vec3(.42,.31,.22)*(s+.35),step(.5,tr));
 gl_FragColor=vec4(tone(o,dLine(vXZ),distance(vP,cameraPosition),5200.),1.);}`;
const inst=(geo,cap)=>{const g=new THREE.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);g.setAttribute('iP',new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4));g.setAttribute('iQ',new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3));g.instanceCount=0;return g};
const near=['broad','conifer'].map(n=>{const o=node(n);o.updateMatrixWorld();const geo=o.geometry.clone();
  // 量子化された頂点を元の大きさへ
  const p=geo.attributes.position,a=new Float32Array(p.count*3),v=new THREE.Vector3();for(let i=0;i<p.count;i++)v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray(a,i*3);geo.setAttribute('position',new THREE.BufferAttribute(a,3));
  const m=new THREE.Mesh(inst(geo,CAP),new THREE.ShaderMaterial({uniforms:G,side:THREE.DoubleSide,vertexShader:TV+`attribute vec4 color;varying vec2 vU;varying vec3 vN;void main(){float c=cos(iQ.y*6.28),s=sin(iQ.y*6.28);vec3 p=position*iP.w;p.xz=mat2(c,s,-s,c)*p.xz*(1.+iQ.y*.25);vN=normal;vN.xz=mat2(c,s,-s,c)*vN.xz;vec3 w=vec3(iP.x,${BASE}.+(iP.y-${BASE}.)*uEx-.3,iP.z)+p;vS=color.r;vT=color.g;vK=iQ.x+iQ.y*.99;vXZ=iP.xz;vP=w;vU=vec2(0.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:TF}));m.frustumCulled=false;scene.add(m);return m});
const quad=new THREE.BufferGeometry();quad.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));quad.setIndex([0,1,2,0,2,3]);
const bill=new THREE.Mesh(inst(quad,spots.length),new THREE.ShaderMaterial({defines:{BILL:1},uniforms:{...G,uT:{value:atlas},uTop:{value:0}},side:THREE.DoubleSide,vertexShader:TV+`uniform float uTop;varying vec2 vU;varying vec3 vN;void main(){vec3 o=vec3(iP.x,${BASE}.+(iP.y-${BASE}.)*uEx-.3,iP.z);vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 vec3 w=uTop>.5?o+vec3(0.,iP.w*.6,0.)+(r*position.x+u*(position.y-.5))*iP.w:o+r*position.x*iP.w*(1.+iQ.y*.25)+vec3(0.,position.y*iP.w,0.);
 vS=1.;vT=0.;vK=iQ.x+iQ.y*.99;vXZ=iP.xz;vP=w;vN=vec3(0.,1.,0.);vU=vec2((position.x+.5+iQ.x+uTop*2.)/4.,position.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:TF}));bill.frustumCulled=false;if(atlas)scene.add(bill);
let last=new THREE.Vector3(1e9,0,0),dirty=true,showEst=true,wasTop=null;
function lod(){const dir=cam.getWorldDirection(new THREE.Vector3()),top=dir.y<-.8;if(!dirty&&wasTop===top&&last.distanceTo(cam.position)<6)return;dirty=false;wasTop=top;last.copy(cam.position);bill.material.uniforms.uTop.value=top?1:0;
  const nr=[],p=cam.position,fl=Math.hypot(dir.x,dir.z)||1,fx=dir.x/fl,fz=dir.z/fl;const c=[0,0],B=bill.geometry;let b=0;
  for(const s of spots){if(!showEst&&s[4]!==1&&s[4]!==3)continue;const d=Math.hypot(s[0]-p.x,s[1]-p.y,s[2]-p.z);if(!top){if(d<24)continue;const f=(s[0]-p.x)*fx+(s[2]-p.z)*fz;if(f>0&&f<60&&Math.abs((s[0]-p.x)*fz-(s[2]-p.z)*fx)<5)continue} // カメラ直前と、視線の正面60mまでを塞ぐ木は描かない
    if(d<NEAR&&!top)nr.push([d,s]);else{B.attributes.iP.setXYZW(b,s[0],s[1],s[2],s[3]);B.attributes.iQ.setXYZ(b++,s[5],s[6],s[4])}}
  nr.sort((a,b)=>a[0]-b[0]).forEach(([,s])=>{const k=s[5],g=near[k].geometry;if(c[k]<CAP){g.attributes.iP.setXYZW(c[k],s[0],s[1],s[2],s[3]);g.attributes.iQ.setXYZ(c[k]++,s[5],s[6],s[4])}else{B.attributes.iP.setXYZW(b,s[0],s[1],s[2],s[3]);B.attributes.iQ.setXYZ(b++,s[5],s[6],s[4])}});
  near.forEach((m,k)=>{m.geometry.instanceCount=c[k];m.geometry.attributes.iP.needsUpdate=m.geometry.attributes.iQ.needsUpdate=true});B.instanceCount=b;B.attributes.iP.needsUpdate=B.attributes.iQ.needsUpdate=true}
// --- ホール ---
let cur=null,hole=null,view='tee',gsel=null,busy=0;const cache=new Map();
const Y=z=>BASE+(z-BASE)*G.uEx.value,V=(p,z)=>new THREE.Vector3(p[0],Y(z),-p[1]);
async function setHole(n){const t=++busy;n=(n+17)%18+1;const h=C.holes[n];let g=cache.get(n);if(!g){g=dress(await load(h.file),0);cache.set(n,g);if(cache.size>4){const k=[...cache.keys()].find(k=>k!==n&&cache.get(k)!==cur);cache.get(k).traverse(o=>o.geometry?.dispose());cache.delete(k)}}if(t!==busy)return;
  if(cur)scene.remove(cur);scene.add(cur=g);hole=h;gsel=null;const L=h.focus.line;L.forEach((p,i)=>G.uLine.value[i].set(p[0],-p[1]));G.uN.value=L.length;G.uR.value=h.focus.r;ui();setView(view)}
function setView(v){view=v;const h=hole,c=h.cams[v];cam.up.set(0,1,0);
  if(c){cam.position.copy(V(c.p,c.ground));cam.position.y+=c.eye;const g=gsel&&v==='green'?h.greens.find(x=>x.id===gsel).p:[...c.at,c.atZ];ctl.target.copy(V(g,g[2]))}
  else{const b=new THREE.Box2();h.focus.line.forEach(p=>b.expandByPoint(new THREE.Vector2(...p)));const m=b.getCenter(new THREE.Vector2()),L=h.line,a=L[0],z=L.at(-1),dx=z[0]-a[0],dy=z[1]-a[1],l=Math.hypot(dx,dy),gz=(h.greens[0].p[2]+h.tees[0].p[2])/2;
    ctl.target.copy(V([m.x,m.y],gz));if(v==='top'){cam.position.set(m.x-dx/l*.5,Y(gz)+l*1.25+110,-m.y+dy/l*.5)}else cam.position.copy(V([a[0]-dx/l*150,a[1]-dy/l*150],h.tees[0].p[2])).add(new THREE.Vector3(0,130,0))}
  ctl.update();dirty=true;ui();draw()}
// 旗はモデルに焼き込まず、ここで重ねる。左右2グリーンは選ぶまで両方「未確定」
const pole=new THREE.CylinderGeometry(.035,.035,2.6,6).translate(0,1.3,0),flag=new THREE.BufferGeometry();flag.setAttribute('position',new THREE.Float32BufferAttribute([0,2.6,0,1.05,2.27,0,0,1.95,0],3));
const flags=[0,1].map(()=>{const g=new THREE.Group(),b=c=>new THREE.MeshBasicMaterial({color:col(c),side:THREE.DoubleSide,transparent:true});g.add(new THREE.Mesh(pole,b(0xffffff)),new THREE.Mesh(flag,b(0xe23b2e)));scene.add(g);const e=document.createElement('div');e.className='f';$('flags').append(e);return{g,e}});
function labels(){flags.forEach(({g,e},i)=>{const x=hole?.greens[i];g.visible=!!x&&(!gsel||gsel===x.id);e.hidden=!g.visible;e.style.display=g.visible?'':'none';if(!g.visible)return;const p=V(x.p,x.p[2]),d=p.distanceTo(cam.position),s=Math.max(1,d/70);g.position.copy(p);g.scale.setScalar(s);g.quaternion.setFromAxisAngle(cam.up,Math.atan2(cam.position.x-p.x,cam.position.z-p.z));
  const u=hole.greens.length>1&&!gsel;g.children.forEach(m=>m.material.opacity=u?.55:1);e.className='f'+(u?' q':'');e.textContent=hole.greens.length>1?(x.id==='L'?'左':'右')+(u?' 未確定':''):'グリーン中心';
  const v=p.clone();v.y+=2.9*s;v.project(cam);const W=ST.clientWidth,H=ST.clientHeight;if(v.z>1){e.style.display='none';return}const w=e.offsetWidth,X=(v.x+1)/2*W,Yp=(1-v.y)/2*H,off=u?(i?6:-w-6):-w/2;e.style.transform=`translate(${Math.min(W-w-4,Math.max(4,X+off))}px,${Yp-20}px)`})}
function ui(){const h=hole;if(!h)return;const g=h.greens,u=g.length>1&&!gsel,y=(gsel?g.filter(x=>x.id===gsel):g).map(x=>(g.length>1?(x.id==='L'?'左':'右'):'')+x.geomYd.along).join('／');
  $('t').innerHTML=`<b>${h.n}番</b> Par ${h.par}<div class="d"><span>公式 <b>${h.official.yd}</b>Y<small>${h.official.verified?'':'※'}</small></span><span><small>幾何（参考）</small> ${y}Y</span></div>`;
  $('note').textContent=[!h.official.verified&&'※公式ヤードは未照合',C.dem!=='gsi'&&'標高は仮データ',h.missing.includes('fairway')&&'FW形状データなし'].filter(Boolean).join('／');
  $('gr').hidden=g.length<2;seg('gr',g.length<2?[]:[['','当日未確定'],...g.map(x=>[x.id,x.label])],gsel||'',k=>{gsel=k||null;view==='green'?setView('green'):(ui(),draw())});
  seg('vw',[['tee','ティー'],['green','グリーン'],['all','全体'],['top','真上']],view,setView);seg('ex',[[1,'高さ×1.0'],[1.15,'×1.15'],[1.3,'×1.3']],G.uEx.value,setEx)}
function seg(id,o,v,f){$(id).replaceChildren(...o.map(([k,t])=>{const b=document.createElement('button');b.textContent=t;b.setAttribute('aria-pressed',k===v);b.onclick=()=>f(k);return b}))}
function setEx(v){G.uEx.value=v;setView(view)}
$('prev').onclick=()=>setHole(hole.n-1);$('next').onclick=()=>setHole(hole.n+1);$('est').onclick=e=>{showEst=!showEst;e.target.setAttribute('aria-pressed',showEst);dirty=true;draw()};
$('cr').innerHTML='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>（ODbL・Overture Maps経由）／'+(C.dem==='gsi'?'標高：<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>（標高タイル・シームレス空中写真）を加工して作成':'標高（仮）：© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA')+'／遠景：<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>（SRTMほか）';
function size(){const w=ST.clientWidth,h=ST.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?52:44;cam.updateProjectionMatrix();dirty=true;draw()}
new ResizeObserver(size).observe(ST);renderer.domElement.addEventListener('webglcontextrestored',draw);
if(q.has('ex'))G.uEx.value=+q.get('ex');view=q.get('v')||'tee';await setHole(+(q.get('h')||1));size();setView(view);
window.V3={setHole,setView,setEx,setGreen:k=>{gsel=k;setView(view)},get frames(){return frames},info:()=>({...renderer.info.render,near:near.map(m=>m.geometry.instanceCount),bill:bill.geometry.instanceCount}),C,cam,near,scene,renderer,THREE,ready:true};
