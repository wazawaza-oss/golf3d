/* golf3d — model: the course as 3D shapes (fairways, greens, bunkers, cart paths, woods, trees), drawn inside the map for the courses
   that have them (ART_COURSES with `model`, js/art.js; now only 箱根園, made by the project https://github.com/wazawaza-oss/hakone3d).
   It is one MapLibre custom layer under the rings and lines, so pin, GPS, marks, 2D / 3D, views and the crosshair stay the
   map's own. In 3D the shapes stand at their real height (the same GSI 5 m mesh the map's ground uses, times 3Dの高低差); in 2D
   they are pressed flat. The same files serve every map design: only colours and textures (MODEL_LOOK) change.
   - common.glb: the whole club, coarse · hNN.glb: one hole, finer; it replaces the common ground inside the hole's strip (`cut`)
   - trees.glb: tree spots (about 1,200 on the course found in the photo; the rest fill the woods of the map data)
   - greens.json: outlines of the greens, an ordinary map line
   Files come through the tile cache (tileBlob), so once seen — or saved with マップを端末に保存 — they show with no signal. three.js
   (js/vendor, MIT) is loaded only when such a course is on screen. If anything fails the photo map stays and a message says so.
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

// colours per design: [a, b, stripe width in m] (a / b: stripes, or patches where there is no width); over = laid over the photo, see-through
const MODEL_LOOK = {
  illust: { shade: 1, patch: 1, line: ['#ffffff', .75], tree: [['#1f6a3c', '#45983f', '#85c952'], ['#1b5540', '#317d4a', '#5ca655']],
    rough: ['#5aa83a', '#67b541'], fairway: ['#74cc45', '#8fdf58', 9], green: ['#a4ea78', '#97e06b', 2.2], tee: ['#86d957', '#79cd4c', 2], bunker: ['#f8ebc4', '#f3e2b3'],
    path: ['#ddd6c6', '#d6cfbe'], road: ['#a9b0b4', '#a2a9ad'], water: ['#3fa0dc', '#56b1e6'], wood: ['#3d8a3c', '#479642'] },
  aerial: { over: 1, shade: .5, patch: 0, line: ['#ffffff', .9],
    fairway: ['#7fe04a', '#9df06a', 9, .34], green: ['#b9ff7d', '#a5f56a', 2.2, .55], tee: ['#a6f56e', '#93e65c', 2, .5], bunker: ['#fff0c4', '#f7e3b0', 0, .75], path: ['#f3ead6', '#efe5cf', 0, .55], water: ['#3fa0dc', '#56b1e6', 0, .5] },
  flat: { shade: .3, patch: 0, line: ['#3f6b3a', .9], tree: [['#7ea37b', '#7ea37b', '#7ea37b'], ['#6f966e', '#6f966e', '#6f966e']],
    rough: ['#d3eaa6', '#d3eaa6'], fairway: ['#b3dd7c', '#b3dd7c'], green: ['#e3f7b4', '#e3f7b4'], tee: ['#a5d36c', '#a5d36c'], bunker: ['#f7dfc4', '#f7dfc4'],
    path: ['#f4f1e6', '#f4f1e6'], road: ['#c5cac8', '#c5cac8'], water: ['#8cc8f0', '#8cc8f0'], wood: ['#8fb18b', '#8fb18b'] },
  navi: { shade: .65, patch: 0, line: ['#ffffff', 1], tree: [['#1d3d27', '#28532f', '#376b3b'], ['#1a3724', '#234a2c', '#305f36']],
    rough: ['#5c9c42', '#5c9c42'], fairway: ['#84c254', '#95cf62', 12], green: ['#b6e67c', '#b6e67c'], tee: ['#a4d870', '#a4d870'], bunker: ['#ffffff', '#f4f4f0'],
    path: ['#cfd3cf', '#cfd3cf'], road: ['#8d9698', '#8d9698'], water: ['#2f7ec9', '#3a8ad4'], wood: ['#2c5a35', '#2c5a35'] },
  pixel: { px: 5, shade: 1.1, patch: 1.6, line: null, tree: [['#12351f', '#1f5a2c', '#3f8a3a'], ['#0f2b22', '#1a4a2e', '#2f7040']],
    rough: ['#4d9a3c', '#62ad45'], fairway: ['#8fd44c', '#b0e565', 10], green: ['#d6f58c', '#c4ec78', 4], tee: ['#b6e868', '#a4da58', 4], bunker: ['#f8dc90', '#eec878'],
    path: ['#d8c8a0', '#ccba90'], road: ['#8a8f98', '#7d828c'], water: ['#2f62d0', '#4a86e8'], wood: ['#1f5a2c', '#246632'] }
};
const MODEL_BIAS = 3;      // metres: the shapes are pushed this far back in depth, so rings and lines (drawn on the map's own ground) lie on top
const MODEL_CAPS = 6;
const modelURL = (c, f) => new URL(`${c.dir}model/${f}?v=${c.ver}`, location.href).href;
const modelLib = () => new URL('js/vendor/three-app.min.js?v=1', location.href).href;
const holeFile = no => `h${String(no).padStart(2, '0')}.glb`;
const MODEL_TREES = 'trees.bin';  // tree spots for the designs without `tree` here (js/scene.js draws them)
const MODEL_COMMON = ['common.glb', 'trees.glb', 'trees.webp', 'greens.json'];

let mdl = null;            // what is built: { c, three objects…, holes: Map no → group | 'busy' | 'none' }
let mdlWant = null;        // { c, id } the course and design wanted now, or null
let mdlBusy = false, mdlFail = 0;
const mdlTold = new Set();  // messages already shown (once each until it works again)
const modelTrees = () => !!(mdl && mdlWant && mdl.ready && MODEL_LOOK[mdlWant.id].tree && treesOn());  // its own trees instead of the ones found in the photo
const modelLook = () => !!mdlWant && !MODEL_LOOK[mdlWant.id].over;  // the ground is drawn, not photographed
function modelTell(key, msg) { if (!mdlTold.has(key)) { mdlTold.add(key); toast(msg, 6000); } }

async function modelBytes(c, f) { const b = await tileBlob(modelURL(c, f)); if (!b) throw new Error(f); return b; }
async function modelThree() {
  const b = await tileBlob(modelLib()); if (!b) throw new Error('three');
  const u = URL.createObjectURL(new Blob([b], { type: 'text/javascript' }));
  try { return await import(u); } finally { URL.revokeObjectURL(u); }
}

/* called by artSync (js/art.js) on every refresh: c = the course with shapes, id = the design; null = none wanted */
function modelSync(c, id) {
  mdlWant = c && MODEL_LOOK[id] ? { c, id } : null;
  if (!mdlWant) { if (mdl) { mdl.show(false); treesShow(); } return; }
  if (!mdl) { modelBuild(); return; }
  mdl.look(id); mdl.show(true); mdl.hole(); treesShow();
}
async function modelBuild() {
  if (mdlBusy || Date.now() - mdlFail < 15000) return;
  mdlBusy = true; const c = mdlWant.c;
  try {
    const [T, ground, trees, atlas, outline] = await Promise.all([modelThree(), ...MODEL_COMMON.map(f => modelBytes(c, f))]);
    const load = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder), parse = async b => (await load.parseAsync(await b.arrayBuffer(), '')).scene;
    mdl = modelMake(c, T, parse, await parse(ground), await parse(trees), await createImageBitmap(atlas), JSON.parse(await outline.text()));
    mdlTold.delete('build');
  } catch (e) {
    console.warn('model', e); mdlFail = Date.now(); mdlBusy = false; mdl = null;
    modelTell('build', navigator.onLine === false ? '電波がないため、コースの3Dデータを読み込めません。写真の地図で表示します' : 'コースの3Dデータを読み込めませんでした。写真の地図で表示します');
    return;
  }
  mdlBusy = false;
  if (mdlWant) modelSync(mdlWant.c, mdlWant.id); else mdl.show(false);
}
addEventListener('online', () => { mdlFail = 0; if (mapReady) refresh(); });

