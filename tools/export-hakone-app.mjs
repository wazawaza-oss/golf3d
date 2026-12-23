/* golf3d — made by hand, run by hand: copies what the app needs out of the 3D project (https://github.com/wazawaza-oss/hakone3d)
     node tools/export-hakone-app.mjs <folder of the 3D project, with its node_modules>
   writes  art/hakone-en/model/*  (meshes, trees, green outlines; needs the 3D project's build/trees.json, so run its build.sh first), js/vendor/three-app.min.js, js/presets.js.
   After running it: bump `ver` of hakone-en in js/art.js (phones keep the old files by address) and VERSION in sw.js. */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const src = path.resolve(process.argv[2] || '../hakone3d'), out = path.resolve(import.meta.dirname, '..');
const C = JSON.parse(fs.readFileSync(`${src}/dist/common/course.json`)), dst = `${out}/art/hakone-en/model`;
fs.mkdirSync(dst, { recursive: true }); fs.mkdirSync(`${out}/js/vendor`, { recursive: true });
fs.copyFileSync(`${src}/dist/common/context.glb`, `${dst}/common.glb`);
fs.copyFileSync(`${src}/dist/common/trees.glb`, `${dst}/trees.glb`);
fs.copyFileSync(`${src}/dist/common/tree_atlas.webp`, `${dst}/trees.webp`);
for (let n = 1; n <= 18; n++) { const f = `h${String(n).padStart(2, '0')}.glb`; fs.copyFileSync(`${src}/dist/holes/${f}`, `${dst}/${f}`); }

// three.js (MIT): only the parts js/model.js uses
const want = 'Camera,Color,DepthTexture,DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Float32BufferAttribute,LinearSRGBColorSpace,Matrix4,Mesh,NearestFilter,PlaneGeometry,Scene,ShaderMaterial,Texture,UnsignedIntType,Vector2,Vector3,Vector4,WebGLRenderTarget,WebGLRenderer';
execFileSync('npx', ['esbuild', '--bundle', '--minify', '--format=esm', '--legal-comments=eof', `--outfile=${out}/js/vendor/three-app.min.js`], { cwd: src, stdio: ['pipe', 'inherit', 'inherit'],
  input: `export {${want}} from 'three';export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';export {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';` });
fs.copyFileSync(`${src}/viewer/vendor/THREE-LICENSE`, `${out}/js/vendor/THREE-LICENSE`);

/* the ready-made course. Regular / Prince yardages and handicaps: as listed by golf booking sites (the totals match the club's own 5,518 / 4,311);
   not checked against the score card itself. Prince of hole 11 = 4,311 minus the other seventeen. */
const PRINCE = [260, 125, 226, 200, 345, 250, 215, 131, 255, 400, 240, 130, 320, 214, 110, 240, 380, 270], HDCP_IN = [4, 10, 16, 8, 2, 14, 12, 6, 18];
const BASE = { 3: 'R', 7: 'L', 8: 'R', 9: 'R', 10: 'L', 18: 'R' };   // two greens: the one nearer the listed yardage (the day's green is asked for on the map)
const TEE = { 8: 'w1224735877@1', 13: 'w1224735860@1' };              // the tee whose distance matches the listed yardage (130 / 131, 360 / 361)
const Y = .9144, len = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const r7 = v => +v.toFixed(7), holes = [], outlines = [];
const lat0 = C.crs.lat0 * Math.PI / 180, a = 6378137, e2 = 0.00669438002, w = Math.sqrt(1 - e2 * Math.sin(lat0) ** 2), Nr = a / w, Mr = a * (1 - e2) / w ** 3;
const ll = p => [r7(C.crs.lon0 + p[0] / (Nr * Math.cos(lat0)) * 180 / Math.PI), r7(C.crs.lat0 + p[1] / Mr * 180 / Math.PI)];
for (let n = 1; n <= 18; n++) {
  const h = C.holes[n], t = h.tees.find(x => TEE[n] ? x.osm === TEE[n] : x.ref), gs = h.greens.map(g => {
    const line = [t.p.slice(0, 2), ...h.line.slice(1, -1), g.p.slice(0, 2)];
    outlines.push({ type: 'Feature', properties: { n }, geometry: { type: 'LineString', coordinates: g.outline.map(ll) } });
    return { id: g.id, ll: g.ll, z: +g.p[2].toFixed(1), r: Math.ceil(Math.max(...g.outline.map(q => Math.hypot(q[0] - g.p[0], q[1] - g.p[1])))), bend: Math.max(0, Math.round((len(line) - len([line[0], line.at(-1)])) / Y)) };
  });
  holes.push({ no: n, par: h.par, hdcp: h.official.hdcp || HDCP_IN[n - 10], reg: h.official.yd, pri: PRINCE[n - 1], tee: t.ll, tz: +t.p[2].toFixed(1), base: BASE[n] || 'S', greens: gs, noFw: h.missing.includes('fairway'),
    cut: { line: h.focus.line.map(p => p.map(v => +v.toFixed(1))), r: h.focus.r } });
}
const sum = k => holes.reduce((s, h) => s + h[k], 0);
if (sum('reg') !== 5518 || sum('pri') !== 4311 || sum('par') !== 71) throw new Error(`totals: ${sum('reg')} ${sum('pri')} ${sum('par')}`);
// the same trees for the designs without the course's own 3D trees (航空写真 / 使わない, js/scene.js): those near a hole, as [east, north, height × 10, kind] in 0.1 m
const segD = (x, y, l) => Math.min(...l.slice(1).map((b, i) => { const a = l[i], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); }));
const T = JSON.parse(fs.readFileSync(`${src}/build/trees.json`)).filter(t => Object.values(C.holes).some(h => segD(t[0], t[1], h.line) < 110));
fs.writeFileSync(`${dst}/trees.bin`, Buffer.from(Int16Array.from(T.flatMap(t => [t[0] * 10, t[1] * 10, t[3] * 10, t[5]].map(Math.round))).buffer));
console.log('trees near the holes', T.length);
fs.writeFileSync(`${dst}/greens.json`, JSON.stringify({ type: 'FeatureCollection', features: outlines }));
const head = fs.readFileSync(`${out}/tools/presets.head.js`, 'utf8');
fs.writeFileSync(`${out}/js/presets.js`, head.replace('/*HOLES*/', '\n' + holes.map(h => '    ' + JSON.stringify(h).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'")).join(',\n') + '\n  '));
const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + 'KB';
console.log('model', (fs.readdirSync(dst).reduce((s, f) => s + fs.statSync(`${dst}/${f}`).size, 0) / 1024).toFixed(0) + 'KB', 'three', kb(`${out}/js/vendor/three-app.min.js`), 'presets', kb(`${out}/js/presets.js`));
