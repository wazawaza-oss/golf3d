/* golf3d — map: the MapLibre map, markers, pin rings, camera presets per hole, 3D terrain
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* ================= map ================= */
const map = new maplibregl.Map({
  container: 'map',
  center: S.course.center || DEFAULT_CENTER, zoom: 16, maxZoom: 19.5, maxPitch: 80,
  // drawn at 2x at most: iPhones are 3x, and 3x of the photo, the design and the 3D ground is over twice the pixels
  // for a picture the eye can't tell apart (the tiles have no 3x detail) — the GPU then keeps up when pinching and turning
  pixelRatio: Math.min(devicePixelRatio || 1, 2),
  doubleClickZoom: false,  // two quick taps (often by mistake) must not zoom in; pinch still zooms
  attributionControl: false,
  style: {
    version: 8,
    sources: {
      photo: { type: 'raster', tiles: ['gsiphoto://{z}/{x}/{y}'], tileSize: 256, minzoom: 2, maxzoom: 18,
        attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>' },
      dem: { type: 'raster-dem', tiles: ['gsidem://{z}/{x}/{y}'], tileSize: 256, minzoom: 2, maxzoom: 15, encoding: 'mapbox' }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#cfd8c8' } },
      { id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-fade-duration': 0 } }
    ]
  }
});
// "地図を読み込み中…" until the first view is drawn (or 20 s at most, e.g. with no signal and nothing saved)
const mapLoaded = () => $('mapLoading').hidden = true;
map.once('idle', mapLoaded); setTimeout(mapLoaded, 20000);
// no attribution badge on the map; the GSI credit is shown in the menu sheet instead
map.touchZoomRotate.enableRotation();
/* leaving the app (swipe up from the bottom edge, iPhone): the first part of that swipe reached the map and dragged it
   before iOS took over. A finger that starts at the bottom edge is kept from the map; and if iOS takes a finger away
   (touchcancel) or the app is left mid-touch, the view goes back to where it was when the finger came down. */
(() => {
  const box = map.getContainer();
  let edge = false, cam0 = null, down = 0;
  const edgeH = () => Math.max(34, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0) + 16;
  const keep = () => ({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
  const restore = () => { if (!cam0) return; map.stop(); map.jumpTo(cam0); cam0 = null; };
  box.addEventListener('touchstart', e => {
    if (e.touches.length === e.changedTouches.length) {  // the first finger(s) down
      cam0 = keep(); down = e.touches.length;
      edge = [...e.changedTouches].some(t => t.clientY >= innerHeight - edgeH());
    } else down = e.touches.length;
    if (edge) e.stopPropagation();
  }, { capture: true, passive: true });
  box.addEventListener('touchmove', e => { if (edge) e.stopPropagation(); }, { capture: true, passive: true });
  box.addEventListener('touchend', e => {
    if (edge) e.stopPropagation();
    if (!e.touches.length) { edge = false; cam0 = null; down = 0; }
  }, { capture: true, passive: true });
  box.addEventListener('touchcancel', e => {
    if (edge) e.stopPropagation();
    if (!e.touches.length) { restore(); edge = false; down = 0; }
  }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && down) { restore(); edge = false; down = 0; } });
})();
// markers always at full strength. In 3D MapLibre (4.7) fades a marker to 0.2 when it thinks the ground hides it, and on a
// hill course the pin, T, marks and yardages sat "under" the ground and went pale; that check also reads the GPU depth
// buffer for every marker as the map moves, which stalls a phone mid-gesture. A private method, so tied to the pinned 4.7.1.
maplibregl.Marker.prototype._updateOpacity = function () { if (this._element.style.opacity !== this._opacity) this._element.style.opacity = this._opacity; };

const mkEl = (cls, html) => { const d = document.createElement('div'); d.className = 'mk ' + cls; if (html) d.textContent = html; return d; };
const M = {
  tee: new maplibregl.Marker({ element: mkEl('tee', 'T') }),
  gc: new maplibregl.Marker({ element: mkEl('gc') }),
  pin: new maplibregl.Marker({ element: Object.assign(mkEl('pin'), { innerHTML:
    '<svg width="54" height="50" viewBox="0 0 54 50" aria-hidden="true">' +
    '<path d="M27 48V3" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M27 48V3" stroke="#0a1322" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M28 3L51 13L28 23Z" fill="none" stroke="rgba(0,0,0,.6)" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M28 3L51 13L28 23Z" fill="#ff2bd6" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>' }), anchor: 'bottom' }),
  me: new maplibregl.Marker({ element: mkEl('me') }),
  // a hole with two greens, none chosen yet: a small label just outside each (js/hud.js); the buttons under the distance panel choose
  gL: new maplibregl.Marker({ element: mkEl('side2', '左') }), gR: new maplibregl.Marker({ element: mkEl('side2', '右') }),
};
// measuring marks (yellow diamonds): up to two, both draggable in 2D and 3D; S.tap holds their positions in tap order
const TM = [0, 1].map(i => {
  const m = new maplibregl.Marker({ element: Object.assign(mkEl('tap'), { innerHTML: '<span class="dot"></span>' }), draggable: true });
  m.on('dragstart', () => clearTimeout(tapT));  // no auto-clear while a finger is on it
  m.on('drag', () => { if (!S.tap || !S.tap[i]) return; const p = m.getLngLat(); S.tap[i] = [p.lng, p.lat]; tapDraw(true); });
  m.on('dragend', () => { cancelAnimationFrame(tapRaf); tapRaf = 0; refresh(); tapIdle(); });  // full redraw with elevation
  m.getElement().addEventListener('click', e => { e.stopPropagation(); tapIdle(); });  // touching a mark keeps it up
  return m;
});
// leg distances shown on the map beside each measured line
const LM = [0, 1, 2].map(() => new maplibregl.Marker({ element: mkEl('leg'), anchor: 'left', offset: [12, 0] }));
let numMarkers = [];
function place(m, ll) { if (ll) { m.setLngLat(ll); if (!m._shown) { m.addTo(map); m._shown = true; } } else if (m._shown) { m.remove(); m._shown = false; } }

const fc = f => ({ type: 'FeatureCollection', features: f });
const ln = (a, b, kind) => ({ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates: [a, b] } });
/* faint ripple rings around the pin every 50Y; drawn as map lines so they drape over the 3D terrain */
function rings(pin, maxY) {
  const out = [], cos = Math.cos(rad(pin[1]));
  for (let r = 50; r <= maxY; r += 50) {
    const m = r * YD, pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = i / 96 * 2 * Math.PI;
      pts.push([pin[0] + deg(m * Math.sin(a) / (6371008.8 * cos)), pin[1] + deg(m * Math.cos(a) / 6371008.8)]);
    }
    out.push({ type: 'Feature', properties: { r }, geometry: { type: 'LineString', coordinates: pts } });
  }
  return out;
}
// S.prefs.ringsAlpha (10–100 %) is the inner ring's opacity; outer rings fade to a third of it
const ringsOpacity = () => { const a = Math.min(100, Math.max(10, +S.prefs.ringsAlpha || 50)) / 100; return ['interpolate', ['linear'], ['get', 'r'], 50, a, 400, a * .35]; };
const ringsPaint = () => { if (mapReady) map.setPaintProperty('rings', 'line-opacity', ringsOpacity()); };
let mapReady = false;
map.on('load', () => {
  map.addSource('rings', { type: 'geojson', data: fc([]) });
  // dotted (no glow: it would fill in the gaps); how strong is the user's choice (settings › 距離の輪の濃さ)
  map.addLayer({ id: 'rings', type: 'line', source: 'rings', layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': ['case', ['==', ['%', ['get', 'r'], 100], 0], 1.2, .9], 'line-dasharray': [1, 3], 'line-opacity': ringsOpacity() } });
  map.addSource('lines', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'lines-dash', type: 'line', source: 'lines', filter: ['in', ['get', 'kind'], ['literal', ['hole', 'setup']]],
    layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-opacity': .8, 'line-dasharray': [2, 2] } });
  // measured path (only after you tap the map): white casing under a dashed fluorescent lime line
  map.addLayer({ id: 'lines-case', type: 'line', source: 'lines', filter: ['in', ['get', 'kind'], ['literal', ['tap']]],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 5.5, 'line-opacity': .5 } });
  map.addLayer({ id: 'lines-tap', type: 'line', source: 'lines', filter: ['==', ['get', 'kind'], 'tap'],
    layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffd84d', 'line-width': 3, 'line-dasharray': [2, 1.6] } });
  mapReady = true; lookPaint();  // the chosen line colours (js/look.js)
  refresh();
  if (registered(hole())) { camera(S.view, 0); if (S.prefs.is3D) { set3D(true); refresh(); } }  // as left last time: aimed flat first, then 3D over the hole
  else if (obDue() && !comp && !wantJoin) onboardShow();  // nor someone opening the organizer's app link (js/roster.js)  // a competition's player gets the course from the organizer
});

/* camera presets per hole */
let camTok = 0;
map.on('movestart', e => { if (e.originalEvent) camTok++; });  // user gesture cancels a pending re-aim
function camera(view, duration = 900, settle = true) {
  const h = hole(); if (!registered(h) || inSetup()) return;  // the guide aims the map itself (js/guide.js)
  const t = roundTee(), g = greenLL();  // today's tee, if moved; the green in use
  const len = Math.max(60, distM(t, g)), brg = bearing(t, g);
  const el = map.getContainer(), H = el.clientHeight || 700;
  const lat = (t[1] + g[1]) / 2;
  const base = Math.log2(156543.03 * Math.cos(rad(lat)) * (H * .5) / len);
  const pitch3 = S.is3D;
  // flat views: tee to green fits between the distance panel and the bottom buttons, centred in that band
  // (+ 44: room for the flag drawn above the pin)
  // with 表示の設定 open (js/view.js) the map shows only above the sheet, and the panels are put away: aim into that part
  const pk = typeof viewPeekBox === 'function' && viewPeekBox();
  const top = (pk ? pk.top : document.querySelector('.hud').getBoundingClientRect().bottom) + 44, low = pk ? pk.low : $('dock').hidden ? innerHeight : $('dock').getBoundingClientRect().top;
  const band = Math.max(200, low - top), off = twoSide(t, g), W = el.clientWidth || innerWidth,
    flat = Math.min(Math.log2(78271.5 * Math.cos(rad(lat)) * band * .86 / len), off ? Math.log2(78271.5 * Math.cos(rad(lat)) * (W / 2 - 80) / off) : 30), mid = [0, Math.round((top + low) / 2 - H / 2)];
  let opt;
  if (view === 'top') opt = { center: lerpLL(t, g, .5), bearing: brg, pitch: 0, zoom: flat, offset: mid };
  else if (!pitch3) opt = { center: lerpLL(t, g, .5), bearing: view === 'green' ? (brg + 180) % 360 : brg, pitch: 0, zoom: flat, offset: mid };
  // 3D: a view over the whole hole and the ground round it (the trees beside it, what lies past the green), not
  // just tee to pin: those points and some around them fit in the same band as the flat views, a little tilted
  // (with 表示の設定 open the map's own centre moves up into the part above the sheet, so the tilt looks right there)
  else opt = fitCam({ center: lerpLL(t, g, .5), bearing: view === 'green' ? (brg + 180) % 360 : brg, pitch: CAM_PITCH, zoom: base,
    padding: { top: 0, bottom: pk ? Math.max(0, H - pk.low) : 0, left: 0, right: 0 } },
    [t, g, pinLL(), ...(undecided() ? [twoGreens().L.ll, twoGreens().R.ll] : []), ...holeAround(t, g, view === 'green')], { top: top + 8, bottom: low - 14, left: 24, right: (el.clientWidth || innerWidth) - 24 });
  // freezeElevation: MapLibre then reads the ground height again when the move ends; without it the height stays
  // frozen at whatever it was (0 m on a hill course), the camera sits inside the hillside and the view looks hugely zoomed in
  if (!opt.padding) opt.padding = { top: 0, bottom: 0, left: 0, right: 0 };  // a padding stays on the map until set again
  map.easeTo(Object.assign(opt, { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration, freezeElevation: true }));
  // in 3D the ground height under the new view is known only after its elevation tiles load;
  // aim again once they have, otherwise the camera can end up inside the hillside (looks hugely zoomed in)
  if (S.is3D && settle) { const tok = ++camTok; map.once('idle', () => { if (S.is3D && tok === camTok) camera(view, 400, false); }); }
}
// two greens and none chosen: how far (m) the other one lies to the side of the line tee → green, so both stay on the screen
function twoSide(t, g) {
  if (!undecided()) return 0;
  const { L, R } = twoGreens(), br = bearing(t, g);
  return Math.max(...[L.ll, R.ll].map(p => Math.abs(distM(t, p) * Math.sin(rad(bearing(t, p) - br)))));
}
const CAM_PITCH = 50;  // the 3D tilt for a hole (60 showed little past the green; less looks flat)
// points round a hole for the 3D view: beyond its far end, a little behind the near end, and out to both sides
// (back = looking from the green, so the far end is the tee)
function holeAround(t, g, back) {
  const len = Math.max(60, distM(t, g)), c = Math.cos(rad((t[1] + g[1]) / 2)), M = 111320;
  const ex = (g[0] - t[0]) * c, ny = g[1] - t[1], L = Math.hypot(ex, ny) || 1, ux = ex / L, uy = ny / L;
  const at = (f, s) => [t[0] + (ux * f + uy * s) / M / c, t[1] + (uy * f - ux * s) / M];  // f metres towards the green, s to its right
  const far = Math.max(55, len * .35), near = 25, side = Math.max(50, len * .3);  // metres; a short hole still fills the screen
  return [at(back ? -far : len + far, 0), at(back ? len + near : -near, 0),
    at(len * .5, side), at(len * .5, -side), at(back ? 0 : len, side * .8), at(back ? 0 : len, -side * .8)];
}
/* a tilted view where every point lands inside box (screen pixels): with perspective there is no formula, so try the
   camera, see where the points fall, move and zoom by what is off, a few times; the map is put back before it animates */
function fitCam(opt, pts, box) {
  const save = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() };
  const el = map.getContainer(), W = el.clientWidth || innerWidth, H = el.clientHeight || innerHeight;
  const bw = box.right - box.left, bh = box.bottom - box.top, bx = (box.left + box.right) / 2, by = (box.top + box.bottom) / 2;
  const p = opt.padding || {}, ox = ((p.left || 0) - (p.right || 0)) / 2, oy = ((p.top || 0) - (p.bottom || 0)) / 2;  // where the centre sits
  const o = Object.assign({}, opt);
  try {
    for (let i = 0; i < 5; i++) {
      map.jumpTo(o);
      const ps = pts.map(p => map.project(p)), xs = ps.map(p => p.x), ys = ps.map(p => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const c = map.unproject([W / 2 + ox + (x0 + x1) / 2 - bx, H / 2 + oy + (y0 + y1) / 2 - by]);
      o.center = [c.lng, c.lat];
      o.zoom = Math.min(19, Math.max(12, o.zoom + Math.log2(Math.min(bw / Math.max(x1 - x0, 1), bh / Math.max(y1 - y0, 1)) * .96)));
    }
  } finally { map.jumpTo(save); }
  return o;
}
// how much the 3D ground is stretched up and down: S.prefs.exag (0.5–2, missing = 1 = true height; an older 2.1–3 counts as 2); only the look, never the distances
const exag = () => { const v = +S.prefs.exag; return v >= .5 && v <= 3 ? Math.min(v, 2) : 1; };
/* turn terrain on/off; the camera moves only after the elevation tiles are in, so its height is right */
function set3D(on) {
  S.is3D = on; camTok++;
  map.setTerrain(on ? { source: 'dem', exaggeration: exag() } : null);
  lookPaint();  // line widths differ in 3D
  if (typeof treesShow === 'function') treesShow();  // trees stand only in 3D (js/scene.js)
  const aim = () => {
    if (S.is3D !== on) return;
    if (registered(hole()) && !(S.mode && S.mode.startsWith('setup'))) camera(S.view, 900);  // and aim once more when the ground is in
    else map.easeTo({ pitch: on ? CAM_PITCH : 0, duration: 700, freezeElevation: true });
  };
  if (on) map.once('idle', aim); else aim();
}