/* metres east / south of the club's centre → the map's Mercator square, by the true size of a degree there (WGS84) */
function modelFrame(preset) {
  const la = rad(preset.center[1]), w = Math.sqrt(1 - .00669438002 * Math.sin(la) ** 2), nr = 6378137 / w, mr = 6378137 * (1 - .00669438002) / w ** 3;
  return { kx: 1 / (2 * Math.PI * nr * Math.cos(la)), ky: 1 / (2 * Math.PI * mr * Math.cos(la)), ox: lng2x(preset.center[0], 0), oy: lat2y(preset.center[1], 0) };
}
/* the course's checked trees (none on fairways, greens, tees, paths or ponds, except big ones seen in the photo) as js/scene.js
   wants them: [[lng, lat], radius, turn, height, colour]; none when the file cannot be read: never trees nobody checked */
async function modelTreeSpots(c) {
  try {
    const { kx, ky, ox, oy } = modelFrame(PRESETS.find(p => p.id === c.id)), a = new Int16Array(await (await modelBytes(c, MODEL_TREES)).arrayBuffer()), out = [];
    for (let i = 0; i < a.length; i += 4) {
      const h = a[i + 2] / 10, x = ox + a[i] / 10 * kx, y = oy - a[i + 1] / 10 * ky;
      out.push([[x * 360 - 180, deg(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))))], h * (a[i + 3] ? .24 : .38), hash(a[i], a[i + 1], 5) * Math.PI, h, Math.floor(hash(a[i], a[i + 1], 6) * TREE_COLORS.length)]);
    }
    mdlTold.delete('trees'); return out;
  } catch (e) { modelTell('trees', '木のデータを読み込めないため、木を表示していません。電波の良い所で開き直してください'); return []; }
}
function modelMake(c, T, parse, ground, treeSrc, atlas, outline) {
  const preset = PRESETS.find(p => p.id === c.id), V4 = () => new T.Vector4(), lin = h => new T.Color().setHex(parseInt(h.slice(1), 16), T.LinearSRGBColorSpace);
  const { kx, ky, ox, oy } = modelFrame(preset);
  const local = p => [(lng2x(p[0], 0) - ox) / kx, (lat2y(p[1], 0) - oy) / ky];  // [lng, lat] → [east, south]
  const U = { uCam: { value: new T.Vector3() }, uRight: { value: new T.Vector3(1, 0, 0) }, uEx: { value: 1 }, uY: { value: 1 }, uFlat: { value: 0 }, uShade: { value: 1 }, uPatch: { value: 1 }, uTree: { value: new T.Vector2(1, 1) },
    uCut: { value: Array.from({ length: 8 }, () => new T.Vector2()) }, uCutN: { value: 0 }, uCutR: { value: 60 },
    uCap: { value: Array.from({ length: MODEL_CAPS }, V4) }, uCapR: { value: new Float32Array(MODEL_CAPS) }, uCapN: { value: 0 }, uP: { value: new T.Matrix4() } };
  const FADE = `uniform vec4 uCap[${MODEL_CAPS}];uniform float uCapR[${MODEL_CAPS}];uniform int uCapN;
float seg(vec2 p,vec2 a,vec2 b){b-=a;return length(p-a-b*clamp(dot(p-a,b)/max(dot(b,b),.01),0.,1.));}
vec3 tone(vec3 c,vec2 p){if(uCapN==0)return c;float d=1e9;for(int i=0;i<${MODEL_CAPS};i++){if(i>=uCapN)break;d=min(d,seg(p,uCap[i].xy,uCap[i].zw)-uCapR[i]);}
 vec3 g=mix(vec3(dot(c,vec3(.3,.59,.11))),vec3(.965,.973,.957),.38);return mix(c,mix(g,c,.10),smoothstep(0.,${FADE_W}.,d));}`;
  // depth of a point MODEL_BIAS metres farther from the eye
  const VERT = `uniform mat4 uP;uniform vec3 uCam;uniform float uEx,uY;varying vec3 vN;varying vec2 vW,vU;varying float vS;
#ifdef SHADE
attribute vec4 color;
#endif
void main(){vec3 p=(modelMatrix*vec4(position,1.)).xyz;p.y*=uY;vW=p.xz;vN=normal;vS=1.;vU=vec2(0.);
#ifdef SHADE
vS=color.r;
#endif
#ifdef STRIPE
vU=uv*vec2(1000.,200.);
#endif
gl_Position=uP*vec4(p,1.);if(uEx>0.){vec4 b=uP*vec4(p+normalize(p-uCam)*${MODEL_BIAS}.,1.);gl_Position.z=b.z/b.w*gl_Position.w;}}`;
  const FRAG = FADE + `uniform vec2 uCut[8];uniform int uCutN;uniform float uCutR,uShade,uPatch,uW,uA,uOuter;uniform vec3 uC0,uC1,uSh;varying vec3 vN;varying vec2 vW,vU;varying float vS;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){if(uOuter>.5&&uCutN>0){float d=1e9;for(int i=0;i<7;i++){if(i>=uCutN-1)break;d=min(d,seg(vW,uCut[i],uCut[i+1]));}if(d<uCutR-1.5)discard;}
 vec3 c=uC0;
#ifdef STRIPE
 if(uW>0.){float a=fwidth(vU.x)/uW,s=clamp((abs(fract(vU.x/uW*.5)-.5)*2.-.5)/max(a,.02)+.5,0.,1.);c=mix(uC0,uC1,mix(s,.5,clamp(a*1.6-.4,0.,1.)));}else
#endif
 if(uPatch>0.)c=mix(uC0,uC1,smoothstep(.36,.64,ns(vW/19.)*.65+ns(vW/5.)*.35));
 float l=dot(normalize(vN),normalize(vec3(-.55,.70,.45))),t=smoothstep(.36,.46,l)*.55+smoothstep(.62,.74,l)*.45;
 vec3 k=mix(vec3(.66,.76,.88),vec3(1.04,1.03,.98),t)*mix(uSh,vec3(1.),clamp((vS-.70)/.30,0.,1.));
 gl_FragColor=vec4(tone(c*mix(vec3(1.),k,uShade),vW),uA);}`;
  const scene = new T.Scene(), cam = new T.Camera(), mats = {};
  const mat = (name, outer, shade) => {
    const k = name + outer + shade; if (mats[k]) return mats[k];
    const strip = ['fairway', 'green', 'tee'].includes(name);
    const m = mats[k] = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide, defines: { ...(shade && { SHADE: 1 }), ...(strip && { STRIPE: 1 }) },
      uniforms: { ...U, uC0: { value: lin('#ffffff') }, uC1: { value: lin('#ffffff') }, uW: { value: 0 }, uA: { value: 1 }, uOuter: { value: outer ? 1 : 0 },
        uSh: { value: name === 'bunker' ? new T.Vector3(.86, .76, .60) : new T.Vector3(.60, .72, .80) } } });
    m.userData.name = name; paint(m); return m;
  };
  let lookId = 'illust';
  function paint(m) {
    const L = MODEL_LOOK[lookId], q = L[m.userData.name];
    m.colorWrite = !!q;      // over the photo, the ground itself only writes depth (hills hide what is behind them)
    if (q) { m.uniforms.uC0.value.copy(lin(q[0])); m.uniforms.uC1.value.copy(lin(q[1])); m.uniforms.uW.value = q[2] || 0; }
    const a = q && L.over ? q[3] : 1; m.uniforms.uA.value = a; m.transparent = a < 1;
  }
  const dress = (g, outer) => { g.traverse(o => { if (o.isMesh) { o.material = mat(o.name.replace(/_\d+$/, ''), outer, !!o.geometry.attributes.color); o.frustumCulled = false; } }); g.updateMatrixWorld(true); return g; };
  scene.add(dress(ground, true));

  /* trees: one upright picture each (2D: a round top seen from above), 9,600 in one draw */
  let spots = null; treeSrc.updateMatrixWorld(true); treeSrc.traverse(o => { if (o.isPoints) spots = o; });
  const pos = spots.geometry.attributes.position, info = spots.geometry.attributes._tree,  // height × 10, where it comes from, kind (1 = fir)
    nT = pos.count, iP = new Float32Array(nT * 4), iQ = new Float32Array(nT * 2), v = new T.Vector3();
  for (let i = 0; i < nT; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(spots.matrixWorld); iP.set([v.x, v.y, v.z, info.getX(i) / 10], i * 4); iQ.set([info.getZ(i), (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1], i * 2); }
  const quad = new T.InstancedBufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  quad.setAttribute('iP', new T.InstancedBufferAttribute(iP, 4)); quad.setAttribute('iQ', new T.InstancedBufferAttribute(iQ, 2)); quad.instanceCount = nT;
  const tex = new T.Texture(atlas); tex.flipY = false; tex.needsUpdate = true;
  const treeMat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...U, uT: { value: tex }, uTC: { value: Array.from({ length: 6 }, () => lin('#ffffff')) } },
    vertexShader: `uniform mat4 uP;uniform vec3 uRight;uniform float uEx,uFlat,uY;uniform vec2 uTree;attribute vec4 iP;attribute vec2 iQ;varying vec2 vU,vW;varying float vK,vJ;
void main(){float s=iP.w*uTree.x;vec3 o=iP.xyz;o.y*=uY;vW=o.xz;vK=iQ.x;vJ=iQ.y;
 if(uFlat>.5)o+=vec3(position.x,0.,position.y-.5)*s*.85;
 else o+=uRight*position.x*s*(1.+iQ.y*.25)+vec3(0.,(position.y*s*uTree.y-.3)/uEx,0.);
 vU=vec2((position.x+.5+iQ.x+uFlat*2.)/4.,1.-position.y);gl_Position=uP*vec4(o,1.);}`,
    fragmentShader: FADE + `uniform sampler2D uT;uniform vec3 uTC[6];varying vec2 vU,vW;varying float vK,vJ;
void main(){vec4 k=texture2D(uT,vU);if(k.a<.5)discard;int b=vK>.5?3:0;float s=k.r+vJ*.10-.05;vec3 c0=b==0?uTC[0]:uTC[3],c1=b==0?uTC[1]:uTC[4],c2=b==0?uTC[2]:uTC[5];
 vec3 o=mix(c0,c1,smoothstep(.44,.56,s));o=mix(o,c2,smoothstep(.70,.80,s));o=mix(o,vec3(.42,.31,.22)*(k.r+.35),step(.5,k.g));gl_FragColor=vec4(tone(o,vW),1.);}` });
  const treeMesh = new T.Mesh(quad, treeMat); treeMesh.frustumCulled = false; treeMesh.renderOrder = 5; scene.add(treeMesh);

  const holes = new Map(); let shown = null, renderer = null, rt = null, blit = null, broken = false;
  const layer = { id: 'model', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) { renderer = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); renderer.autoClear = false; renderer.outputColorSpace = T.LinearSRGBColorSpace; },
    onRemove() { renderer = null; },
    render(gl, _m, o) {
      if (!renderer || broken || !o || !o.modelViewProjectionMatrix) return;
      try { draw(gl, o); }
      catch (e) { broken = true; console.warn('model', e); setTimeout(() => { modelTell('draw', 'この端末ではコースの3Dを描けませんでした。写真の地図で表示します'); api.show(false); }); }
    } };
  const M4 = (...a) => new T.Matrix4().set(...a);
  function draw(gl, o) {
    const ex = S.is3D ? exag() : 0, ws = 512 * 2 ** map.getZoom(), b = rad(map.getBearing());
    // the map's own matrix takes world pixels and metres of height; kept in doubles until the very end
    const P = U.uP.value.fromArray(o.modelViewProjectionMatrix).multiply(M4(ws * kx, 0, 0, ws * ox, 0, 0, ws * ky, ws * oy, 0, ex, 0, 0, 0, 0, 0, 1));
    // until the map has its own ground heights (just switched to 3D, or no signal) its ground lies at 0 m: the shapes lie there too
    const up = ex > 0 && modelGround(); if (ex) modelGroundWait(up);
    U.uEx.value = ex; U.uY.value = up ? 1 : 0; U.uFlat.value = ex ? 0 : 1; U.uRight.value.set(Math.cos(b), 0, Math.sin(b)); U.uTree.value.set(treeK('treeSize'), treeK('treeHeight'));
    if (ex) { const e = new T.Vector4(0, 0, 1, 0).applyMatrix4(P.clone().invert()); U.uCam.value.set(e.x / e.w, e.y / e.w, e.z / e.w); }
    const f = focus; U.uCapN.value = f ? Math.min(f.caps.length, MODEL_CAPS) : 0;
    if (f) f.caps.slice(0, MODEL_CAPS).forEach((k, i) => { U.uCap.value[i].set(...local(k.a), ...local(k.b)); U.uCapR.value[i] = k.r; });
    treeMesh.visible = modelTrees();
    scene.traverse(x => { if (x.material) x.material.depthTest = x.material.depthWrite = up || (!!ex && x === treeMesh); });
    const L = MODEL_LOOK[lookId], cv = gl.canvas, W = cv.width, H = cv.height;
    renderer.resetState(); renderer.setPixelRatio(1); renderer.setViewport(0, 0, W, H);
    gl.depthMask(true); gl.clearDepth(1);
    if (L.px) {              // ドット絵: drawn small, then enlarged without smoothing, with its depth
      const q = Math.max(2, Math.round(L.px * W / Math.max(1, cv.clientWidth) * .8)), w2 = Math.ceil(W / q), h2 = Math.ceil(H / q);
      if (!rt || rt.width !== w2 || rt.height !== h2) {
        if (rt) { rt.depthTexture.dispose(); rt.dispose(); }
        rt = new T.WebGLRenderTarget(w2, h2, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(w2, h2, T.UnsignedIntType) });
      }
      if (!blit) {
        blit = new T.Scene(); const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, uniforms: { t: { value: null }, z: { value: null }, d: { value: 0 } },
          vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader: 'varying vec2 v;uniform sampler2D t,z;uniform float d;void main(){vec4 c=texture2D(t,v);if(c.a<.5)discard;gl_FragColor=vec4(floor(c.rgb*15.+.5)/15.,1.);gl_FragDepth=d>.5?texture2D(z,v).r:0.;}' }));
        m.frustumCulled = false; blit.add(m); blit.m = m.material;
      }
      renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(true, true, false); renderer.render(scene, cam);
      renderer.setRenderTarget(null); renderer.setViewport(0, 0, W, H); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      blit.m.uniforms.t.value = rt.texture; blit.m.uniforms.z.value = rt.depthTexture; blit.m.uniforms.d.value = up ? 1 : 0; blit.m.depthTest = blit.m.depthWrite = up;
      renderer.render(blit, cam);
    } else { gl.clear(gl.DEPTH_BUFFER_BIT); renderer.render(scene, cam); }
    renderer.resetState();
  }

  const api = { c, ready: true, holes,
    look(id) {
      if (id === lookId) return; lookId = id; const L = MODEL_LOOK[id];
      Object.values(mats).forEach(paint); api.uni(); map.triggerRepaint();
      if (L.line && map.getLayer('greens')) { map.setPaintProperty('greens', 'line-color', L.line[0]); map.setPaintProperty('greens', 'line-opacity', L.line[1]); }
    },
    uni() { const L = MODEL_LOOK[lookId]; U.uShade.value = L.shade; U.uPatch.value = L.patch; if (L.tree) L.tree.flat().forEach((h, i) => treeMat.uniforms.uTC.value[i].copy(lin(h))); },
    show(on) {
      const L = MODEL_LOOK[lookId]; on = on && !broken;
      if (on && !map.getLayer('model')) {
        map.addLayer(layer, map.getLayer('greens') ? 'greens' : 'rings');
        if (!map.getSource('greens')) map.addSource('greens', { type: 'geojson', data: outline });
        if (!map.getLayer('greens')) map.addLayer({ id: 'greens', type: 'line', source: 'greens', layout: { 'line-join': 'round' }, paint: { 'line-color': (L.line || ['#ffffff'])[0], 'line-width': 1.6, 'line-opacity': (L.line || [0, 0])[1] } }, 'rings');
      }
      ['model', 'greens'].forEach(id => { if (map.getLayer(id)) { const vis = on && (id === 'model' || L.line) ? 'visible' : 'none'; if (map.getLayoutProperty(id, 'visibility') !== vis) map.setLayoutProperty(id, 'visibility', vis); } });
    },
    // the finer mesh of the hole on screen; the one after it is fetched ahead
    async hole() {
      const q = presetHole(hole()), no = q ? q.no : 0;
      const use = () => {
        const g = holes.get(no), ok = g && g !== 'busy';
        if (shown && shown !== g) scene.remove(shown);
        shown = ok ? g : null; if (ok && !g.parent) scene.add(g);
        U.uCutN.value = ok ? q.cut.line.length : 0; if (ok) { q.cut.line.forEach((p, i) => U.uCut.value[i].set(p[0], -p[1])); U.uCutR.value = q.cut.r; }
        map.triggerRepaint();
      };
      use();
      if (!q || holes.has(no)) { if (q && !no) use(); return; }
      holes.set(no, 'busy');
      try {
        const g = dress(await parse(await modelBytes(c, holeFile(no))), false);
        holes.set(no, g); mdlTold.delete('hole');
        for (const [k, x] of holes) { if (holes.size <= 4) break; if (k !== no && x !== 'busy' && x !== shown) { x.traverse(m => m.geometry && m.geometry.dispose()); holes.delete(k); } }
      } catch (e) {
        holes.delete(no);
        modelTell('hole', `${N}番の細かい3Dデータを読み込めませんでした（コースの形は表示できます）。電波の良い所で開くか、設定の「マップを端末に保存」をお使いください`);
        return;
      }
      if (mdl === api && mdlWant) { const now = presetHole(hole()); if (now && now.no === no) api.hole(); }
      tileBlob(modelURL(c, holeFile(no % preset.holes.length + 1))).catch(() => {});
    }
  };
  api.uni();
  return api;
}
// the phone took the drawing surface away (long time in the background): build it again from the saved files
map.on('webglcontextrestored', () => {
  if (!mdl) return;
  try { mdl.show(false); if (map.getLayer('model')) map.removeLayer('model'); } catch (e) {}
  mdl = null; mdlFail = 0; if (mapReady) refresh();
});
// does the map know the ground's height here? (the course lies 750–950 m up; without heights the map says 0)
const modelGround = () => (map.transform.elevation || 0) > 100;
let mdlGroundT = 0;
function modelGroundWait(up) {  // called for every picture drawn in 3D: still no heights after 6 s → say so, once
  if (up) { mdlTold.delete('ground'); clearTimeout(mdlGroundT); mdlGroundT = 0; return; }
  if (mdlGroundT) return;
  mdlGroundT = setTimeout(() => {
    mdlGroundT = 0;
    if (S.is3D && mdl && mdlWant && !modelGround()) modelTell('ground', '高低差のデータを読み込めないため、コースを平らに表示しています。電波の良い所で「マップを端末に保存」をしておくと、圏外でも3Dになります');
  }, 6000);
}
// files for マップを端末に保存: the shared ones and the holes asked for
const modelSaveList = (c, hs) => [modelLib(), ...[...MODEL_COMMON, MODEL_TREES].map(f => modelURL(c, f)), ...[...new Set(hs.map(presetHole).filter(Boolean).map(q => q.no))].map(no => modelURL(c, holeFile(no)))];
const modelFileBytes = url => /three-app/.test(url) ? 660000 : /\/model\/h\d\d/.test(url) ? 53000 : /\/model\/common/.test(url) ? 350000 : /\/model\//.test(url) ? 26000 : 0;  // about, for the size shown before saving
