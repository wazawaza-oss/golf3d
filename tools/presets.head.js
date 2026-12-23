/* golf3d — presets: courses that come with the app, ready to play (no searching, no placing), and what is known about
   their holes: listed yardage, both greens, ground heights. Written by tools/export-hakone-app.mjs from tools/presets.head.js:
   edit those, not js/presets.js.
   A hole on screen is recognised by where its tee and green are (presetHole), so the same information shows for a course
   registered by hand and for a competition's players, who only get {par, tee, green}.
   reg / pri = yards as listed by booking sites for the Regular / Prince tees (totals 5,518 / 4,311 agree with the club's; not checked against the
   score card); bend = extra yards along the hole's bend, over the straight line; tz / z = ground height (GSI 5 m mesh);
   base = the green registered; cut = the part of the 3D ground replaced by the hole's own finer mesh (metres, js/model.js).
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

const PRESETS = [{
  id: 'hakone-en', name: '箱根園ゴルフ場', words: /箱根園|はこねえん|ハコネエン|hakone-?\s?en/i, center: [139.0207, 35.2112],
  sub: '18ホール・Par 71・レギュラー 5,518Y', teeName: 'レギュラー',
  credit: 'コースの形・位置：© OpenStreetMap contributors（ODbL・Overture Maps経由）／標高・樹木：地理院タイル（標高タイル・シームレス空中写真）を加工して作成／ヤード：ゴルフ予約サイトの掲載値（スコアカードとは未照合）',
  holes: [/*HOLES*/]
}];

// the preset as a course of this app (js/state.js toCourse format): OUT = 1–9, IN = 10–18, all placed
function presetCourse(p) {
  const hole = (h, i) => ({ n: i + 1, par: h.par, hdcp: h.hdcp, tee: h.tee, green: h.greens.find(g => g.id === h.base).ll, src: 'osm', ok: true, yd: { white: h.reg, red: h.pri } });
  const pts = p.holes.flatMap(h => [h.tee, ...h.greens.map(g => g.ll)]), lng = pts.map(q => q[0]), lat = pts.map(q => q[1]);
  return toCourse(JSON.parse(JSON.stringify({ v: 2, name: p.name, center: p.center,
    nines: [{ id: 'out', name: 'OUT', holes: p.holes.slice(0, NINE).map(hole) }, { id: 'in', name: 'IN', holes: p.holes.slice(NINE).map(hole) }],
    tees: [{ id: 'white', name: p.teeName, color: '#ffffff' }, { id: 'red', name: 'プリンス', color: '#d93025' }], baseTee: 'white',
    area: { bbox: [Math.min(...lng) - .001, Math.min(...lat) - .001, Math.max(...lng) + .001, Math.max(...lat) + .001], osm: null, name: p.name } })));
}
// what is known about a hole, or null: its green is one of the preset hole's greens, and its tee is near that hole's
function presetHole(h) {
  if (!h || !h.tee || !h.green) return null;
  for (const p of PRESETS) {
    if (distM(p.center, h.green) > 3000) continue;
    const q = p.holes.find(q => q.greens.some(g => distM(g.ll, h.green) < 35) && distM(q.tee, h.tee) < 90);
    if (q) return q;
  }
  return null;
}
/* a hole with two greens: { q, side, L, R }, else null. side = the green in use today: the one the pin stands on, else the one
   chosen for this round (S.round.side = { 1..18: 'L' | 'R' }, this phone only), else null = 当日未確定 */
function twoGreens(n = N) {
  if (inSetup()) return null;
  const q = presetHole(playHoles()[n - 1]); if (!q || q.greens.length < 2) return null;
  const [L, R] = q.greens, pin = S.round.pins[n] || compPin(n), s = (S.round.side || {})[n];
  return { q, L, R, side: pin ? (distM(pin, L.ll) < distM(pin, R.ll) ? 'L' : 'R') : s === 'L' || s === 'R' ? s : null };
}
const sideLL = n => { const g = twoGreens(n); return g && g.side ? g[g.side].ll : null; };
const undecided = () => { const g = twoGreens(); return !!g && !g.side; };
